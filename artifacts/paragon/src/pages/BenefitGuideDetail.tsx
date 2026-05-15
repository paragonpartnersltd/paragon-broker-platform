import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import {
  ArrowLeft, Save, Download, Plus, Trash2, ChevronDown, CheckSquare, Square,
  Upload, X, AlertCircle, GripVertical, Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  getBenefitGuide, updateBenefitGuide,
} from "@/lib/benefitGuidesApi";
import type { BenefitGuide, SelectedPlanRef, GuideSections, CarrierContact, CarrierContacts, GuideDocument } from "@/lib/benefitGuidesApi";
import { quotesApi } from "@/lib/quotesApi";
import type { QuoteAnalysis, QuotePlan } from "@/lib/quotesApi";
import { generateBenefitGuidePdf } from "@/lib/benefitGuideExport";
import { useProfile } from "@/hooks/useProfile";

const COVERAGE_LABELS: Record<string, string> = {
  medical: "Health Insurance", dental: "Dental Insurance", vision: "Vision Insurance",
  life: "Basic Life & AD&D", std: "Short Term Disability", ltd: "Long Term Disability",
  vol_life: "Voluntary Life", vol_ci: "Critical Illness", vol_accident: "Accident",
  vol_hospital: "Hospital Indemnity", other: "Other",
};

const ROLE_LABELS: Record<string, string> = {
  current: "Current Plan", alternative1: "Alternative 1", alternative2: "Alternative 2",
  alternative3: "Alternative 3", alternative4: "Alternative 4", alternative5: "Alternative 5",
};

const DEFAULT_SECTIONS: GuideSections = {
  termsAndDefinitions: true,
  importantItems: true,
  legalNotices: true,
  contactPage: true,
  notesPage: true,
};

const CT_ORDER = [
  "medical", "dental", "vision", "life", "std", "ltd",
  "vol_life", "vol_ci", "vol_accident", "vol_hospital", "other",
];

function emptyContact(): CarrierContact {
  return { carrierName: "", phone: "", groupNumber: "", website: "", memberServices: "", sameAsPrevious: false };
}

interface Props {
  params: { id: string };
}

export default function BenefitGuideDetail({ params }: Props) {
  const id = parseInt(params.id);
  const [, navigate] = useLocation();
  const { profile } = useProfile();
  const { toast } = useToast();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<"settings" | "plans" | "documents" | "export">("settings");
  const [local, setLocal] = useState<Partial<BenefitGuide>>({});
  const [isDirty, setIsDirty] = useState(false);
  const [planPickerOpen, setPlanPickerOpen] = useState(false);
  const [pickedAnalysisId, setPickedAnalysisId] = useState<string>("");
  const [pickedPlans, setPickedPlans] = useState<Set<string>>(new Set());
  const [isGenerating, setIsGenerating] = useState(false);
  const [docUploadCategory, setDocUploadCategory] = useState<GuideDocument["category"] | null>(null);
  const docFileRef = useRef<HTMLInputElement>(null);

  const { data: guide, isLoading } = useQuery({
    queryKey: ["benefit-guide", id],
    queryFn: () => getBenefitGuide(id),
    enabled: !isNaN(id),
  });

  const { data: analyses = [] } = useQuery<QuoteAnalysis[]>({
    queryKey: ["quote-analyses"],
    queryFn: quotesApi.list,
    enabled: planPickerOpen,
  });

  const { data: pickedAnalysis } = useQuery<QuoteAnalysis & { plans: QuotePlan[] }>({
    queryKey: ["quote-analysis", pickedAnalysisId],
    queryFn: () => quotesApi.get(parseInt(pickedAnalysisId)),
    enabled: !!pickedAnalysisId,
  });

  useEffect(() => {
    if (guide) {
      setLocal({
        ...guide,
        selectedPlans: guide.selectedPlans || [],
        includeSections: guide.includeSections || DEFAULT_SECTIONS,
      });
    }
  }, [guide]);

  const saveMutation = useMutation({
    mutationFn: () => updateBenefitGuide(id, local),
    onSuccess: (updated) => {
      qc.setQueryData(["benefit-guide", id], updated);
      qc.invalidateQueries({ queryKey: ["benefit-guides"] });
      setIsDirty(false);
      toast({ title: "Guide saved" });
    },
    onError: () => toast({ title: "Failed to save", variant: "destructive" }),
  });

  function patch(updates: Partial<BenefitGuide>) {
    setLocal(prev => ({ ...prev, ...updates }));
    setIsDirty(true);
  }

  function patchSection(key: keyof GuideSections, val: boolean) {
    const current = local.includeSections || DEFAULT_SECTIONS;
    patch({ includeSections: { ...current, [key]: val } });
  }

  function getCarrierContact(ct: string): CarrierContact {
    return (local.carrierContacts as CarrierContacts)?.[ct] ?? emptyContact();
  }

  function patchCarrierContact(ct: string, field: keyof CarrierContact, val: string | boolean) {
    const contacts: CarrierContacts = { ...(local.carrierContacts as CarrierContacts || {}) };
    contacts[ct] = { ...emptyContact(), ...contacts[ct], [field]: val };
    patch({ carrierContacts: contacts });
  }

  function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      patch({ companyLogoDataUrl: ev.target?.result as string });
    };
    reader.readAsDataURL(file);
  }

  function addSelectedPlans() {
    if (!pickedAnalysis || pickedPlans.size === 0) return;
    const newRefs: SelectedPlanRef[] = [];
    for (const key of pickedPlans) {
      const [ctStr, planNumStr, role] = key.split("::");
      const plan = pickedAnalysis.plans.find(
        p => p.coverageType === ctStr && String(p.planNumber) === planNumStr && p.role === role
      );
      if (!plan) continue;
      const existing = (local.selectedPlans || []).find(
        r => r.quoteAnalysisId === parseInt(pickedAnalysisId) &&
             r.coverageType === ctStr && r.planNumber === plan.planNumber && r.role === role
      );
      if (!existing) {
        newRefs.push({
          quoteAnalysisId: parseInt(pickedAnalysisId),
          coverageType: ctStr,
          planNumber: plan.planNumber,
          role: plan.role,
          planLabel: plan.carrier ? `${COVERAGE_LABELS[ctStr] || ctStr} – ${plan.carrier}` : undefined,
        });
      }
    }
    patch({ selectedPlans: [...(local.selectedPlans || []), ...newRefs] });
    setPickedPlans(new Set());
    setPickedAnalysisId("");
    setPlanPickerOpen(false);
  }

  async function handleGeneratePdf() {
    if (!local || !local.selectedPlans || local.selectedPlans.length === 0) {
      toast({ title: "No plans selected", description: "Add at least one plan before generating the guide.", variant: "destructive" });
      return;
    }

    if (isDirty) {
      await saveMutation.mutateAsync();
    }

    setIsGenerating(true);
    try {
      const analysisIds = [...new Set((local.selectedPlans || []).map(r => r.quoteAnalysisId))];
      const analysesData = await Promise.all(analysisIds.map(aid => quotesApi.get(aid)));
      const planDataMap = new Map<string, QuotePlan>();
      for (const analysis of analysesData) {
        for (const plan of analysis.plans || []) {
          planDataMap.set(`${analysis.id}-${plan.coverageType}-${plan.planNumber}`, plan);
        }
      }
      await generateBenefitGuidePdf(local as BenefitGuide, planDataMap, new Map(), profile?.agency);
      toast({ title: "PDF generated successfully" });
    } catch (err) {
      console.error(err);
      toast({ title: "PDF generation failed", description: String(err), variant: "destructive" });
    } finally {
      setIsGenerating(false);
    }
  }

  function handleDocumentUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (!files.length || !docUploadCategory) return;
    let remaining = files.length;
    const newDocs: GuideDocument[] = [];
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = ev => {
        newDocs.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          category: docUploadCategory,
          fileName: file.name,
          dataUrl: ev.target?.result as string,
          addedAt: new Date().toISOString(),
        });
        remaining--;
        if (remaining === 0) {
          patch({ documents: [...(local.documents || []), ...newDocs] });
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = "";
    setDocUploadCategory(null);
  }

  function removeDocument(docId: string) {
    patch({ documents: (local.documents || []).filter(d => d.id !== docId) });
  }

  function downloadDocument(doc: GuideDocument) {
    const a = document.createElement("a");
    a.href = doc.dataUrl;
    a.download = doc.fileName;
    a.click();
  }

  const DOC_CATEGORIES: { id: GuideDocument["category"]; label: string; description: string }[] = [
    { id: "benefit_summary", label: "Benefit Summaries", description: "Carrier-provided benefit summaries, SPDs, and plan summaries for any line of coverage" },
    { id: "rates", label: "Rates", description: "Rate sheets and premium schedules" },
    { id: "other", label: "Other", description: "Any other relevant documents" },
  ];

  const TABS = [
    { id: "settings", label: "Settings" },
    { id: "plans", label: `Plans (${(local.selectedPlans || []).length})` },
    { id: "documents", label: `Documents (${(local.documents || []).length})` },
    { id: "export", label: "Export" },
  ] as const;

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto space-y-8">
        <Card className="border-slate-200/60 shadow-sm">
          <CardContent className="p-6 animate-pulse space-y-3">
            <div className="h-7 bg-slate-100 rounded w-1/3" />
            <div className="h-4 bg-slate-100 rounded w-1/2" />
          </CardContent>
        </Card>
        <Card className="border-slate-200/60 shadow-sm">
          <CardContent className="p-6">
            <div className="h-64 bg-slate-100 rounded" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!guide) {
    return (
      <div className="max-w-4xl mx-auto space-y-8">
        <Card className="border-slate-200/60 shadow-sm">
          <CardContent className="py-12 flex flex-col items-center text-center">
            <AlertCircle className="h-10 w-10 text-red-500 mb-3" />
            <h2 className="text-lg font-semibold text-slate-800 mb-1">Guide not found</h2>
            <Button variant="outline" className="mt-4" onClick={() => navigate("/benefit-guides")}>
              <ArrowLeft className="h-4 w-4 mr-2" /> Back to Guides
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const sections = local.includeSections || DEFAULT_SECTIONS;

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <Card className="border-slate-200/60 shadow-sm">
        <CardContent className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <Button variant="ghost" size="icon" onClick={() => navigate("/benefit-guides")} className="mt-0.5 shrink-0">
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div className="flex-1 min-w-0">
                <h1 className="text-2xl font-semibold text-slate-800 truncate">
                  {local.title || guide.title}
                </h1>
                <div className="flex items-center gap-2 mt-2 flex-wrap">
                  <Badge
                    variant="secondary"
                    className={
                      local.status === "final"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-100 hover:bg-emerald-50 font-normal capitalize"
                        : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-100 font-normal capitalize"
                    }
                  >
                    {local.status || "draft"}
                  </Badge>
                  {local.employerName && (
                    <span className="text-sm text-slate-500 truncate">{local.employerName}</span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              {isDirty && (
                <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} variant="outline" size="sm" className="gap-1.5">
                  <Save className="h-3.5 w-3.5" />
                  {saveMutation.isPending ? "Saving…" : "Save"}
                </Button>
              )}
              <Button onClick={handleGeneratePdf} disabled={isGenerating} variant="outline" size="sm" className="gap-1.5">
                <Download className="h-3.5 w-3.5" />
                {isGenerating ? "Generating…" : "Export PDF"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex gap-1 border-b border-slate-100">
        {TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px ${
              tab === t.id
                ? "border-slate-800 text-slate-900"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "settings" && (
        <div className="space-y-6">
          <Card className="border-slate-200/60 shadow-sm">
            <CardHeader className="bg-white pb-4 border-b border-slate-100">
              <CardTitle className="text-lg font-medium text-slate-800">Guide Info</CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <Label>Guide Title</Label>
                  <Input
                    value={local.title || ""}
                    onChange={e => patch({ title: e.target.value })}
                    className="mt-1.5"
                    placeholder="e.g., 2025 Employee Benefits Guide"
                  />
                </div>
                <div>
                  <Label>Status</Label>
                  <Select value={local.status || "draft"} onValueChange={v => patch({ status: v })}>
                    <SelectTrigger className="mt-1.5">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="final">Final</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200/60 shadow-sm">
            <CardHeader className="bg-white pb-4 border-b border-slate-100">
              <CardTitle className="text-lg font-medium text-slate-800">Employer</CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <Label>Company Name</Label>
                  <Input
                    value={local.employerName || ""}
                    onChange={e => patch({ employerName: e.target.value })}
                    className="mt-1.5"
                    placeholder="e.g., Acme Corporation"
                  />
                </div>
                <div>
                  <Label>Plan Year</Label>
                  <Input
                    value={local.planYear || ""}
                    onChange={e => patch({ planYear: e.target.value })}
                    className="mt-1.5"
                    placeholder="e.g., 2025"
                  />
                </div>
                <div>
                  <Label>Effective Date</Label>
                  <Input
                    value={local.effectiveDate || ""}
                    onChange={e => patch({ effectiveDate: e.target.value })}
                    className="mt-1.5"
                    placeholder="e.g., January 1, 2025"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label>Company Logo</Label>
                  <div className="mt-1.5 flex items-center gap-3">
                    {local.companyLogoDataUrl ? (
                      <div className="flex items-center gap-3">
                        <img
                          src={local.companyLogoDataUrl}
                          alt="Company logo"
                          className="h-12 max-w-[120px] object-contain rounded border border-border bg-white p-1"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => patch({ companyLogoDataUrl: null })}
                          className="gap-1.5 text-destructive hover:text-destructive"
                        >
                          <X className="h-3.5 w-3.5" /> Remove
                        </Button>
                      </div>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => fileRef.current?.click()}
                        className="gap-1.5"
                      >
                        <Upload className="h-3.5 w-3.5" /> Upload Logo
                      </Button>
                    )}
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleLogoUpload}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground mt-1.5">PNG or SVG recommended. Will appear on the cover page.</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200/60 shadow-sm">
            <CardHeader className="bg-white pb-4 border-b border-slate-100">
              <CardTitle className="text-lg font-medium text-slate-800">Broker / Contact Info</CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label>Broker Name</Label>
                  <Input
                    value={local.brokerName || ""}
                    onChange={e => patch({ brokerName: e.target.value })}
                    className="mt-1.5"
                    placeholder="Jane Smith"
                  />
                </div>
                <div>
                  <Label>Brokerage Name</Label>
                  <Input
                    value={local.brokerageName || ""}
                    onChange={e => patch({ brokerageName: e.target.value })}
                    className="mt-1.5"
                    placeholder="ABC Insurance Services"
                  />
                </div>
                <div>
                  <Label>Email</Label>
                  <Input
                    value={local.brokerEmail || ""}
                    onChange={e => patch({ brokerEmail: e.target.value })}
                    className="mt-1.5"
                    placeholder="jane@abcinsurance.com"
                  />
                </div>
                <div>
                  <Label>Phone</Label>
                  <Input
                    value={local.brokerPhone || ""}
                    onChange={e => patch({ brokerPhone: e.target.value })}
                    className="mt-1.5"
                    placeholder="(555) 555-5555"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200/60 shadow-sm">
            <CardHeader className="bg-white pb-4 border-b border-slate-100">
              <CardTitle className="text-lg font-medium text-slate-800">Carrier Contacts</CardTitle>
              <CardDescription>
                Phone numbers, group numbers, and member portals printed in the guide for each line of coverage.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              {(() => {
                const selectedCts = Array.from(
                  new Set((local.selectedPlans || []).map(p => p.coverageType))
                ).sort((a, b) => {
                  const ai = CT_ORDER.indexOf(a); const bi = CT_ORDER.indexOf(b);
                  return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
                });

                if (selectedCts.length === 0) {
                  return (
                    <p className="text-xs text-muted-foreground italic">
                      No plans added yet — add plans in the <strong>Plans</strong> tab first.
                    </p>
                  );
                }

                return (
                  <div className="space-y-4">
                    {selectedCts.map((ct, idx) => {
                      const contact = getCarrierContact(ct);
                      const prevCt = idx > 0 ? selectedCts[idx - 1] : null;
                      const prevContact = prevCt ? getCarrierContact(prevCt) : null;
                      const showSameAs = CT_ORDER.indexOf(ct) > CT_ORDER.indexOf("dental");
                      const prevLabel = prevContact?.carrierName?.trim()
                        ? prevContact.carrierName
                        : (COVERAGE_LABELS[prevCt!] || prevCt);

                      return (
                        <div key={ct} className="rounded-md border border-border p-4">
                          <div className="flex items-center justify-between mb-3">
                            <h3 className="text-sm font-semibold text-foreground">
                              {COVERAGE_LABELS[ct] || ct}
                            </h3>
                            {showSameAs && prevCt && (
                              <label className="flex items-center gap-2 cursor-pointer select-none">
                                <Checkbox
                                  id={`same-${ct}`}
                                  checked={!!contact.sameAsPrevious}
                                  onCheckedChange={(v) => patchCarrierContact(ct, "sameAsPrevious", !!v)}
                                />
                                <span className="text-xs text-muted-foreground">
                                  Same as <span className="font-medium text-foreground">{prevLabel}</span> above
                                </span>
                              </label>
                            )}
                          </div>

                          {contact.sameAsPrevious ? (
                            <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/50 rounded-md px-3 py-2">
                              <Info className="h-3.5 w-3.5 flex-shrink-0" />
                              <span>Using contact info from <strong>{prevLabel}</strong></span>
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className="sm:col-span-2">
                                <Label className="text-xs">Carrier Name</Label>
                                <Input
                                  value={contact.carrierName}
                                  onChange={e => patchCarrierContact(ct, "carrierName", e.target.value)}
                                  className="mt-1 h-8 text-sm"
                                  placeholder="e.g., Blue Cross Blue Shield"
                                />
                              </div>
                              <div>
                                <Label className="text-xs">Member Services Phone</Label>
                                <Input
                                  value={contact.phone}
                                  onChange={e => patchCarrierContact(ct, "phone", e.target.value)}
                                  className="mt-1 h-8 text-sm"
                                  placeholder="1-800-000-0000"
                                />
                              </div>
                              <div>
                                <Label className="text-xs">Group / Policy Number</Label>
                                <Input
                                  value={contact.groupNumber}
                                  onChange={e => patchCarrierContact(ct, "groupNumber", e.target.value)}
                                  className="mt-1 h-8 text-sm"
                                  placeholder="e.g., GRP-12345678"
                                />
                              </div>
                              <div>
                                <Label className="text-xs">Member Portal / Website</Label>
                                <Input
                                  value={contact.website}
                                  onChange={e => patchCarrierContact(ct, "website", e.target.value)}
                                  className="mt-1 h-8 text-sm"
                                  placeholder="e.g., member.bcbs.com"
                                />
                              </div>
                              <div>
                                <Label className="text-xs">Additional Info</Label>
                                <Input
                                  value={contact.memberServices}
                                  onChange={e => patchCarrierContact(ct, "memberServices", e.target.value)}
                                  className="mt-1 h-8 text-sm"
                                  placeholder="e.g., Nurse line, telehealth, etc."
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </CardContent>
          </Card>

        <Card className="border-slate-200/60 shadow-sm">
          <CardHeader className="bg-white pb-4 border-b border-slate-100">
            <CardTitle className="text-lg font-medium text-slate-800">Policy Details</CardTitle>
            <CardDescription>
              These appear in the "Important Items to Remember" section of the guide.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            <div className="space-y-4">
              <div>
                <Label>New Hire Waiting Period</Label>
                <Textarea
                  value={local.waitingPeriod || ""}
                  onChange={e => patch({ waitingPeriod: e.target.value })}
                  className="mt-1.5 resize-none"
                  rows={2}
                  placeholder="The day after 30 days of continuous full-time employment."
                />
              </div>
              <div>
                <Label>Termination of Benefits</Label>
                <Textarea
                  value={local.terminationRule || ""}
                  onChange={e => patch({ terminationRule: e.target.value })}
                  className="mt-1.5 resize-none"
                  rows={2}
                  placeholder="At the end of the month in which employment is terminated."
                />
              </div>
              <div>
                <Label>Eligible Employees</Label>
                <Textarea
                  value={local.eligibleHours || ""}
                  onChange={e => patch({ eligibleHours: e.target.value })}
                  className="mt-1.5 resize-none"
                  rows={2}
                  placeholder="Full-time employees working an average of 30 hours per week."
                />
              </div>
              <div>
                <Label>Open Enrollment</Label>
                <Textarea
                  value={local.openEnrollmentInfo || ""}
                  onChange={e => patch({ openEnrollmentInfo: e.target.value })}
                  className="mt-1.5 resize-none"
                  rows={2}
                  placeholder="30 days prior to plan renewal. Changes take effect on the renewal date."
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/60 shadow-sm">
          <CardHeader className="bg-white pb-4 border-b border-slate-100">
            <CardTitle className="text-lg font-medium text-slate-800">Included Sections</CardTitle>
            <CardDescription>Choose which sections to include in the exported PDF.</CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            <div className="space-y-4">
              {(
                [
                  { key: "termsAndDefinitions", label: "Insurance Terms & Definitions", desc: "Standard glossary of common insurance terms" },
                  { key: "importantItems", label: "Important Items to Remember", desc: "Waiting period, termination rules, qualifying events, COBRA" },
                  { key: "legalNotices", label: "Combined Legal Notices", desc: "HIPAA, COBRA, CHIP, Women's Health Act, Medicare Part D" },
                  { key: "contactPage", label: "Contact Your Broker", desc: "Broker contact information page" },
                  { key: "notesPage", label: "Notes Page", desc: "Blank lined page for employee notes" },
                ] as const
              ).map(({ key, label, desc }) => (
                <div key={key} className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{label}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{desc}</p>
                  </div>
                  <Switch
                    checked={sections[key]}
                    onCheckedChange={v => patchSection(key, v)}
                  />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    )}

    {tab === "plans" && (
      <div className="space-y-6">
        <Card className="border-slate-200/60 shadow-sm">
          <CardHeader className="bg-white pb-4 border-b border-slate-100 flex flex-row items-center justify-between">
            <div className="space-y-1">
              <CardTitle className="text-lg font-medium text-slate-800">Selected Plans</CardTitle>
              <CardDescription>Select the plans to include in this guide. Each plan will appear as a dedicated benefit page.</CardDescription>
            </div>
            <Button onClick={() => setPlanPickerOpen(true)} size="sm" className="gap-1.5">
              <Plus className="h-3.5 w-3.5" /> Add Plans
            </Button>
          </CardHeader>
          <CardContent className="p-6">
            {(local.selectedPlans || []).length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500 border border-dashed rounded-lg">
                No plans added yet.
              </div>
            ) : (
              <div className="space-y-2">
                {(local.selectedPlans || []).map((ref, idx) => (
                  <div key={idx} className="flex items-center gap-3 rounded-lg border border-slate-200/60 shadow-sm bg-white p-3.5">
                    <GripVertical className="h-4 w-4 text-slate-400 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant="secondary" className="bg-blue-50 text-blue-700 border-blue-100 hover:bg-blue-50 font-normal">
                          {COVERAGE_LABELS[ref.coverageType] || ref.coverageType}
                        </Badge>
                        <span className="text-xs text-slate-500">
                          {ROLE_LABELS[ref.role] || ref.role}
                        </span>
                      </div>
                      <Input
                        value={ref.planLabel || ""}
                        onChange={e => {
                          const plans = [...(local.selectedPlans || [])];
                          plans[idx] = { ...plans[idx], planLabel: e.target.value };
                          patch({ selectedPlans: plans });
                        }}
                        placeholder="Plan label (shown in guide)"
                        className="h-7 text-sm"
                      />
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 flex-shrink-0 text-muted-foreground hover:text-destructive"
                      onClick={() => {
                        const plans = [...(local.selectedPlans || [])];
                        plans.splice(idx, 1);
                        patch({ selectedPlans: plans });
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    )}

    {tab === "documents" && (
      <div className="space-y-6">
        <input
          ref={docFileRef}
          type="file"
          multiple
          accept=".pdf,.png,.jpg,.jpeg,.xls,.xlsx,.doc,.docx"
          className="hidden"
          onChange={handleDocumentUpload}
        />

        {DOC_CATEGORIES.map(cat => {
          const catDocs = (local.documents || []).filter(d => d.category === cat.id);
          return (
            <Card key={cat.id} className="border-slate-200/60 shadow-sm overflow-hidden">
              <CardHeader className="bg-white pb-4 border-b border-slate-100 flex flex-row items-center justify-between">
                <div className="space-y-1">
                  <CardTitle className="text-lg font-medium text-slate-800">{cat.label}</CardTitle>
                  <CardDescription>{cat.description}</CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 flex-shrink-0"
                  onClick={() => {
                    setDocUploadCategory(cat.id);
                    setTimeout(() => docFileRef.current?.click(), 0);
                  }}
                >
                  <Upload className="h-3.5 w-3.5" /> Upload
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                {catDocs.length === 0 ? (
                  <div className="px-6 py-12 text-center">
                    <p className="text-sm text-slate-500">No {cat.label.toLowerCase()} uploaded yet.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {catDocs.map(doc => (
                      <div key={doc.id} className="flex items-center gap-3 px-6 py-4 bg-white hover:bg-slate-50/70 transition-colors">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{doc.fileName}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {new Date(doc.addedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-slate-500 hover:text-slate-800"
                            title="Download"
                            onClick={() => downloadDocument(doc)}
                          >
                            <Download className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-slate-500 hover:text-red-600"
                            title="Remove"
                            onClick={() => removeDocument(doc.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    )}

    {tab === "export" && (
      <div className="space-y-6">
        <Card className="border-slate-200/60 shadow-sm bg-gradient-to-b from-blue-50/30 to-white">
          <CardHeader className="bg-white pb-4 border-b border-slate-100">
            <CardTitle className="text-lg font-medium text-slate-800">Finalize & Export</CardTitle>
            <CardDescription>Review guide components and generate the final PDF booklet.</CardDescription>
          </CardHeader>
          <CardContent className="p-8 text-center">
            <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm">
              <Download className="h-6 w-6 text-blue-600" />
            </div>
            <h2 className="text-xl font-semibold text-slate-900 mb-2">Ready to export?</h2>
            <p className="text-slate-600 mb-8 max-w-md mx-auto text-sm">
              This will generate a high-quality PDF booklet including all selected plans, carrier contacts, and uploaded supporting documents.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl mx-auto mb-8 text-left">
              <div className="bg-white p-4 rounded-md border border-slate-100 shadow-sm">
                <div className="text-2xl font-bold text-slate-900">{(local.selectedPlans || []).length}</div>
                <div className="text-xs text-slate-500 uppercase font-semibold">Plans</div>
              </div>
              <div className="bg-white p-4 rounded-md border border-slate-100 shadow-sm">
                <div className="text-2xl font-bold text-slate-900">{Object.keys(local.carrierContacts || {}).length}</div>
                <div className="text-xs text-slate-500 uppercase font-semibold">Contacts</div>
              </div>
              <div className="bg-white p-4 rounded-md border border-slate-100 shadow-sm">
                <div className="text-2xl font-bold text-slate-900">{(local.documents || []).length}</div>
                <div className="text-xs text-slate-500 uppercase font-semibold">Documents</div>
              </div>
            </div>

            {(local.selectedPlans || []).length === 0 && (
              <div className="flex items-start gap-2 rounded-md bg-amber-50 border border-amber-100 p-3 mb-4 max-w-md mx-auto text-left">
                <AlertCircle className="h-4 w-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-amber-700">
                  No plans added yet. Go to the <strong>Plans</strong> tab to add benefit plans before exporting.
                </p>
              </div>
            )}

            <Button
              onClick={handleGeneratePdf}
              disabled={isGenerating || (local.selectedPlans || []).length === 0}
              size="lg"
              className="gap-2 px-8"
            >
              <Download className="h-5 w-5" />
              {isGenerating ? "Generating PDF…" : "Download PDF Booklet"}
            </Button>
          </CardContent>
        </Card>
      </div>
    )}

    {/* Plan Picker Dialog */}
    <Dialog open={planPickerOpen} onOpenChange={o => { if (!o) { setPlanPickerOpen(false); setPickedAnalysisId(""); setPickedPlans(new Set()); } }}>
      <DialogContent className="sm:max-w-2xl max-h-[80vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="p-6 border-b">
          <DialogTitle>Add Plans from Plan Analysis</DialogTitle>
          <DialogDescription>Select a plan analysis, then choose which plans to include in this guide.</DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="space-y-2">
            <Label>Plan Analysis</Label>
            <Select
              value={pickedAnalysisId}
              onValueChange={v => { setPickedAnalysisId(v); setPickedPlans(new Set()); }}
            >
              <SelectTrigger className="mt-1.5">
                <SelectValue placeholder="Select a plan analysis…" />
              </SelectTrigger>
              <SelectContent>
                {analyses.map(a => (
                  <SelectItem key={a.id} value={String(a.id)}>
                    {a.groupName} — {a.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {pickedAnalysisId && pickedAnalysis && (
            <div className="space-y-3">
              {Object.entries(
                (pickedAnalysis.plans || []).reduce<Record<string, QuotePlan[]>>((acc, plan) => {
                  const ct = plan.coverageType;
                  if (!acc[ct]) acc[ct] = [];
                  acc[ct].push(plan);
                  return acc;
                }, {})
              ).map(([ct, ctPlans]) => (
                <div key={ct}>
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                    {COVERAGE_LABELS[ct] || ct}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ctPlans.map(plan => {
                      const key = `${plan.coverageType}::${plan.planNumber}::${plan.role}`;
                      const checked = pickedPlans.has(key);
                      const alreadyAdded = (local.selectedPlans || []).some(
                        r => r.quoteAnalysisId === parseInt(pickedAnalysisId) &&
                             r.coverageType === ct &&
                             r.planNumber === plan.planNumber &&
                             r.role === plan.role
                      );
                      return (
                        <button
                          key={key}
                          disabled={alreadyAdded}
                          onClick={() => {
                            if (alreadyAdded) return;
                            const next = new Set(pickedPlans);
                            if (next.has(key)) next.delete(key); else next.add(key);
                            setPickedPlans(next);
                          }}
                          className={`flex items-center gap-3 p-3 rounded-md border text-left transition-colors ${
                            alreadyAdded
                              ? "opacity-40 cursor-not-allowed bg-muted border-border"
                              : checked
                              ? "bg-blue-50 border-blue-200 ring-1 ring-blue-200"
                              : "bg-white border-slate-200 hover:border-slate-300"
                          }`}
                        >
                          {checked
                            ? <CheckSquare className="h-4 w-4 text-blue-600 flex-shrink-0" />
                            : <Square className="h-4 w-4 text-slate-300 flex-shrink-0" />
                          }
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">{plan.carrier || "Unknown Carrier"}</p>
                            <p className="text-[10px] text-slate-500 uppercase tracking-tight">
                              {ROLE_LABELS[plan.role] || plan.role}
                              {plan.planType ? ` · ${plan.planType}` : ""}
                              {alreadyAdded ? " · Added" : ""}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 bg-slate-50 border-t flex items-center justify-between">
          <span className="text-sm text-slate-500">
            {pickedPlans.size} plan{pickedPlans.size !== 1 ? "s" : ""} selected
          </span>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => { setPlanPickerOpen(false); setPickedAnalysisId(""); setPickedPlans(new Set()); }}>
              Cancel
            </Button>
            <Button onClick={addSelectedPlans} disabled={pickedPlans.size === 0}>
              Add {pickedPlans.size > 0 ? `${pickedPlans.size} ` : ""}Plan{pickedPlans.size !== 1 ? "s" : ""}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  </div>
);
}
