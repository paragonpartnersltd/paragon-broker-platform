import { useState, useRef } from "react";
import { useRoute, Link } from "wouter";
import { 
  useGetAudit, 
  useListFindings, 
  useCreateFinding,
  useDeleteFinding,
  useUpdateAudit,
  useDeleteAudit,
  getGetAuditQueryKey,
  getListFindingsQueryKey,
  getListFindingsQueryOptions,
  listFindings
} from "@workspace/api-client-react";
import { useQueryClient, useQueries } from "@tanstack/react-query";
import { useAuth, useUser } from "@clerk/react";
import { 
  ArrowLeft, 
  AlertTriangle, 
  Info, 
  AlertCircle, 
  CheckCircle,
  Plus,
  Trash2,
  MoreVertical,
  Upload,
  FileText,
  Sparkles,
  Loader2,
  X,
  FileSpreadsheet,
  FileDown,
  Mail,
  ExternalLink
} from "lucide-react";
import { exportAuditToPDF, exportPackageAuditToPDF, exportPackageAuditToExcel } from "@/lib/auditExportUtils";
import { useCarrierContacts, CarrierContact } from "@/lib/carrierContactsApi";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCurrency } from "@/lib/utils";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useProfile } from "@/hooks/useProfile";

const findingSchema = z.object({
  memberName: z.string().min(1, "Member name is required"),
  issueType: z.string().min(1, "Issue type is required"),
  severity: z.enum(["critical", "warning", "info"]),
  description: z.string().min(1, "Description is required"),
  amount: z.coerce.number().optional(),
});

export default function AuditDetail() {
  const [, params] = useRoute("/audit/:id");
  const auditId = parseInt(params?.id || "0");
  const queryClient = useQueryClient();
  const { getToken } = useAuth();
  const { user } = useUser();
  const { profile } = useProfile();

  const { data: audit, isLoading: isLoadingAudit } = useGetAudit(auditId, { query: { enabled: !!auditId } });
  const { data: findings, isLoading: isLoadingFindings } = useListFindings(auditId, undefined, { query: { enabled: !!auditId } });
  
  const createFinding = useCreateFinding();
  const deleteFinding = useDeleteFinding();
  const updateAudit = useUpdateAudit();
  const deleteAudit = useDeleteAudit();

  const [isAddFindingOpen, setIsAddFindingOpen] = useState(false);

  // AI Analysis state
  const [censusFile, setCensusFile] = useState<File | null>(null);
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [analyzeResult, setAnalyzeResult] = useState<{ count: number } | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const filesInputRef = useRef<HTMLInputElement>(null);

  const classifyAndSetFiles = (files: FileList | File[]) => {
    Array.from(files).forEach(file => {
      const name = file.name.toLowerCase();
      if (name.endsWith(".pdf")) {
        setInvoiceFile(file);
      } else if (name.endsWith(".csv") || name.endsWith(".xlsx") || name.endsWith(".xls")) {
        setCensusFile(file);
      }
    });
  };

  // Export PDF state
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false);
  const [exportAuditMethod, setExportAuditMethod] = useState("");
  const [exportAuditedBy, setExportAuditedBy] = useState("");

  // Eligibility update request state
  const [isEligDialogOpen, setIsEligDialogOpen] = useState(false);
  const [eligSelectedIds, setEligSelectedIds] = useState<Set<number>>(new Set());
  const [eligSubject, setEligSubject] = useState("");
  const [eligBody, setEligBody] = useState("");

  const handleRunAnalysis = async () => {
    if (!censusFile || !invoiceFile || !audit) return;
    setIsAnalyzing(true);
    setAnalyzeError(null);
    setAnalyzeResult(null);

    try {
      const baseUrl = import.meta.env.VITE_API_URL ?? "";
      const token = await getToken();
      const form = new FormData();
      form.append("census", censusFile);
      form.append("invoice", invoiceFile);

      // For packages: ONE server-side request loops through all child lines.
      // This avoids browser-side token expiry and Clerk session blips that
      // happen when looping for 60-180s on the client.
      const isPackage = !!(audit.isPackage && audit.lineAudits?.length);
      const url = isPackage
        ? `${baseUrl}/api/audits/${auditId}/analyze-package`
        : `${baseUrl}/api/audits/${auditId}/analyze`;

      const resp = await fetch(url, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ error: "Analysis failed" }));
        throw new Error(err.error ?? "Analysis failed");
      }
      const result = await resp.json();

      // Refresh caches for parent + every child line.
      if (isPackage && Array.isArray(result.lines)) {
        for (const line of result.lines) {
          queryClient.invalidateQueries({ queryKey: getListFindingsQueryKey(line.id) });
          queryClient.invalidateQueries({ queryKey: getGetAuditQueryKey(line.id) });
        }
      } else {
        queryClient.invalidateQueries({ queryKey: getListFindingsQueryKey(auditId) });
      }
      queryClient.invalidateQueries({ queryKey: getGetAuditQueryKey(auditId) });
      setAnalyzeResult({ count: result.count ?? 0 });
    } catch (e: any) {
      setAnalyzeError(e.message ?? "Analysis failed");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const carrierForContacts = audit?.carrier ?? "";
  const { data: allContacts = [] } = useCarrierContacts();
  const matchedContacts = allContacts.filter(c =>
    carrierForContacts && c.carrierName.toLowerCase().includes(carrierForContacts.toLowerCase())
  );

  function formatPeriod(period: string) {
    try {
      const [y, m] = period.split("-");
      return new Date(parseInt(y), parseInt(m) - 1, 1).toLocaleDateString("en-US", { year: "numeric", month: "long" });
    } catch { return period; }
  }

  const openEligibilityDialog = () => {
    if (!audit) return;
    const period = formatPeriod(audit.period);
    const list = findings ?? [];
    const criticalCount = list.filter((f: any) => f.severity === "critical").length;
    const warningCount  = list.filter((f: any) => f.severity === "warning").length;
    const totalOver = list.reduce((s: number, f: any) => s + (f.amount ? parseFloat(String(f.amount)) : 0), 0);

    const subject = `Eligibility Update Request – ${audit.groupName} – ${period}`;

    const findingsText = list.length === 0
      ? "No discrepancies were identified during this review."
      : list.slice(0, 10).map((f: any, i: number) =>
          `  ${i + 1}. [${f.severity?.toUpperCase()}] ${f.memberName} — ${f.issueType}\n     ${f.description}${f.amount ? `\n     Est. impact: $${parseFloat(String(f.amount)).toFixed(2)}/mo` : ""}`
        ).join("\n") + (list.length > 10 ? `\n  … and ${list.length - 10} more (see attached report)` : "");

    const body = [
      `Hello,`,
      ``,
      `We are writing on behalf of ${audit.groupName} to request an eligibility update following a recent membership audit for the ${period} billing period.`,
      ``,
      `Our review of the ${audit.carrier ?? "carrier"} invoice against the group's census identified the following discrepancies that require attention:`,
      ``,
      `AUDIT SUMMARY`,
      `─────────────────────────────────────`,
      `Group:           ${audit.groupName}`,
      `Carrier:         ${audit.carrier ?? "—"}`,
      `Billing Period:  ${period}`,
      `Total Findings:  ${list.length} (${criticalCount} Critical, ${warningCount} Warning)`,
      totalOver > 0 ? `Est. Overbilling: $${totalOver.toFixed(2)}/mo` : "",
      ``,
      `FINDINGS DETAIL`,
      `─────────────────────────────────────`,
      findingsText,
      ``,
      `Please review and process the necessary corrections at your earliest convenience. A detailed PDF audit report is attached for your reference.`,
      ``,
      `If you have any questions or need additional information, please do not hesitate to reach out.`,
      ``,
      `Thank you,`,
      `${user ? [user.firstName, user.lastName].filter(Boolean).join(" ") : ""}`,
      `Paragon Partners`,
    ].filter(l => l !== undefined).join("\n");

    setEligSubject(subject);
    setEligBody(body);
    setEligSelectedIds(new Set(matchedContacts.map(c => c.id)));
    setIsEligDialogOpen(true);
  };

  const handleOpenInOutlook = () => {
    const selected = allContacts.filter(c => eligSelectedIds.has(c.id));
    if (selected.length === 0) {
      return;
    }
    const to = selected.map(c => c.email).join(";");
    // Graph API: replace mailto with toGraphBody(eligBody) — Red Hat Display 11pt HTML email
    const mailto = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(eligSubject)}&body=${encodeURIComponent(eligBody)}`;
    window.open(mailto, "_blank");
  };

  const openExportDialog = () => {
    if (!audit) return;
    const defaultMethod = audit.carrier ? `${audit.carrier} Invoice, ${audit.carrier} Roster` : "";
    const defaultAuditedBy = user ? [user.firstName, user.lastName].filter(Boolean).join(" ") : "";
    setExportAuditMethod(defaultMethod);
    setExportAuditedBy(defaultAuditedBy);
    setIsExportDialogOpen(true);
  };

  const handleExportPDF = () => {
    if (!audit) return;
    exportAuditToPDF({
      groupName:         audit.groupName,
      carrier:           audit.carrier ?? "",
      period:            audit.period,
      type:              audit.type,
      lineKey:           audit.lineOfCoverage ?? undefined,
      lineLabel:         LINE_LABEL_MAP[audit.lineOfCoverage ?? ""] ?? (audit.lineOfCoverage ?? "Audit"),
      status:            audit.status,
      findingsCount:     audit.findingsCount ?? 0,
      overbillingAmount: typeof audit.overbillingAmount === "string"
        ? parseFloat(audit.overbillingAmount) || 0
        : audit.overbillingAmount ?? 0,
      createdAt:         audit.createdAt ?? new Date().toISOString(),
      auditMethod:       exportAuditMethod,
      auditedBy:         exportAuditedBy,
      findings: (findings ?? []).map((f: any) => ({
        memberName:  f.memberName,
        issueType:   f.issueType,
        severity:    f.severity,
        description: f.description,
        amount:      f.amount != null ? parseFloat(String(f.amount)) : null,
      })),
    }, profile?.agency);
    setIsExportDialogOpen(false);
  };

  const form = useForm<z.infer<typeof findingSchema>>({
    resolver: zodResolver(findingSchema),
    defaultValues: {
      memberName: "",
      issueType: "",
      severity: "warning",
      description: "",
      amount: undefined,
    }
  });

  const onAddFinding = (data: z.infer<typeof findingSchema>) => {
    createFinding.mutate({ 
      data: {
        ...data,
        auditId,
        amount: data.amount || null
      } 
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListFindingsQueryKey(auditId) });
        queryClient.invalidateQueries({ queryKey: getGetAuditQueryKey(auditId) });
        setIsAddFindingOpen(false);
        form.reset();
        
        // Auto-update audit status to flagged if it's pending
        if (audit?.status === 'pending') {
          updateAudit.mutate({ id: auditId, data: { status: 'flagged' } }, {
            onSuccess: () => {
              queryClient.invalidateQueries({ queryKey: getGetAuditQueryKey(auditId) });
            }
          });
        }
      }
    });
  };

  const onDeleteFinding = (findingId: number) => {
    deleteFinding.mutate({ id: findingId }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListFindingsQueryKey(auditId) });
        queryClient.invalidateQueries({ queryKey: getGetAuditQueryKey(auditId) });
      }
    });
  };

  const onMarkComplete = () => {
    updateAudit.mutate({ id: auditId, data: { status: 'complete' } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetAuditQueryKey(auditId) });
      }
    });
  };

  const onReopen = () => {
    updateAudit.mutate({ id: auditId, data: { status: findings && findings.length > 0 ? 'flagged' : 'pending' } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetAuditQueryKey(auditId) });
      }
    });
  };

  const [isExportingPackage, setIsExportingPackage] = useState(false);
  const [showAnalyzer, setShowAnalyzer] = useState(false);

  // Shared loader: pulls findings for every line, returns the data shape
  // both the PDF and Excel exporters consume.
  const buildPackageReportData = async () => {
    const allFindings = await Promise.all(
      audit.lineAudits.map((line: any) =>
        listFindings(line.id).then((rows: any[]) => ({ line, rows: rows ?? [] }))
      )
    );
    const fullName = user
      ? `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || (user.primaryEmailAddress?.emailAddress ?? "Broker")
      : "Broker";
    const carriers = Array.from(new Set(audit.lineAudits.map((l: any) => l.carrier).filter(Boolean)));
    const auditMethod = `${carriers.join(", ") || audit.carrier || "Carrier"} Invoice + Census`;

    return {
      groupName:   audit.groupName,
      period:      audit.period,
      status:      audit.status,
      createdAt:   audit.createdAt,
      auditMethod,
      auditedBy:   fullName,
      lines: allFindings.map(({ line, rows }) => ({
        lineOfCoverage: line.lineOfCoverage ?? "other",
        lineLabel:      LINE_LABEL_MAP[line.lineOfCoverage ?? ""] ?? (line.lineOfCoverage ?? "Other"),
        carrier:        line.carrier ?? audit.carrier ?? "—",
        findings: rows.map((f: any) => ({
          memberName:  f.memberName,
          issueType:   f.issueType,
          severity:    f.severity,
          description: f.description,
          amount:      f.amount != null ? Number(f.amount) : null,
        })),
      })),
    };
  };

  const handleExportPackageExcel = async () => {
    if (!audit?.lineAudits?.length) return;
    setIsExportingPackage(true);
    try {
      const data = await buildPackageReportData();
      await exportPackageAuditToExcel(data);
    } catch (err) {
      console.error("Package Excel export failed:", err);
      alert("Could not generate the Excel report. Please try again.");
    } finally {
      setIsExportingPackage(false);
    }
  };

  const handleExportPackagePDF = async () => {
    if (!audit?.lineAudits?.length) return;
    setIsExportingPackage(true);
    try {
      const data = await buildPackageReportData();
      exportPackageAuditToPDF(data, profile?.agency);
    } catch (err) {
      console.error("Package PDF export failed:", err);
      alert("Could not generate the report. Please try again.");
    } finally {
      setIsExportingPackage(false);
    }
  };

  const onDeleteAudit = () => {
    if (confirm("Are you sure you want to delete this audit?")) {
      deleteAudit.mutate({ id: auditId }, {
        onSuccess: () => {
          window.location.href = "/audit";
        }
      });
    }
  };

  if (isLoadingAudit) {
    return <div className="space-y-8"><Skeleton className="h-10 w-48" /><Skeleton className="h-64 w-full" /></div>;
  }

  if (!audit) {
    return <div className="py-12 text-center text-sm text-slate-500">Audit not found</div>;
  }

  const LINE_ABBREV_MAP: Record<string, string> = {
    medical: "MED",
    dental: "DEN",
    vision: "VIS",
    basic_life: "GTL",
    vol_life: "VTL",
    std: "STD",
    ltd: "LTD",
    accident: "ACC",
    critical_illness: "CI",
    hospital: "HOSP",
    other: "OTHER",
  };

  const LINE_LABEL_MAP: Record<string, string> = {
    medical: "Medical",
    dental: "Dental",
    vision: "Vision",
    basic_life: "Basic Life / AD&D",
    vol_life: "Voluntary Life",
    std: "Short-Term Disability",
    ltd: "Long-Term Disability",
    accident: "Accident",
    critical_illness: "Critical Illness",
    hospital: "Hospital Indemnity",
    other: "Other",
  };

  const isPackage = audit.isPackage && (audit.lineAudits?.length ?? 0) > 0;

  if (isPackage) {
    const hasFindings = (audit.findingsCount ?? 0) > 0;
    return (
      <div className="space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/audit">
              <Button variant="ghost" size="icon"><ArrowLeft className="h-4 w-4" /></Button>
            </Link>
            <div>
              <h1 className="text-2xl font-semibold text-slate-800 tracking-tight">{audit.groupName} Audit</h1>
              <div className="mt-1.5 flex items-center flex-wrap gap-1.5">
                <span className="text-xs font-medium text-muted-foreground/60 uppercase tracking-wide">Bill Period</span>
                <span className="text-sm text-muted-foreground font-medium">
                  {audit.period
                    ? new Date(`${audit.period}-01`).toLocaleDateString("en-US", { month: "short", year: "numeric" })
                    : audit.period}
                </span>
                <span className="text-muted-foreground/40">•</span>
                {audit.lineAudits.map((l: any) => {
                  const key   = l.lineOfCoverage ?? "";
                  const code  = LINE_ABBREV_MAP[key] ?? key.toUpperCase();
                  const label = LINE_LABEL_MAP[key] ?? key;
                  return (
                    <Badge
                      key={l.id}
                      variant="outline"
                      title={`Jump to ${label}`}
                      onClick={() => {
                        document.getElementById(`line-section-${key}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                      className="text-[10px] font-semibold tracking-wider px-2 py-0 h-5 bg-muted/60 border-border text-muted-foreground cursor-pointer transition-transform duration-150 hover:scale-110 hover:bg-muted hover:shadow-sm"
                    >
                      {code}
                    </Badge>
                  );
                })}
                <span className="text-xs text-muted-foreground/50 ml-0.5">{audit.lineAudits.length} lines</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {hasFindings && (
              <Button
                variant="outline"
                onClick={() => setShowAnalyzer(v => !v)}
                className="text-[#0B8F7A] border-[#0B8F7A]/30 hover:text-[#0B8F7A] hover:bg-[#0B8F7A]/10 hover:border-[#0B8F7A]/50"
              >
                <Sparkles className="h-4 w-4 mr-2" />
                {showAnalyzer ? "Hide Analysis" : "Re-run Analysis"}
              </Button>
            )}
            <Button variant="outline" onClick={handleExportPackageExcel} disabled={isExportingPackage}>
              <FileSpreadsheet className="h-4 w-4 mr-2" />
              Export Excel
            </Button>
            <Button variant="outline" onClick={handleExportPackagePDF} disabled={isExportingPackage}>
              {isExportingPackage ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <FileDown className="h-4 w-4 mr-2" />}
              {isExportingPackage ? "Generating…" : "Export PDF"}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={onDeleteAudit} className="text-destructive">
                  <Trash2 className="h-4 w-4 mr-2" /> Delete Audit
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Stats */}
        <Card className="border-slate-200/60 shadow-sm">
          <CardContent className="p-0">
            <div className="grid grid-cols-2 divide-x divide-slate-100">
              <div className="px-6 py-5">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">Total Overbilling</div>
                <div className="text-2xl font-semibold tracking-tight text-red-600">{formatCurrency(audit.overbillingAmount)}</div>
              </div>
              <div className="px-6 py-5">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">Total Findings</div>
                <div className="flex items-baseline gap-2">
                  <div className="text-2xl font-semibold text-slate-900 tracking-tight">{audit.findingsCount}</div>
                  <Badge variant="secondary" className="bg-slate-50 text-slate-700 border-slate-100 hover:bg-slate-50 font-normal text-[10px]">
                    {audit.lineAudits.length} line{audit.lineAudits.length === 1 ? "" : "s"}
                  </Badge>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
        {hasFindings && <SeveritySummaryBar lineAudits={audit.lineAudits} />}

        {/* AI Analysis upload — auto-collapsed once findings exist */}
        {(showAnalyzer || !hasFindings) && (
        <Card className="border-slate-200/60 shadow-sm">
          <CardHeader className="bg-white pb-4 border-b border-slate-100">
            <CardTitle className="text-lg font-semibold text-slate-800 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[#0B8F7A]" />
              AI Audit Analysis
            </CardTitle>
            <CardDescription>
              Upload your census and carrier invoice once. The AI will audit all {audit.lineAudits.length} lines of coverage and flag discrepancies automatically.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <label
              className={`relative flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-lg p-6 cursor-pointer transition-colors text-sm text-muted-foreground
                ${isDragOver ? "border-[#0B8F7A] bg-[#0B8F7A]/5" : "hover:border-[#0B8F7A]/40"}`}
              onDragOver={e => { e.preventDefault(); setIsDragOver(true); }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={e => { e.preventDefault(); setIsDragOver(false); classifyAndSetFiles(e.dataTransfer.files); }}
            >
              <Upload className="h-6 w-6 text-muted-foreground/60" />
              <span className="font-medium text-foreground">Drop files here or click to browse</span>
              <span className="text-xs">Census: CSV or Excel &nbsp;•&nbsp; Invoice: PDF</span>
              <input ref={filesInputRef} type="file" multiple accept=".csv,.xlsx,.xls,.pdf" className="hidden"
                onChange={e => { if (e.target.files) classifyAndSetFiles(e.target.files); }} />
            </label>

            {(censusFile || invoiceFile) && (
              <div className="flex flex-wrap gap-2">
                {censusFile && (
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-full border bg-muted/40 text-sm">
                    <FileSpreadsheet className="h-3.5 w-3.5 text-[#0B8F7A] flex-shrink-0" />
                    <span className="max-w-[180px] truncate">{censusFile.name}</span>
                    <span className="text-[10px] text-muted-foreground uppercase tracking-wide">census</span>
                    <button onClick={() => setCensusFile(null)} className="text-muted-foreground hover:text-destructive ml-1"><X className="h-3.5 w-3.5" /></button>
                  </div>
                )}
                {invoiceFile && (
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-full border bg-muted/40 text-sm">
                    <FileText className="h-3.5 w-3.5 text-[#0B8F7A] flex-shrink-0" />
                    <span className="max-w-[180px] truncate">{invoiceFile.name}</span>
                    <span className="text-[10px] text-muted-foreground uppercase tracking-wide">invoice</span>
                    <button onClick={() => setInvoiceFile(null)} className="text-muted-foreground hover:text-destructive ml-1"><X className="h-3.5 w-3.5" /></button>
                  </div>
                )}
              </div>
            )}

            {analyzeError && <p className="text-sm text-destructive">{analyzeError}</p>}
            {analyzeResult && (
              <p className="text-sm text-[#0B8F7A] font-medium">
                {analyzeResult.count === 0
                  ? "No discrepancies found across all lines."
                  : `Analysis complete — ${analyzeResult.count} finding${analyzeResult.count > 1 ? "s" : ""} flagged across all lines.`}
              </p>
            )}

            <Button onClick={handleRunAnalysis} disabled={!censusFile || !invoiceFile || isAnalyzing}
              className="bg-[#0B8F7A] hover:bg-[#0B8F7A]/90 text-white">
              {isAnalyzing
                ? <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                : <Sparkles className="h-4 w-4 mr-2" />}
              {isAnalyzing ? "Analyzing all lines — this may take several minutes…" : "Run AI Analysis"}
            </Button>
          </CardContent>
        </Card>
        )}

        <PackageFindingsPreview
          lineAudits={audit.lineAudits}
          lineLabelMap={LINE_LABEL_MAP}
        />
      </div>
    );
  }

  const statusToneClass =
    audit.status === "complete" ? "bg-emerald-50 text-emerald-700 border-emerald-100 hover:bg-emerald-50" :
    audit.status === "pending"  ? "bg-amber-50 text-amber-700 border-amber-100 hover:bg-amber-50" :
    audit.status === "flagged"  ? "bg-red-50 text-red-700 border-red-100 hover:bg-red-50" :
    "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-100";

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href={audit.parentAuditId ? `/audit/${audit.parentAuditId}` : "/audit"}>
            <Button variant="ghost" size="icon"><ArrowLeft className="h-4 w-4" /></Button>
          </Link>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-semibold text-slate-800 tracking-tight">
                {audit.groupName} Audit
                {audit.lineOfCoverage && (
                  <span className="text-slate-500 font-normal">
                    {" — "}{LINE_LABEL_MAP[audit.lineOfCoverage] ?? audit.lineOfCoverage}
                  </span>
                )}
              </h1>
              <Badge variant="secondary" className={`${statusToneClass} font-normal`}>
                {audit.status}
              </Badge>
            </div>
            <p className="text-sm text-slate-500 flex items-center gap-2 mt-1">
              {audit.period} • {audit.carrier} • {audit.type === 'membership' ? 'Roster & Billing' : 'Sales & Quote'}
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={openEligibilityDialog}>
            <Mail className="h-4 w-4 mr-2" /> Request Eligibility Update
          </Button>
          <Button variant="outline" onClick={openExportDialog}>
            <FileDown className="h-4 w-4 mr-2" /> Export PDF
          </Button>
          {audit.status !== 'complete' ? (
            <Button onClick={onMarkComplete} className="bg-emerald-600 hover:bg-emerald-700 text-white">
              <CheckCircle className="h-4 w-4 mr-2" /> Mark Complete
            </Button>
          ) : (
            <Button onClick={onReopen} variant="outline">
              Reopen Audit
            </Button>
          )}
          
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onDeleteAudit} className="text-destructive">
                <Trash2 className="h-4 w-4 mr-2" /> Delete Audit
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <Card className="border-slate-200/60 shadow-sm">
        <CardContent className="p-0">
          <div className="grid grid-cols-2 divide-x divide-slate-100">
            <div className="px-6 py-5">
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">Total Overbilling Identified</div>
              <div className="text-2xl font-semibold tracking-tight text-red-600">{formatCurrency(audit.overbillingAmount)}</div>
            </div>
            <div className="px-6 py-5">
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">Findings</div>
              <div className="text-2xl font-semibold text-slate-900 tracking-tight">{audit.findingsCount}</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* AI Analysis Card */}
      <Card className="border-slate-200/60 shadow-sm">
        <CardHeader className="bg-white pb-4 border-b border-slate-100">
          <CardTitle className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#0B8F7A]" />
            AI Audit Analysis
          </CardTitle>
          <CardDescription>
            Upload your files below — drop or select your census (CSV / Excel) and carrier invoice (PDF) together or one at a time. The AI will cross-reference both and flag discrepancies automatically.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">

          {/* Single combined drop zone */}
          <label
            className={`relative flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-lg p-6 cursor-pointer transition-colors text-sm text-muted-foreground
              ${isDragOver ? "border-[#0B8F7A] bg-[#0B8F7A]/5" : "hover:border-[#0B8F7A]/40"}`}
            onDragOver={e => { e.preventDefault(); setIsDragOver(true); }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={e => { e.preventDefault(); setIsDragOver(false); classifyAndSetFiles(e.dataTransfer.files); }}
          >
            <Upload className="h-6 w-6 text-muted-foreground/60" />
            <span className="font-medium text-foreground">Drop files here or click to browse</span>
            <span className="text-xs">Census: CSV or Excel &nbsp;•&nbsp; Invoice: PDF</span>
            <input
              ref={filesInputRef}
              type="file"
              multiple
              accept=".csv,.xlsx,.xls,.pdf"
              className="hidden"
              onChange={e => { if (e.target.files) classifyAndSetFiles(e.target.files); }}
            />
          </label>

          {/* Staged file chips */}
          {(censusFile || invoiceFile) && (
            <div className="flex flex-wrap gap-2">
              {censusFile && (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full border bg-muted/40 text-sm">
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[#0B8F7A] flex-shrink-0" />
                  <span className="max-w-[180px] truncate">{censusFile.name}</span>
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wide">census</span>
                  <button onClick={() => setCensusFile(null)} className="text-muted-foreground hover:text-destructive ml-1">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              {invoiceFile && (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full border bg-muted/40 text-sm">
                  <FileText className="h-3.5 w-3.5 text-[#0B8F7A] flex-shrink-0" />
                  <span className="max-w-[180px] truncate">{invoiceFile.name}</span>
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wide">invoice</span>
                  <button onClick={() => setInvoiceFile(null)} className="text-muted-foreground hover:text-destructive ml-1">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {analyzeError && (
            <p className="text-sm text-destructive">{analyzeError}</p>
          )}
          {analyzeResult && (
            <p className="text-sm text-[#0B8F7A] font-medium">
              {analyzeResult.count === 0
                ? "No discrepancies found — roster and invoice appear to match."
                : `Analysis complete — ${analyzeResult.count} finding${analyzeResult.count > 1 ? "s" : ""} added below.`}
            </p>
          )}

          <Button
            onClick={handleRunAnalysis}
            disabled={!censusFile || !invoiceFile || isAnalyzing}
            className="bg-[#0B8F7A] hover:bg-[#0B8F7A]/90 text-white"
          >
            {isAnalyzing
              ? <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              : <Sparkles className="h-4 w-4 mr-2" />}
            {isAnalyzing ? "Analyzing — this may take a moment…" : "Run AI Analysis"}
          </Button>
        </CardContent>
      </Card>

      <Card className="border-slate-200/60 shadow-sm">
        <CardHeader className="bg-white pb-4 border-b border-slate-100 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-lg font-semibold text-slate-800">Audit Findings</CardTitle>
            <CardDescription>Discrepancies identified during this review.</CardDescription>
          </div>
          <Dialog open={isAddFindingOpen} onOpenChange={setIsAddFindingOpen}>
            <DialogTrigger asChild>
              <Button size="sm"><Plus className="h-4 w-4 mr-2" /> Add Finding</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Record Finding</DialogTitle>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onAddFinding)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="memberName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Member Name</FormLabel>
                        <FormControl>
                          <Input placeholder="John Doe" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="issueType"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Issue Type</FormLabel>
                          <FormControl>
                            <Input placeholder="Termed member billed" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="severity"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Severity</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select severity" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="critical">Critical</SelectItem>
                              <SelectItem value="warning">Warning</SelectItem>
                              <SelectItem value="info">Info</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <FormField
                    control={form.control}
                    name="amount"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Amount Impact (Optional)</FormLabel>
                        <FormControl>
                          <Input type="number" placeholder="500.00" {...field} value={field.value || ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Description</FormLabel>
                        <FormControl>
                          <Textarea placeholder="Details about the finding..." {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <DialogFooter>
                    <Button type="submit" disabled={createFinding.isPending}>
                      {createFinding.isPending ? "Saving..." : "Save Finding"}
                    </Button>
                  </DialogFooter>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-slate-500 uppercase bg-slate-50/50 border-b border-slate-100">
                <tr>
                  <th className="px-6 py-4 font-medium w-12"></th>
                  <th className="px-6 py-4 font-medium">Member</th>
                  <th className="px-6 py-4 font-medium">Issue Type</th>
                  <th className="px-6 py-4 font-medium">Description</th>
                  <th className="px-6 py-4 font-medium text-right">Impact</th>
                  <th className="px-6 py-4 font-medium w-12"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoadingFindings ? (
                  [1,2,3].map(i => (
                    <tr key={i} className="bg-white">
                      <td className="px-6 py-4"><Skeleton className="h-4 w-4 rounded-full" /></td>
                      <td className="px-6 py-4"><Skeleton className="h-4 w-24" /></td>
                      <td className="px-6 py-4"><Skeleton className="h-4 w-32" /></td>
                      <td className="px-6 py-4"><Skeleton className="h-4 w-48" /></td>
                      <td className="px-6 py-4"><Skeleton className="h-4 w-16 ml-auto" /></td>
                      <td className="px-6 py-4"></td>
                    </tr>
                  ))
                ) : findings?.length ? (
                  findings.map(finding => (
                    <tr key={finding.id} className="bg-white hover:bg-slate-50/70 transition-colors">
                      <td className="px-6 py-4">
                        {finding.severity === 'critical' ? <AlertCircle className="h-5 w-5 text-red-500" /> :
                         finding.severity === 'warning' ? <AlertTriangle className="h-5 w-5 text-amber-500" /> :
                         <Info className="h-5 w-5 text-blue-500" />}
                      </td>
                      <td className="px-6 py-4 font-medium text-slate-900">{finding.memberName}</td>
                      <td className="px-6 py-4 text-slate-700">{finding.issueType}</td>
                      <td className="px-6 py-4 text-slate-500 text-sm max-w-md truncate" title={finding.description}>
                        {finding.description}
                      </td>
                      <td className="px-6 py-4 text-right font-medium text-slate-900">
                        {finding.amount ? formatCurrency(finding.amount) : '-'}
                      </td>
                      <td className="px-6 py-4">
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-red-600" onClick={() => onDeleteFinding(finding.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr className="bg-white">
                    <td colSpan={6} className="py-12 text-center text-sm text-slate-500">
                      No findings recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* ── Request Eligibility Update Dialog ────────────────────────────── */}
      <Dialog open={isEligDialogOpen} onOpenChange={setIsEligDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="h-5 w-5 text-primary" />
              Request Eligibility Update
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-1">
            {/* Recipients */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Recipients</label>
              {allContacts.length === 0 ? (
                <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground text-center">
                  No carrier contacts configured yet.{" "}
                  <a href="/carriers" className="text-primary underline underline-offset-2">Add eligibility contacts</a>
                  {" "}in Carrier Settings to auto-populate recipients.
                </div>
              ) : (
                <div className="rounded-lg border divide-y max-h-40 overflow-y-auto">
                  {allContacts.map(c => (
                    <label key={c.id} className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-muted/40">
                      <input
                        type="checkbox"
                        className="rounded"
                        checked={eligSelectedIds.has(c.id)}
                        onChange={e => {
                          setEligSelectedIds(prev => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(c.id); else next.delete(c.id);
                            return next;
                          });
                        }}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-medium">{c.email}</div>
                        <div className="text-xs text-muted-foreground">{c.carrierName}{c.contactName ? ` · ${c.contactName}` : ""} · {c.department}</div>
                      </div>
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* Subject */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Subject</label>
              <Input value={eligSubject} onChange={e => setEligSubject(e.target.value)} />
            </div>

            {/* Body */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Message Body</label>
              <textarea
                className="w-full min-h-[260px] rounded-md border border-input bg-transparent px-3 py-2 text-sm font-mono resize-y focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={eligBody}
                onChange={e => setEligBody(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                This message will open directly in Outlook with the recipients, subject, and body pre-filled. Attach your exported audit PDF before sending.
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2 flex-wrap">
            <Button variant="outline" onClick={() => setIsEligDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleOpenInOutlook}
              disabled={eligSelectedIds.size === 0}
              className="gap-2"
            >
              <ExternalLink className="h-4 w-4" />
              Open in Outlook
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Export PDF Dialog ─────────────────────────────────────────────── */}
      <Dialog open={isExportDialogOpen} onOpenChange={setIsExportDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileDown className="h-5 w-5 text-primary" />
              Export Audit Report
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="rounded-lg border bg-muted/40 px-4 py-3 space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Group</span>
                <span className="font-medium">{audit?.groupName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Billing Period</span>
                <span className="font-medium">{audit?.period}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Findings</span>
                <span className="font-medium">{findings?.length ?? 0} total</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">Audit Method</label>
              <Input
                placeholder="e.g. UHC Invoice, UHC Roster"
                value={exportAuditMethod}
                onChange={e => setExportAuditMethod(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Describe the documents used in this audit (appears on the report).
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">Audited By</label>
              <Input
                placeholder="Analyst name"
                value={exportAuditedBy}
                onChange={e => setExportAuditedBy(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsExportDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleExportPDF} className="gap-2">
              <FileDown className="h-4 w-4" />
              Download PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ── Severity triage bar shown right under the stat cards ──────────────────────
function SeveritySummaryBar({ lineAudits }: { lineAudits: any[] }) {
  const queries = useQueries({
    queries: lineAudits.map((line: any) => ({
      ...getListFindingsQueryOptions(line.id),
      enabled: !!line.id,
    })),
  });

  const isLoading = queries.some(q => q.isLoading);
  let critical = 0, warning = 0, info = 0;
  for (const q of queries) {
    const rows = (q.data ?? []) as any[];
    for (const f of rows) {
      if (f.severity === "critical") critical++;
      else if (f.severity === "warning") warning++;
      else info++;
    }
  }
  const total = critical + warning + info;
  if (!isLoading && total === 0) return null;

  const rows = [
    { label: "Critical", count: critical, bar: "bg-red-500",   track: "bg-red-50",   text: "text-red-700"   },
    { label: "Warning",  count: warning,  bar: "bg-amber-400", track: "bg-amber-50", text: "text-amber-700" },
    { label: "Info",     count: info,     bar: "bg-blue-400",  track: "bg-blue-50",  text: "text-blue-700"  },
  ];

  return (
    <Card className="border-slate-200/60 shadow-sm">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold uppercase tracking-widest text-slate-500">Severity Triage</span>
          <span className="flex items-center gap-1.5 text-xs text-slate-500">
            {total} finding{total === 1 ? "" : "s"}
            {isLoading && <Loader2 className="h-3 w-3 animate-spin" />}
          </span>
        </div>
        <div className="flex flex-col gap-2">
          {rows.map(({ label, count, bar, track, text }) => (
            <div key={label} className="flex items-center gap-3">
              <span className={`w-14 text-xs font-semibold ${text}`}>{label}</span>
              <div className={`flex-1 rounded-full h-1.5 ${track}`}>
                <div
                  className={`${bar} h-1.5 rounded-full transition-all duration-500`}
                  style={{ width: total === 0 ? "0%" : `${(count / total) * 100}%` }}
                />
              </div>
              <span className={`w-4 text-right text-sm font-bold ${text}`}>{count}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ── Per-line findings preview shown on the package detail page ────────────────
function PackageFindingsPreview({
  lineAudits,
  lineLabelMap,
}: {
  lineAudits: any[];
  lineLabelMap: Record<string, string>;
}) {
  const queries = useQueries({
    queries: lineAudits.map((line: any) => ({
      ...getListFindingsQueryOptions(line.id),
      enabled: !!line.id,
    })),
  });

  const sevColor: Record<string, string> = {
    critical: "bg-red-50 text-red-700 border-red-100",
    warning:  "bg-amber-50 text-amber-700 border-amber-100",
    info:     "bg-blue-50 text-blue-700 border-blue-100",
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold tracking-tight">Findings by Line of Coverage</h2>
        <span className="text-xs text-muted-foreground">Quick preview · full report in PDF export</span>
      </div>

      {lineAudits.map((line: any, idx: number) => {
        const q = queries[idx];
        const findings = (q?.data ?? []) as any[];
        const label = lineLabelMap[line.lineOfCoverage ?? ""] ?? (line.lineOfCoverage ?? "Other");
        const sorted = [...findings].sort((a, b) => {
          const order: Record<string, number> = { critical: 0, warning: 1, info: 2 };
          return (order[a.severity] ?? 3) - (order[b.severity] ?? 3);
        });
        const dollar = findings.reduce((s, f) => s + (typeof f.amount === "number" ? f.amount : 0), 0);

        return (
          <Card key={line.id} id={`line-section-${line.lineOfCoverage ?? "other"}`} className="border-slate-200/60 shadow-sm">
            <CardHeader className="bg-white pb-4 border-b border-slate-100">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Link href={`/audit/${line.id}`}>
                    <CardTitle className="text-lg font-semibold text-slate-800 hover:text-[#0B8F7A] cursor-pointer">{label}</CardTitle>
                  </Link>
                  <Badge variant="secondary" className="bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-100 font-normal text-xs">{line.carrier ?? "—"}</Badge>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  {line.status === 'pending' && findings.length === 0 ? (
                    <span className="text-slate-400">Not analyzed</span>
                  ) : (
                    <span className="text-slate-500">{findings.length} finding{findings.length === 1 ? "" : "s"}</span>
                  )}
                  {dollar > 0 && (
                    <span className="font-semibold text-red-600">{formatCurrency(dollar)}</span>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              {q?.isLoading ? (
                <Skeleton className="h-16 w-full" />
              ) : sorted.length === 0 ? (
                line.status === 'pending' ? (
                  <p className="py-4 text-sm text-slate-400 text-center">
                    Not yet analyzed — upload files above and run the AI audit to see results for this line.
                  </p>
                ) : (
                  <div className="flex items-center gap-2 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
                    <CheckCircle className="h-4 w-4" /> No discrepancies identified for this line.
                  </div>
                )
              ) : (
                <div className="rounded-md border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40">
                        <TableHead className="w-[180px]">Member</TableHead>
                        <TableHead className="w-[160px]">Issue Type</TableHead>
                        <TableHead className="w-[90px]">Severity</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead className="w-[100px] text-right">Impact</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sorted.slice(0, 5).map((f: any) => (
                        <TableRow key={f.id}>
                          <TableCell className="font-medium">{f.memberName}</TableCell>
                          <TableCell className="text-muted-foreground text-sm">{f.issueType}</TableCell>
                          <TableCell>
                            <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase border ${sevColor[f.severity] ?? sevColor.info}`}>
                              {f.severity}
                            </span>
                          </TableCell>
                          <TableCell className="text-sm">{f.description}</TableCell>
                          <TableCell className="text-right font-semibold text-destructive">
                            {typeof f.amount === "number" && f.amount !== 0 ? formatCurrency(f.amount) : "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  {sorted.length > 5 && (
                    <div className="px-3 py-2 text-xs text-muted-foreground bg-muted/30 border-t flex items-center justify-between">
                      <span>Showing 5 of {sorted.length} findings on this line.</span>
                      <Link href={`/audit/${line.id}`}>
                        <span className="text-[#0B8F7A] hover:underline cursor-pointer font-medium">View all →</span>
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}