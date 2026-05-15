import { useState, useEffect, useMemo } from "react";
import { useUser } from "@clerk/react";
import { format } from "date-fns";
import { useListGroups, useCreateGroup } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from "@/components/ui/sheet";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Send, Plus, Search, Trash2, ChevronRight, ChevronLeft, Check, FileUp,
  Building2, Mail, FileText, X, Eye, RefreshCw, CheckCircle2, AlertCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { MetricStrip } from "@/components/ui/metric-strip";
import { Toolbar } from "@/components/ui/toolbar";
import { ListCard, ListRow, RowIcon, ListEmpty, ListRowSkeleton } from "@/components/ui/list-card";
import {
  rfpApi, RfpSubmission, RfpCarrier, RfpSendResult,
  RFP_CARRIER_STATUS_LABELS, RFP_CARRIER_STATUS_COLORS, getFilteredCarriers,
} from "@/lib/rfpApi";
import { COVERAGE_TYPES, COVERAGE_TYPE_LABELS, COVERAGE_BADGE_COLORS } from "@/lib/quotesApi";

const STEPS = [
  { label: "Group & Coverage" },
  { label: "Carriers" },
  { label: "Documents" },
  { label: "Message" },
  { label: "Review & Send" },
];

const DOC_TYPES: { key: string; label: string; always?: boolean; medical?: boolean; ancillary?: boolean }[] = [
  { key: "census",          label: "Census",          always: true },
  { key: "current_renewal", label: "Current/Renewal", always: true },
  { key: "sbcs",            label: "SBCs",            medical: true },
  { key: "plan_summaries",  label: "Plan Summaries",  ancillary: true },
  { key: "other",           label: "Other",           always: true },
];

const ANCILLARY_COVERAGE_VALUES = new Set([
  "dental","vision","life","std","ltd","vol_life","vol_ci","vol_accident","vol_hospital",
]);

const MEDICAL_COMMISSION_TYPES = [
  { value: "pct_premium", label: "% of Premium" },
  { value: "pepm", label: "$ PEPM" },
];

const ANCILLARY_COMMISSION_TYPES = [
  { value: "flat_pct", label: "Flat %" },
  { value: "graded_pct", label: "Graded %" },
];

interface CommissionMedical { type: "pct_premium" | "pepm"; amount: string }
interface CommissionAncillary { type: "flat_pct" | "graded_pct"; amount: string; year2Amount: string }

function buildCommissionString(
  hasMedical: boolean,
  hasAncillary: boolean,
  med: CommissionMedical,
  anc: CommissionAncillary
): string {
  const parts: string[] = [];
  if (hasMedical && med.amount) {
    if (med.type === "pct_premium") parts.push(`Medical: ${med.amount}% of premium`);
    else parts.push(`Medical: $${med.amount} PEPM`);
  }
  if (hasAncillary && anc.amount) {
    if (anc.type === "flat_pct") parts.push(`Ancillary: ${anc.amount}% flat`);
    else if (anc.year2Amount) parts.push(`Ancillary: ${anc.amount}% Yr 1 / ${anc.year2Amount}% Yr 2+`);
    else parts.push(`Ancillary: ${anc.amount}% graded`);
  }
  return parts.join("; ");
}

interface CarrierEntry {
  name: string;
  email: string;
  coverageTypes: string[];
}

export default function RFPPage() {
  const { user } = useUser();
  const { data: groups } = useListGroups({});
  const createGroupMutation = useCreateGroup();
  const [rfps, setRfps] = useState<RfpSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [sendResult, setSendResult] = useState<RfpSendResult | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  // Wizard state
  const [groupId, setGroupId] = useState<number | "">("");
  const [newGroupMode, setNewGroupMode] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [selectedCoverages, setSelectedCoverages] = useState<string[]>([]);
  const [effectiveDate, setEffectiveDate] = useState("");
  const [brokerName, setBrokerName] = useState("");
  const [brokerageName, setBrokerageName] = useState("");
  const [medicalCommission, setMedicalCommission] = useState<CommissionMedical>({ type: "pct_premium", amount: "" });
  const [ancillaryCommission, setAncillaryCommission] = useState<CommissionAncillary>({ type: "flat_pct", amount: "", year2Amount: "" });
  const [selectedCarriers, setSelectedCarriers] = useState<CarrierEntry[]>([]);
  const [carrierSearch, setCarrierSearch] = useState("");
  const [customCarrier, setCustomCarrier] = useState("");
  const [selectedDocTypes, setSelectedDocTypes] = useState<string[]>([]);
  const [docFilesByType, setDocFilesByType] = useState<Record<string, File[]>>({});

  // All File objects for FormData upload
  const allDocFiles = Object.values(docFilesByType).flat();

  // Flat list of "DocType: filename" strings for storage and display
  const documentNames = Object.entries(docFilesByType)
    .filter(([, files]) => files.length > 0)
    .flatMap(([type, files]) => files.map(f => `${type}: ${f.name}`));

  const [emailSubject, setEmailSubject] = useState("");
  const [emailMessage, setEmailMessage] = useState("");

  useEffect(() => {
    rfpApi.list().then(setRfps).finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return rfps.filter(r =>
      !q || r.groupName.toLowerCase().includes(q) || r.title.toLowerCase().includes(q)
    );
  }, [rfps, search]);

  const groupName = useMemo(() => {
    if (newGroupMode) return newGroupName.trim();
    if (!groupId) return "";
    return (groups as any[])?.find((g: any) => g.id === groupId)?.name ?? "";
  }, [groupId, newGroupMode, newGroupName, groups]);

  const hasMedical = selectedCoverages.includes("medical");
  const hasAncillary = selectedCoverages.some(c => ANCILLARY_COVERAGE_VALUES.has(c));
  const requestedCommission = buildCommissionString(hasMedical, hasAncillary, medicalCommission, ancillaryCommission);

  // Visible doc types for step 3 — conditional on coverage selection
  const visibleDocTypes = DOC_TYPES.filter(d =>
    d.always || (d.medical && hasMedical) || (d.ancillary && hasAncillary)
  );

  const resetWizard = () => {
    setStep(0);
    setGroupId("");
    setNewGroupMode(false);
    setNewGroupName("");
    setSelectedCoverages([]);
    setEffectiveDate("");
    setBrokerName([user?.firstName, user?.lastName].filter(Boolean).join(" ") || "");
    setBrokerageName("");
    setMedicalCommission({ type: "pct_premium", amount: "" });
    setAncillaryCommission({ type: "flat_pct", amount: "", year2Amount: "" });
    setSelectedCarriers([]);
    setCarrierSearch("");
    setCustomCarrier("");
    setSelectedDocTypes([]);
    setDocFilesByType({});
    setEmailSubject("");
    setEmailMessage("");
  };

  const openWizard = () => {
    resetWizard();
    setSendResult(null);
    setSendError(null);
    setWizardOpen(true);
  };

  // Auto-fill email template when reaching Step 4
  useEffect(() => {
    if (step === 3 && groupName && selectedCarriers.length > 0) {
      const coverageLabels = selectedCoverages.map(c => COVERAGE_TYPE_LABELS[c] ?? c).join(", ");
      const brokerLine = brokerName && brokerageName
        ? `${brokerName} of ${brokerageName}`
        : brokerName || brokerageName || "our brokerage";
      const docsBlock = documentNames.length > 0
        ? documentNames.map(d => `  • ${d}`).join("\n")
        : "  • See attached";
      const commissionLine = requestedCommission
        ? `\nRequested Commission: ${requestedCommission}\n`
        : "";
      if (!emailSubject) {
        setEmailSubject(`RFP – ${groupName}${effectiveDate ? ` – Effective ${effectiveDate}` : ""}`);
      }
      if (!emailMessage) {
        setEmailMessage(
          `Hello,\n\nThis RFP is submitted on behalf of ${brokerLine}.\n\nPlease find the attached Request for Proposal for ${groupName}${effectiveDate ? `, effective ${effectiveDate}` : ""}.\n\nWe are requesting competitive quotes for the following coverage${selectedCoverages.length > 1 ? "s" : ""}: ${coverageLabels}.${commissionLine}\n\nAttached documents:\n${docsBlock}\n\nPlease respond with your best rates by [deadline]. If you have any questions, do not hesitate to contact us.\n\nThank you for your time and partnership.\n\nBest regards,\n${[user?.firstName, user?.lastName].filter(Boolean).join(" ") || "Paragon Team"}\nParagon Partners`
        );
      }
    }
  }, [step]);

  const toggleCoverage = (ct: string) => {
    setSelectedCoverages(prev =>
      prev.includes(ct) ? prev.filter(x => x !== ct) : [...prev, ct]
    );
  };

  const toggleCarrier = (name: string) => {
    setSelectedCarriers(prev => {
      if (prev.find(c => c.name === name)) {
        return prev.filter(c => c.name !== name);
      }
      return [...prev, { name, email: "", coverageTypes: selectedCoverages }];
    });
  };

  const addCustomCarrier = () => {
    const name = customCarrier.trim();
    if (!name || selectedCarriers.find(c => c.name === name)) return;
    setSelectedCarriers(prev => [...prev, { name, email: "", coverageTypes: selectedCoverages }]);
    setCustomCarrier("");
  };

  const updateCarrierEmail = (name: string, email: string) => {
    setSelectedCarriers(prev => prev.map(c => c.name === name ? { ...c, email } : c));
  };

  const handleFileChangeForType = (docType: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files ?? []);
    setDocFilesByType(prev => {
      const existing = prev[docType] ?? [];
      const existingNames = new Set(existing.map(f => f.name));
      const newFiles = incoming.filter(f => !existingNames.has(f.name));
      return { ...prev, [docType]: [...existing, ...newFiles] };
    });
    e.target.value = "";
  };

  const removeDocFile = (docType: string, fileName: string) => {
    setDocFilesByType(prev => {
      const updated = (prev[docType] ?? []).filter(f => f.name !== fileName);
      return { ...prev, [docType]: updated };
    });
  };

  const toggleDocType = (label: string) => {
    setSelectedDocTypes(prev => {
      const next = prev.includes(label) ? prev.filter(l => l !== label) : [...prev, label];
      // Clear files for deselected types
      if (prev.includes(label)) {
        setDocFilesByType(files => { const copy = { ...files }; delete copy[label]; return copy; });
      }
      return next;
    });
  };

  const canProceed = () => {
    if (step === 0) {
      const hasGroup = newGroupMode ? newGroupName.trim().length > 0 : groupId !== "";
      return hasGroup && selectedCoverages.length > 0;
    }
    if (step === 1) return selectedCarriers.length > 0;
    if (step === 2) {
      return selectedDocTypes.length > 0 &&
        selectedDocTypes.every(type => (docFilesByType[type]?.length ?? 0) > 0);
    }
    return true;
  };

  const handleSubmit = async (asDraft: boolean) => {
    if (!newGroupMode && !groupId) return;
    if (newGroupMode && !newGroupName.trim()) return;
    setSubmitting(true);
    setSendResult(null);
    setSendError(null);
    try {
      let resolvedGroupId = groupId ? Number(groupId) : 0;
      if (newGroupMode && newGroupName.trim()) {
        const created = await createGroupMutation.mutateAsync({ name: newGroupName.trim() } as any);
        resolvedGroupId = (created as any)?.id ?? 0;
      }
      const rfp = await rfpApi.create({
        groupId: resolvedGroupId,
        groupName,
        title: `RFP – ${groupName}${effectiveDate ? ` – ${effectiveDate}` : ""}`,
        coverageTypes: selectedCoverages,
        effectiveDate: effectiveDate || undefined,
        brokerName: brokerName || undefined,
        brokerageName: brokerageName || undefined,
        requestedCommission: requestedCommission || undefined,
        emailSubject: emailSubject || undefined,
        emailMessage: emailMessage || undefined,
        documentNames,
        carriers: selectedCarriers.map(c => ({
          carrierName: c.name,
          carrierEmail: c.email || undefined,
          coverageTypes: c.coverageTypes,
        })),
      });
      if (!asDraft) {
        const result = await rfpApi.send(rfp!.id, allDocFiles);
        setSendResult(result);
        setRfps(prev => [{ ...rfp!, ...(result.rfp ?? {}), carriers: result.rfp?.carriers ?? rfp!.carriers } as any, ...prev]);
        // Keep wizard open to show result — user closes manually
      } else {
        setRfps(prev => [rfp!, ...prev]);
        setWizardOpen(false);
        resetWizard();
      }
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "Send failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm("Delete this RFP?")) return;
    setDeleting(id);
    await rfpApi.delete(id);
    setRfps(prev => prev.filter(r => r.id !== id));
    setDeleting(null);
  };

  const handleCarrierStatus = async (rfp: RfpSubmission, carrier: RfpCarrier, status: string) => {
    const updated = await rfpApi.updateCarrierStatus(rfp.id, carrier.id, status);
    setRfps(prev => prev.map(r =>
      r.id === rfp.id
        ? { ...r, carriers: r.carriers.map(c => c.id === carrier.id ? updated : c) }
        : r
    ));
  };

  const carrierSuggestions = useMemo(() => {
    const q = carrierSearch.toLowerCase();
    const pool = getFilteredCarriers(hasMedical, hasAncillary);
    return pool.filter(c =>
      c.toLowerCase().includes(q) && !selectedCarriers.find(s => s.name === c)
    );
  }, [carrierSearch, selectedCarriers, hasMedical, hasAncillary]);

  // Step content
  const renderStep = () => {
    if (step === 0) return (
      <div className="space-y-4">
        {/* Group Selection */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>Client Group <span className="text-destructive">*</span></Label>
            <button
              type="button"
              onClick={() => { setNewGroupMode(m => !m); setGroupId(""); setNewGroupName(""); }}
              className="text-xs text-primary hover:underline flex items-center gap-1"
            >
              {newGroupMode ? <><X className="h-3 w-3" />Pick existing</> : <><Plus className="h-3 w-3" />Add new group</>}
            </button>
          </div>
          {newGroupMode ? (
            <Input
              autoFocus
              placeholder="Enter group name…"
              value={newGroupName}
              onChange={e => setNewGroupName(e.target.value)}
            />
          ) : (
            <Select value={String(groupId)} onValueChange={v => setGroupId(Number(v))}>
              <SelectTrigger><SelectValue placeholder="Select a group…" /></SelectTrigger>
              <SelectContent>
                {(groups as any[] | undefined)?.map((g: any) => (
                  <SelectItem key={g.id} value={String(g.id)}>{g.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        {/* Broker Identity */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label>Broker Name</Label>
            <Input value={brokerName} onChange={e => setBrokerName(e.target.value)} placeholder="e.g. Thomas Pomeroy" />
          </div>
          <div className="space-y-2">
            <Label>Brokerage</Label>
            <Input value={brokerageName} onChange={e => setBrokerageName(e.target.value)} placeholder="e.g. Pomeroy & Associates" />
          </div>
        </div>

        {/* Coverage Lines */}
        <div className="space-y-2">
          <Label>Coverage Lines <span className="text-destructive">*</span></Label>
          <div className="grid grid-cols-2 gap-2">
            {COVERAGE_TYPES.map(ct => (
              <label key={ct.value} className={cn(
                "flex items-center gap-2 p-2.5 rounded-md border cursor-pointer text-sm transition-colors",
                selectedCoverages.includes(ct.value)
                  ? "border-primary bg-primary/5 text-foreground"
                  : "border-border hover:border-primary/40"
              )}>
                <Checkbox
                  checked={selectedCoverages.includes(ct.value)}
                  onCheckedChange={() => toggleCoverage(ct.value)}
                />
                {ct.label}
              </label>
            ))}
          </div>
        </div>

        {/* Effective Date */}
        <div className="space-y-2">
          <Label>Effective Date</Label>
          <Input type="date" value={effectiveDate} onChange={e => setEffectiveDate(e.target.value)} className="max-w-[200px]" />
        </div>

        {/* Commission — conditional by coverage type */}
        {(hasMedical || hasAncillary) && (
          <div className="space-y-3 rounded-lg border p-4 bg-muted/20">
            <Label className="text-sm font-semibold">Requested Commission</Label>

            {hasMedical && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Medical</p>
                <div className="flex gap-2 items-start">
                  <Select
                    value={medicalCommission.type}
                    onValueChange={v => setMedicalCommission(prev => ({ ...prev, type: v as any }))}
                  >
                    <SelectTrigger className="w-44 flex-shrink-0">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MEDICAL_COMMISSION_TYPES.map(t => (
                        <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="relative flex-1">
                    {medicalCommission.type === "pepm" && (
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                    )}
                    <Input
                      className={medicalCommission.type === "pepm" ? "pl-6" : ""}
                      placeholder={medicalCommission.type === "pct_premium" ? "e.g. 3" : "e.g. 5.00"}
                      value={medicalCommission.amount}
                      onChange={e => setMedicalCommission(prev => ({ ...prev, amount: e.target.value }))}
                    />
                    {medicalCommission.type === "pct_premium" && (
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">%</span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {hasAncillary && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Ancillary</p>
                <div className="flex gap-2 items-start">
                  <Select
                    value={ancillaryCommission.type}
                    onValueChange={v => setAncillaryCommission(prev => ({ ...prev, type: v as any, year2Amount: "" }))}
                  >
                    <SelectTrigger className="w-44 flex-shrink-0">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ANCILLARY_COMMISSION_TYPES.map(t => (
                        <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {ancillaryCommission.type === "flat_pct" ? (
                    <div className="relative flex-1">
                      <Input
                        placeholder="e.g. 4"
                        value={ancillaryCommission.amount}
                        onChange={e => setAncillaryCommission(prev => ({ ...prev, amount: e.target.value }))}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">%</span>
                    </div>
                  ) : (
                    <div className="flex gap-2 flex-1">
                      <div className="relative flex-1">
                        <Input
                          placeholder="Yr 1 %"
                          value={ancillaryCommission.amount}
                          onChange={e => setAncillaryCommission(prev => ({ ...prev, amount: e.target.value }))}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">%</span>
                      </div>
                      <div className="relative flex-1">
                        <Input
                          placeholder="Yr 2+ %"
                          value={ancillaryCommission.year2Amount}
                          onChange={e => setAncillaryCommission(prev => ({ ...prev, year2Amount: e.target.value }))}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">%</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {requestedCommission && (
              <p className="text-xs text-emerald-700 font-medium bg-emerald-50 rounded px-2 py-1 border border-emerald-200">
                Preview: {requestedCommission}
              </p>
            )}
          </div>
        )}
      </div>
    );

    if (step === 1) {
      const carrierContext = hasMedical && hasAncillary
        ? "medical & ancillary"
        : hasMedical ? "medical" : "ancillary";
    return (
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm text-muted-foreground">Select the carriers to send this RFP to. Add an email address per carrier for tracking.</p>
          <span className="text-[11px] bg-primary/10 text-primary border border-primary/20 rounded-full px-2.5 py-0.5 whitespace-nowrap font-medium flex-shrink-0">
            Showing {carrierContext} carriers
          </span>
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search carriers…"
            value={carrierSearch}
            onChange={e => setCarrierSearch(e.target.value)}
          />
        </div>

        {carrierSuggestions.length > 0 && (
          <div className="border rounded-md divide-y max-h-44 overflow-y-auto">
            {carrierSuggestions.map(name => (
              <button
                key={name}
                onClick={() => toggleCarrier(name)}
                className="w-full flex items-center gap-3 px-3 py-2 text-sm hover:bg-muted/50 text-left"
              >
                <Plus className="h-3.5 w-3.5 text-muted-foreground" />
                {name}
              </button>
            ))}
          </div>
        )}

        <div className="flex gap-2">
          <Input
            placeholder="Add custom carrier…"
            value={customCarrier}
            onChange={e => setCustomCarrier(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addCustomCarrier(); } }}
            className="flex-1"
          />
          <Button variant="outline" size="sm" onClick={addCustomCarrier} disabled={!customCarrier.trim()}>
            <Plus className="h-4 w-4" />
          </Button>
        </div>

        {selectedCarriers.length > 0 && (
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground uppercase tracking-wider">Selected Carriers ({selectedCarriers.length})</Label>
            <div className="space-y-2">
              {selectedCarriers.map(carrier => (
                <div key={carrier.name} className="border rounded-md p-3 space-y-2 bg-muted/20">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm">{carrier.name}</span>
                    <button onClick={() => toggleCarrier(carrier.name)} className="text-muted-foreground hover:text-destructive">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <Input
                    placeholder="Carrier email address"
                    value={carrier.email}
                    onChange={e => updateCarrierEmail(carrier.name, e.target.value)}
                    className="h-8 text-sm"
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
    } // end step 1

    if (step === 2) return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">Select the document types to include, then upload a file for each. All selected types must have a file before you can continue.</p>

        {/* Doc type toggles */}
        <div className="grid grid-cols-2 gap-2">
          {visibleDocTypes.map(d => {
            const selected = selectedDocTypes.includes(d.label);
            const hasFile = (docFilesByType[d.label]?.length ?? 0) > 0;
            return (
              <button
                key={d.key}
                onClick={() => toggleDocType(d.label)}
                className={cn(
                  "flex items-center gap-2 p-2.5 rounded-md border text-sm transition-colors text-left",
                  selected
                    ? hasFile
                      ? "border-[#0B8F7A] bg-[#0B8F7A]/5 text-foreground"
                      : "border-primary bg-primary/5 text-foreground"
                    : "border-border hover:border-primary/40 text-muted-foreground"
                )}
              >
                {selected && hasFile
                  ? <CheckCircle2 className="h-4 w-4 text-[#0B8F7A] flex-shrink-0" />
                  : <FileText className="h-4 w-4 flex-shrink-0" />}
                {d.label}
              </button>
            );
          })}
        </div>

        {/* Upload area per selected type */}
        {selectedDocTypes.length > 0 && (
          <div className="space-y-3">
            {selectedDocTypes.map(docType => {
              const files = docFilesByType[docType] ?? [];
              const inputId = `file-upload-${docType.replace(/\s+/g, "-").toLowerCase()}`;
              return (
                <div key={docType} className="rounded-md border p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">{docType}</span>
                    {files.length === 0 && (
                      <span className="text-xs text-destructive">Required</span>
                    )}
                    {files.length > 0 && (
                      <span className="text-xs text-[#0B8F7A]">{files.length} file{files.length > 1 ? "s" : ""}</span>
                    )}
                  </div>
                  <label
                    htmlFor={inputId}
                    className="flex items-center justify-center gap-2 border border-dashed rounded-md p-2.5 cursor-pointer hover:border-primary/40 transition-colors text-xs text-muted-foreground"
                  >
                    <FileUp className="h-4 w-4" />
                    Click to upload {docType} file{files.length > 0 ? " (add more)" : ""}
                    <input
                      id={inputId}
                      type="file"
                      multiple
                      className="hidden"
                      onChange={e => handleFileChangeForType(docType, e)}
                    />
                  </label>
                  {files.length > 0 && (
                    <div className="space-y-1">
                      {files.map(file => (
                        <div key={file.name} className="flex items-center justify-between py-1 px-2 bg-muted/30 rounded text-xs">
                          <span className="flex items-center gap-1.5">
                            <FileText className="h-3 w-3 text-muted-foreground" />
                            {file.name}
                            <span className="text-muted-foreground/60">({(file.size / 1024).toFixed(0)} KB)</span>
                          </span>
                          <button onClick={() => removeDocFile(docType, file.name)} className="text-muted-foreground hover:text-destructive">
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Validation hint */}
        {selectedDocTypes.length > 0 && !canProceed() && (
          <p className="text-xs text-destructive">
            Upload at least one file for each selected document type to continue.
          </p>
        )}
      </div>
    );

    if (step === 3) return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">Compose the email that will be sent to each carrier. You can customize the template below.</p>
        <div className="space-y-2">
          <Label>Subject Line</Label>
          <Input value={emailSubject} onChange={e => setEmailSubject(e.target.value)} placeholder="RFP – Client Name – Effective Date" />
        </div>
        <div className="space-y-2">
          <Label>Message Body</Label>
          <Textarea
            value={emailMessage}
            onChange={e => setEmailMessage(e.target.value)}
            className="min-h-[260px] text-sm font-mono resize-y"
            placeholder="Compose your email message here…"
          />
        </div>
      </div>
    );

    // Step 5: Review
    const coverageLabels = selectedCoverages.map(c => COVERAGE_TYPE_LABELS[c] ?? c);
    return (
      <div className="space-y-5 text-sm">
        <div className="rounded-lg border bg-muted/20 p-4 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-base">
            <Building2 className="h-4 w-4 text-primary" />
            {groupName || "—"}
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-muted-foreground">
            {(brokerName || brokerageName) && (
              <>
                <span>Submitted by</span>
                <span className="text-foreground">
                  {brokerName && brokerageName ? `${brokerName} of ${brokerageName}` : brokerName || brokerageName}
                </span>
              </>
            )}
            <span>Coverage Lines</span>
            <span className="text-foreground">{coverageLabels.join(", ") || "—"}</span>
            {effectiveDate && <><span>Effective Date</span><span className="text-foreground">{effectiveDate}</span></>}
            {requestedCommission && <><span>Requested Commission</span><span className="text-foreground font-medium text-emerald-700">{requestedCommission}</span></>}
            <span>Documents</span>
            <span className="text-foreground">{documentNames.length > 0 ? `${documentNames.length} attached` : "None"}</span>
          </div>
        </div>

        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground uppercase tracking-wider">Carriers ({selectedCarriers.length})</Label>
          <div className="rounded-lg border divide-y">
            {selectedCarriers.map(c => (
              <div key={c.name} className="flex items-center gap-3 px-3 py-2">
                <Check className="h-4 w-4 text-emerald-600 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="font-medium">{c.name}</p>
                  {c.email && <p className="text-xs text-muted-foreground truncate">{c.email}</p>}
                </div>
                <Badge variant="outline" className="text-[10px] bg-slate-50">Pending</Badge>
              </div>
            ))}
          </div>
        </div>

        {emailSubject && (
          <div className="rounded-lg border p-3 space-y-1.5">
            <p className="font-medium flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" /> {emailSubject}</p>
            <p className="text-muted-foreground text-xs line-clamp-3 whitespace-pre-wrap">{emailMessage}</p>
          </div>
        )}

        {/* Send error */}
        {sendError && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-red-800 text-sm flex gap-2 items-start">
            <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
            <div>
              <p className="font-medium">Send failed</p>
              <p className="text-xs mt-0.5">{sendError}</p>
            </div>
          </div>
        )}

        {/* Send success result */}
        {sendResult && (
          <div className="rounded-lg border p-4 space-y-3">
            <div className="flex items-center gap-2 text-emerald-700 font-medium">
              <CheckCircle2 className="h-4 w-4" />
              RFP submitted successfully
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
              {sendResult.graphEnabled ? (
                <>
                  <span>Emails sent via Outlook</span>
                  <span className="text-foreground font-medium">{sendResult.carriersSent.length} carrier{sendResult.carriersSent.length !== 1 ? "s" : ""}</span>
                  {sendResult.carriersSkipped.length > 0 && (
                    <>
                      <span>Skipped (no email address)</span>
                      <span className="text-amber-700">{sendResult.carriersSkipped.join(", ")}</span>
                    </>
                  )}
                  {sendResult.errors.length > 0 && (
                    <>
                      <span className="text-red-600">Send errors</span>
                      <span className="text-red-600">{sendResult.errors.join("; ")}</span>
                    </>
                  )}
                </>
              ) : (
                <>
                  <span>Status</span>
                  <span className="text-amber-700 font-medium">Marked sent (Outlook not yet configured)</span>
                  <span>Carriers updated</span>
                  <span className="text-foreground">{selectedCarriers.length}</span>
                </>
              )}
            </div>
          </div>
        )}

        {/* Pre-send info — only show before sending */}
        {!sendResult && !sendError && (
          <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 text-blue-800 text-xs flex gap-2">
            <Mail className="h-4 w-4 mt-0.5 flex-shrink-0" />
            <span>
              Each carrier will receive an individual email from the Paragon mailbox with your attached documents.
              {selectedCarriers.filter(c => !c.email).length > 0 && (
                <> <strong>{selectedCarriers.filter(c => !c.email).length} carrier(s) have no email address</strong> and will be marked sent without delivery.</>
              )}
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Overview"
        title="RFP Management"
        description="Send and track carrier RFPs across all coverage lines"
        action={
          <Button onClick={openWizard} className="gap-2">
            <Plus className="h-4 w-4" />
            New RFP
          </Button>
        }
      />

      <MetricStrip metrics={[
        { label: "Total RFPs",     value: rfps.length },
        { label: "In Progress",    value: rfps.filter(r => r.status === "sent").length },
        { label: "Completed",      value: rfps.filter(r => r.status === "complete").length },
        { label: "Carrier Quotes", value: rfps.reduce((acc, r) => acc + (r.carriers?.length || 0), 0) },
      ]} />

      <Toolbar
        search={{ value: search, onChange: setSearch, placeholder: "Search by group or title…" }}
      />

      {loading ? (
        <ListRowSkeleton count={4} />
      ) : filtered.length === 0 ? (
        <ListCard>
          <ListEmpty
            icon={Send}
            title="No RFPs yet"
            description='Click "New RFP" to send your first carrier request.'
          />
        </ListCard>
      ) : (
        <ListCard>
          {filtered.map(rfp => {
            const subtitleParts = [
              rfp.brokerName && rfp.brokerageName
                ? `${rfp.brokerName} · ${rfp.brokerageName}`
                : (rfp.brokerName || rfp.brokerageName),
              rfp.effectiveDate ? `Eff. ${rfp.effectiveDate}` : null,
              `Created ${format(new Date(rfp.createdAt), "MMM d")}`,
            ].filter(Boolean).join("  ·  ");

            return (
              <ContextMenu key={rfp.id}>
                <ContextMenuTrigger asChild>
                  <ListRow
                    leading={<RowIcon icon={Send} accent="violet" />}
                    title={rfp.groupName}
                    badge={
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <StatusBadge status={rfp.status} />
                        {(rfp.coverageTypes ?? []).slice(0, 3).map(ct => (
                          <span key={ct} className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium border leading-none", COVERAGE_BADGE_COLORS[ct] ?? "bg-slate-100 text-slate-600 border-slate-200")}>
                            {COVERAGE_TYPE_LABELS[ct] ?? ct}
                          </span>
                        ))}
                        {(rfp.coverageTypes ?? []).length > 3 && (
                          <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200 leading-none">
                            +{rfp.coverageTypes.length - 3}
                          </span>
                        )}
                        {rfp.requestedCommission && (
                          <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold border bg-emerald-50 text-emerald-700 border-emerald-200 leading-none">
                            {rfp.requestedCommission}
                          </span>
                        )}
                      </div>
                    }
                    subtitle={subtitleParts}
                    meta={
                      rfp.carriers.length > 0 ? (
                        <div className="flex items-center gap-1 flex-wrap justify-end max-w-[320px]" onClick={e => e.stopPropagation()}>
                          {rfp.carriers.map(c => (
                            <Tooltip key={c.id}>
                              <TooltipTrigger asChild>
                                <Select
                                  value={c.status}
                                  onValueChange={status => handleCarrierStatus(rfp, c, status)}
                                >
                                  <SelectTrigger className={cn("h-6 px-2 text-[10px] font-medium rounded-full border w-auto gap-1 focus:ring-0", RFP_CARRIER_STATUS_COLORS[c.status])}>
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {Object.entries(RFP_CARRIER_STATUS_LABELS).map(([v, label]) => (
                                      <SelectItem key={v} value={v} className="text-xs">{label}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </TooltipTrigger>
                              <TooltipContent side="top">
                                <p className="text-xs font-medium">{c.carrierName}</p>
                                {c.sentAt && <p className="text-xs text-muted-foreground">Sent {format(new Date(c.sentAt), "MMM d, yyyy")}</p>}
                                {c.carrierEmail && <p className="text-xs text-muted-foreground">{c.carrierEmail}</p>}
                              </TooltipContent>
                            </Tooltip>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[12px] text-slate-400">No carriers</span>
                      )
                    }
                    trailing={
                      <div onClick={e => e.stopPropagation()}>
                        <Button
                          variant="ghost" size="icon"
                          className="h-7 w-7 text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                          disabled={deleting === rfp.id}
                          onClick={e => handleDelete(rfp.id, e)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    }
                  />
                </ContextMenuTrigger>
                <ContextMenuContent>
                  <ContextMenuItem onClick={() => handleCarrierStatus(rfp, rfp.carriers[0], "sent")} disabled={rfp.carriers.length === 0}>
                    <Send className="mr-2 h-4 w-4" />
                    Mark All Sent
                  </ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    className="text-destructive focus:text-destructive focus:bg-destructive/10"
                    onClick={e => handleDelete(rfp.id, e as any)}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Delete
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
            );
          })}
        </ListCard>
      )}

      {/* New RFP Wizard Sheet */}
      <Sheet open={wizardOpen} onOpenChange={open => { if (!open) setWizardOpen(false); }}>
        <SheetContent side="right" className="w-full sm:max-w-xl flex flex-col p-0">
          <SheetHeader className="px-6 pt-6 pb-4 border-b">
            <SheetTitle className="flex items-center gap-2">
              <Send className="h-5 w-5 text-primary" />
              New RFP
            </SheetTitle>
            {/* Step indicators */}
            <div className="flex items-center gap-1 mt-3">
              {STEPS.map((s, i) => (
                <div key={i} className="flex items-center">
                  <div className={cn(
                    "flex items-center justify-center w-6 h-6 rounded-full text-[10px] font-bold transition-colors",
                    i < step ? "bg-primary text-primary-foreground" :
                    i === step ? "bg-primary text-primary-foreground ring-2 ring-primary ring-offset-1" :
                    "bg-muted text-muted-foreground"
                  )}>
                    {i < step ? <Check className="h-3 w-3" /> : i + 1}
                  </div>
                  {i < STEPS.length - 1 && (
                    <div className={cn("h-px w-6 mx-0.5 transition-colors", i < step ? "bg-primary" : "bg-border")} />
                  )}
                </div>
              ))}
              <span className="ml-3 text-xs text-muted-foreground">{STEPS[step].label}</span>
            </div>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto px-6 py-5">
            {renderStep()}
          </div>

          <SheetFooter className="px-6 py-4 border-t flex gap-2">
            {sendResult ? (
              <>
                <div className="flex-1" />
                <Button size="sm" onClick={() => { setWizardOpen(false); resetWizard(); setSendResult(null); }}>
                  <Check className="h-4 w-4 mr-1.5" /> Done
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" size="sm" disabled={submitting} onClick={() => step === 0 ? setWizardOpen(false) : setStep(s => s - 1)}>
                  {step === 0 ? <><X className="h-4 w-4 mr-1" />Cancel</> : <><ChevronLeft className="h-4 w-4 mr-1" />Back</>}
                </Button>
                <div className="flex-1" />
                {step < STEPS.length - 1 ? (
                  <Button size="sm" onClick={() => setStep(s => s + 1)} disabled={!canProceed()}>
                    Next <ChevronRight className="h-4 w-4 ml-1" />
                  </Button>
                ) : (
                  <>
                    <Button variant="outline" size="sm" onClick={() => handleSubmit(true)} disabled={submitting}>
                      Save Draft
                    </Button>
                    <Button size="sm" onClick={() => handleSubmit(false)} disabled={submitting}>
                      <Send className="h-4 w-4 mr-1.5" />
                      {submitting ? "Sending…" : "Send RFP"}
                    </Button>
                  </>
                )}
              </>
            )}
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
