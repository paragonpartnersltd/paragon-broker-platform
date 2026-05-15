import { useState, useEffect, useCallback, useRef, Fragment } from "react";
import { useUser } from "@clerk/react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ArrowLeft, Upload, Loader2, CheckCircle2, FileText, Trash2, Download, TableProperties, PlusCircle, MinusCircle, Plus, X, Send, Percent, Wallet, ChevronsRight, ArrowLeftRight, Pencil, Sparkles, RefreshCw, ChevronDown, ChevronUp, AlertTriangle, ArrowRight, BarChart3, Layers, Zap, FileSpreadsheet, DollarSign, ThumbsUp, Calendar, Shield, Stethoscope, Users, TrendingDown, Search
} from "lucide-react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  quotesApi, QuoteAnalysis, QuotePlan, QuoteTier, AiRecommendation, AiCoverageRec,
  COVERAGE_TYPES, COVERAGE_PLAN_FIELDS, TIER_LABELS, TIER_LABELS_SHORT, COMPOSITE_COVERAGE_TYPES,
  computeMonthlyPremium, formatCurrency, formatPct, normalizePlanType, normalizeFieldValue
} from "@/lib/quotesApi";
import { exportToExcel, exportToPDF } from "@/lib/exportUtils";
import BenchmarkPanel from "@/components/BenchmarkPanel";
import { parseAggregatorExcel, parseAncillaryAnalysisExcel, ImportedCarrier, ImportedPlan } from "@/lib/excelImport";
import PlanPickerModal from "@/components/PlanPickerModal";
import { useCarrierLogos } from "@/lib/carrierLogosApi";
import { useCarrierContacts } from "@/lib/carrierContactsApi";
import { useCarrierDocuments } from "@/lib/carrierDocumentsApi";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useProfile } from "@/hooks/useProfile";

type Role = "current" | "alternative1" | "alternative2" | "alternative3" | "alternative4" | "alternative5";

function formatDate(raw: string | null | undefined): string {
  if (!raw) return "";
  const d = new Date(raw + (raw.length === 10 ? "T00:00:00" : ""));
  if (isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

const DIFF_LOWER_BETTER = new Set(["Deductible", "OOP Max", "PCP", "Specialist", "Rx G / B / NF", "Deductible / Ind", "Exam Copay"]);
const DIFF_HIGHER_BETTER = new Set(["Coinsurance", "Annual Maximum", "Frame Allowance"]);

// ── Ghost slot carrier carousel ─────────────────────────────────────────────
const GHOST_CARRIERS = [
  { monogram: "BC", name: "BCBS",      bg: "#003087" },
  { monogram: "UH", name: "UHC",       bg: "#002677" },
  { monogram: "AE", name: "Aetna",     bg: "#7B1113" },
  { monogram: "CI", name: "Cigna",     bg: "#006983" },
  { monogram: "PR", name: "Principal", bg: "#003865" },
  { monogram: "GU", name: "Guardian",  bg: "#5A2D82" },
];

function GhostSlotCarousel({ label, onClick }: { label: string; onClick: () => void }) {
  const [prefersReduced] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  const [idx, setIdx] = useState(0);
  const [fading, setFading] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (prefersReduced || pinned || hovered) return;
    const id = setInterval(() => {
      setFading(true);
      setTimeout(() => { setIdx(i => (i + 1) % GHOST_CARRIERS.length); setFading(false); }, 400);
    }, 2500);
    return () => clearInterval(id);
  }, [prefersReduced, pinned, hovered]);

  if (prefersReduced) {
    return (
      <button
        onClick={onClick}
        className="border border-dashed border-slate-200 rounded-xl flex flex-col items-center justify-center gap-2 min-h-[160px] text-slate-400 hover:border-slate-400 hover:text-slate-600 transition-all duration-150"
      >
        <Plus className="h-4 w-4" />
        <span className="text-[13px]">+ Add {label} quote</span>
      </button>
    );
  }

  const c = GHOST_CARRIERS[idx];
  return (
    <button
      onClick={() => { setPinned(true); onClick(); }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="border border-dashed border-slate-200 rounded-xl flex flex-col items-center justify-center gap-2 min-h-[160px] text-slate-400 hover:border-slate-400 hover:text-slate-600 transition-all duration-150"
    >
      <div className="flex flex-col items-center gap-1.5 transition-opacity duration-[400ms]" style={{ opacity: fading ? 0 : 1 }}>
        <div className="w-9 h-9 rounded-full flex items-center justify-center text-white text-[11px] font-medium" style={{ backgroundColor: c.bg }}>
          {c.monogram}
        </div>
        <span className="text-[12px] text-slate-500">{c.name}</span>
      </div>
      <span className="text-[11px] uppercase tracking-wider text-slate-400">Add {label} quote</span>
    </button>
  );
}

function computeMetricDiff(label: string, altVal: string, curVal: string): "better" | "worse" | "neutral" {
  if (!altVal || !curVal || altVal === "—" || curVal === "—" || altVal === curVal) return "neutral";
  const extractFirst = (v: string) => { const m = v.replace(/[$,%]/g, "").match(/[\d]+(?:\.\d+)?/); return m ? parseFloat(m[0]) : null; };
  const a = extractFirst(altVal);
  const c = extractFirst(curVal);
  if (a === null || c === null || a === c) return "neutral";
  if (DIFF_LOWER_BETTER.has(label)) return a < c ? "better" : "worse";
  if (DIFF_HIGHER_BETTER.has(label)) return a > c ? "better" : "worse";
  return "neutral";
}

function inferCarrierFromPlan(plan: any, getCanonicalCarrierName: (value: string) => string): string {
  const carrier = String(plan?.carrier ?? "").trim();
  if (carrier) return getCanonicalCarrierName(carrier);
  const planName = String(plan?.planName ?? "").trim();
  if (/uhc|unitedhealth|united healthcare/i.test(planName)) return getCanonicalCarrierName("UnitedHealthcare");
  return "Unknown";
}

const ALL_ROLES: { value: Role; label: string; accent: string; bg: string; badgeColor: string }[] = [
  { value: "current",      label: "Current / Renewal", accent: "text-blue-600",    bg: "bg-blue-50",    badgeColor: "bg-blue-100 text-blue-700 border-blue-300"    },
  { value: "alternative1", label: "Alternative 1",      accent: "text-emerald-600", bg: "bg-emerald-50", badgeColor: "bg-emerald-100 text-emerald-700 border-emerald-300" },
  { value: "alternative2", label: "Alternative 2",      accent: "text-violet-600",  bg: "bg-violet-50",  badgeColor: "bg-violet-100 text-violet-700 border-violet-300"  },
  { value: "alternative3", label: "Alternative 3",      accent: "text-amber-600",   bg: "bg-amber-50",   badgeColor: "bg-amber-100 text-amber-700 border-amber-300"    },
  { value: "alternative4", label: "Alternative 4",      accent: "text-rose-600",    bg: "bg-rose-50",    badgeColor: "bg-rose-100 text-rose-700 border-rose-300"      },
  { value: "alternative5", label: "Alternative 5",      accent: "text-sky-600",     bg: "bg-sky-50",     badgeColor: "bg-sky-100 text-sky-700 border-sky-300"         },
];

interface PlanDraft {
  carrier: string;
  planType: string;
  rateGuarantee: string;
  planData: Record<string, string>;
  tiers: Record<string, { count: string; currentRate: string; renewalRate: string; proposedRate: string; weeklyBenefitVolume?: string; lifeVolume?: string; monthlyPayroll?: string }>;
  isCurrentPlan?: boolean;
  isSelected?: boolean;
  sourceDocumentName?: string;
}

function emptyDraft(): PlanDraft {
  return {
    carrier: "",
    planType: "",
    rateGuarantee: "",
    planData: {},
    tiers: {
      single: { count: "", currentRate: "", renewalRate: "", proposedRate: "", weeklyBenefitVolume: "", lifeVolume: "", monthlyPayroll: "" },
      eeChild: { count: "", currentRate: "", renewalRate: "", proposedRate: "" },
      eeSpouse: { count: "", currentRate: "", renewalRate: "", proposedRate: "" },
      family: { count: "", currentRate: "", renewalRate: "", proposedRate: "" },
    },
  };
}

function planToDraft(plan: QuotePlan): PlanDraft {
  return {
    carrier: plan.carrier ?? "",
    planType: plan.planType ?? "",
    rateGuarantee: plan.rateGuarantee ?? "",
    planData: Object.fromEntries(Object.entries(plan.planData ?? {}).map(([k, v]) => [k, String(v ?? "")])),
    tiers: Object.fromEntries(
      Object.entries(TIER_LABELS).map(([key]) => {
        const t = (plan.tiers as any)?.[key] ?? {};
        // Promote currentRate → proposedRate for alternative plans saved before this fix
        const isAlt = plan.role !== "current";
        const proposedRate = t.proposedRate ?? (isAlt && !t.proposedRate && t.currentRate ? t.currentRate : null);
        return [key, {
          count: String(t.count ?? ""),
          currentRate: String(t.currentRate ?? ""),
          renewalRate: String(t.renewalRate ?? ""),
          proposedRate: String(proposedRate ?? ""),
          ...(t.weeklyBenefitVolume != null ? { weeklyBenefitVolume: String(t.weeklyBenefitVolume) } : {}),
          ...(t.lifeVolume != null ? { lifeVolume: String(t.lifeVolume) } : {}),
          ...(t.monthlyPayroll != null ? { monthlyPayroll: String(t.monthlyPayroll) } : {}),
        }];
      })
    ),
    isSelected: (plan as any).isSelected ?? false,
  };
}

function draftToApiPayload(draft: PlanDraft, coverageType: string, role: Role) {
  const tiers: Record<string, QuoteTier> = {};
  for (const [key, t] of Object.entries(draft.tiers)) {
    tiers[key] = {
      count: parseFloat(t.count) || 0,
      currentRate: t.currentRate ? parseFloat(t.currentRate) : null,
      renewalRate: t.renewalRate ? parseFloat(t.renewalRate) : null,
      proposedRate: t.proposedRate ? parseFloat(t.proposedRate) : null,
      ...(t.weeklyBenefitVolume !== undefined ? { weeklyBenefitVolume: parseFloat(t.weeklyBenefitVolume) || null } : {}),
      ...(t.lifeVolume !== undefined ? { lifeVolume: parseFloat(t.lifeVolume) || null } : {}),
      ...(t.monthlyPayroll !== undefined ? { monthlyPayroll: parseFloat(t.monthlyPayroll) || null } : {}),
    };
  }
  const planData: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(draft.planData)) {
    planData[k] = v;
  }
  return { carrier: draft.carrier, planType: normalizePlanType(draft.planType) || draft.planType, rateGuarantee: draft.rateGuarantee, planData, tiers, coverageType, role, isSelected: draft.isSelected ?? false };
}

function calcPremiums(draft: PlanDraft, coverageType?: string, fallbackDraft?: PlanDraft) {
  const fbTiers = fallbackDraft?.tiers ?? {};
  const monthly = (rateKey: "currentRate" | "renewalRate" | "proposedRate") =>
    Object.entries(draft.tiers).reduce((s, [tierKey, t]) => {
      const rate = parseFloat(t[rateKey]) || 0;
      if (!rate) return s;
      const wbv      = parseFloat((t as any).weeklyBenefitVolume ?? "") || 0;
      const lifeVol  = parseFloat((t as any).lifeVolume ?? "") || 0;
      const ltdPay   = parseFloat((t as any).monthlyPayroll ?? "") || 0;
      if (wbv > 0)     return s + (wbv / 10) * rate;
      if (lifeVol > 0) return s + (lifeVol / 1000) * rate;
      if (ltdPay > 0)  return s + (ltdPay / 100) * rate;
      // For alternative plans (fallbackDraft provided), always use in-force enrollment counts.
      // Alternative plan documents may include their own parsed counts which don't match the group.
      const fbCount = parseFloat(fbTiers[tierKey]?.count ?? "") || 0;
      if (fallbackDraft && fbCount > 0) return s + fbCount * rate;
      const count = parseFloat(t.count) || 0;
      return s + count * rate;
    }, 0);
  return { current: monthly("currentRate"), renewal: monthly("renewalRate"), proposed: monthly("proposedRate") };
}

function parseEnrollmentCount(value: unknown) {
  if (value == null) return 0;
  const raw = String(value).trim();
  if (!raw) return 0;
  const direct = Number(raw.replace(/[^0-9.]/g, ""));
  if (Number.isFinite(direct) && direct > 0) return direct;
  const lower = raw.toLowerCase();
  if (/employee\s*only|ee\s*only|eo\b/.test(lower)) return 1;
  const match = lower.match(/(\d+)\s*(?:employee|ee)\s*only/);
  if (match?.[1]) return Number(match[1]) || 0;
  const match2 = lower.match(/(\d+)\s*(?:employees?|ees?)\b/);
  if (match2?.[1]) return Number(match2[1]) || 0;
  return 0;
}

// ── SBC/Summary enrichment button — fills in missing benefit-design fields only ──
function SbcEnrichButton({
  coverageType, draft, onEnriched,
}: {
  coverageType: string;
  draft: PlanDraft;
  onEnriched: (merged: PlanDraft) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const handleFile = async (file: File) => {
    setLoading(true);
    setDone(false);
    try {
      const result = await quotesApi.parseDocument(file, coverageType);
      if (!result.success || !result.plans?.length) return;
      const latestDraft = draftRef.current;
      const sbcPlan = result.plans[0];
      const merged: PlanDraft = {
        ...latestDraft,
        planData: { ...latestDraft.planData },
        tiers: Object.fromEntries(
          Object.entries(latestDraft.tiers).map(([k, v]) => [k, { ...v }])
        ),
      };
      if (sbcPlan.planData) {
        for (const [k, v] of Object.entries(sbcPlan.planData as Record<string, any>)) {
          if (v != null && (merged.planData[k] == null || merged.planData[k] === "")) {
            merged.planData[k] = String(v);
          }
        }
      }
      if (!merged.planType && sbcPlan.planType) merged.planType = sbcPlan.planType;
      if (!merged.rateGuarantee && sbcPlan.rateGuarantee) merged.rateGuarantee = sbcPlan.rateGuarantee;
      if (coverageType === "medical" && !merged.planData.fundingType) {
        merged.planData.fundingType = "Fully Insured";
      }
      onEnriched(merged);
      setDone(true);
      setTimeout(() => setDone(false), 3000);
    } catch {
      // silently fail — SBC enrichment is best-effort
    } finally {
      setLoading(false);
    }
  };

  return (
    <span className="inline-flex items-center">
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.gif,.webp"
        className="hidden"
        onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }}
      />
      <button
        type="button"
        disabled={loading}
        onClick={() => inputRef.current?.click()}
        title="Upload an SBC or summary document to fill in missing benefit design details (deductibles, copays, etc.) without replacing rates"
        className="text-[11px] text-muted-foreground hover:text-teal-600 transition-colors disabled:opacity-50 flex items-center gap-1"
      >
        {loading
          ? <><Loader2 className="h-3 w-3 animate-spin" /> SBC…</>
          : done
            ? <><CheckCircle2 className="h-3 w-3 text-emerald-600" /> Added</>
            : <><FileText className="h-3 w-3" /> Add SBC</>}
      </button>
    </span>
  );
}

// ── Upload button with AI parsing ─────────────────────────────────────────
function UploadParseButton({
  coverageType, onParsed, onMultipleParsed, onImportExcel, disabled, compact
}: {
  coverageType: string;
  onParsed: (d: any) => void;
  onMultipleParsed?: (plans: any[]) => void;
  onImportExcel?: (file: File) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const [parsing, setParsing] = useState(false);
  const [done, setDone] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const [parseCount, setParseCount] = useState(0);
  const [parseTotal, setParseTotal] = useState(0);

  const handleFiles = async (files: FileList) => {
    if (files.length === 0) return;
    // XLSX → aggregator plan picker, not AI
    if (files.length === 1 && files[0].name.toLowerCase().endsWith(".xlsx")) {
      if (onImportExcel) { onImportExcel(files[0]); return; }
    }
    setParsing(true);
    setDone(false);
    setParseCount(0);
    setParseTotal(files.length);
    try {
      // Fire all Claude API calls simultaneously — each file parses in parallel
      // so total wait time equals the slowest single document, not the sum.
      const fileArray = Array.from(files);
      const results = await Promise.all(
        fileArray.map(async (file) => {
          const result = await quotesApi.parseDocument(file, coverageType);
          setParseCount((prev) => prev + 1);
          return result;
        })
      );
      const allPlans: any[] = results.flatMap(
        (r) => (r.success && r.plans?.length > 0 ? r.plans : [])
      );
      if (allPlans.length === 0) return;

      // Helper: deep-merge supplement data (e.g. SBC benefit design) into a base plan
      function mergeSupplement(base: any, supp: any): any {
        const out = { ...base };
        if (!out.carrier && supp.carrier) out.carrier = supp.carrier;
        if (!out.planType && supp.planType) out.planType = supp.planType;
        if (!out.rateGuarantee && supp.rateGuarantee) out.rateGuarantee = supp.rateGuarantee;
        if (supp.planData) {
          out.planData = out.planData ?? {};
          for (const [k, v] of Object.entries(supp.planData as any)) {
            if (v != null && out.planData[k] == null) out.planData[k] = v;
          }
        }
        if (supp.tiers) {
          out.tiers = out.tiers ?? {};
          for (const [key, t] of Object.entries(supp.tiers as any)) {
            if (!out.tiers[key]) out.tiers[key] = {};
            const tier = t as any;
            if (tier.count != null && out.tiers[key].count == null) out.tiers[key].count = tier.count;
            if (tier.currentRate != null && out.tiers[key].currentRate == null) out.tiers[key].currentRate = tier.currentRate;
            if (tier.renewalRate != null && out.tiers[key].renewalRate == null) out.tiers[key].renewalRate = tier.renewalRate;
            if (tier.proposedRate != null && out.tiers[key].proposedRate == null) out.tiers[key].proposedRate = tier.proposedRate;
          }
        }
        return out;
      }

      if (allPlans.length === 1) {
        // Single plan — apply to this column
        onParsed(allPlans[0]);
      } else if (files.length === 1) {
        // Multiple plans from one file → bubble up for column assignment
        if (onMultipleParsed) onMultipleParsed(allPlans);
        else onParsed(allPlans[0]);
      } else {
        // Multiple files — figure out which file produced multiple plans and which are supplements
        // Collect per-file plan arrays so we know how many plans each file produced
        // (We only have the flat allPlans array here, so re-derive by looking at plan counts stored
        //  at parse time. Instead: use the heuristic: plans with currentRate or renewalRate are
        //  "primary"; plans with only planData fields and no rates are "supplements" like SBCs.)
        const isRatesPlan = (p: any) => {
          if (!p.tiers) return false;
          return Object.values(p.tiers as any).some(
            (t: any) => t.currentRate != null || t.renewalRate != null || t.proposedRate != null
          );
        };
        const primaryPlans = allPlans.filter(isRatesPlan);
        const supplements = allPlans.filter(p => !isRatesPlan(p));

        if (primaryPlans.length === 0) {
          // No rates found in any plan — just merge everything into one
          let merged: any = {};
          for (const p of allPlans) merged = mergeSupplement(merged, p);
          onParsed(merged);
        } else if (primaryPlans.length === 1 && supplements.length > 0) {
          // One primary plan + supplement(s) → merge supplements into it for this column
          let merged = primaryPlans[0];
          for (const s of supplements) merged = mergeSupplement(merged, s);
          onParsed(merged);
        } else {
          // Multiple primary plans → enrich each with supplement data, distribute across columns
          const enriched = primaryPlans.map(p => {
            let out = p;
            for (const s of supplements) out = mergeSupplement(out, s);
            return out;
          });
          if (onMultipleParsed) onMultipleParsed(enriched);
          else onParsed(enriched[0]);
        }
      }
      setDone(true);
      setTimeout(() => setDone(false), 3000);
    } catch (e) { alert("AI parsing failed. Please fill fields manually."); }
    finally { setParsing(false); setParseCount(0); setParseTotal(0); }
  };

  return (
    <div className={compact ? "inline-flex" : "w-full"}>
      <input ref={inputRef} type="file" multiple accept=".pdf,.xlsx,.png,.jpg,.jpeg,.gif,.webp" className="hidden"
        onChange={e => { if (e.target.files?.length) handleFiles(e.target.files); e.target.value = ""; }} />
      {compact ? (
        <button
          type="button"
          disabled={parsing || disabled}
          onClick={() => inputRef.current?.click()}
          className="text-[11px] text-muted-foreground hover:text-primary transition-colors disabled:opacity-50 flex items-center gap-1"
        >
          {parsing
            ? <><Loader2 className="h-3 w-3 animate-spin" /> Parsing…</>
            : done
              ? <><CheckCircle2 className="h-3 w-3 text-emerald-600" /> Parsed</>
              : <><Upload className="h-3 w-3" /> Replace quote</>}
        </button>
      ) : (
        <Button size="sm" variant="outline" className="w-full gap-1.5 text-xs" disabled={parsing || disabled}
          onClick={() => inputRef.current?.click()}>
          {parsing
            ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> {parseTotal > 1 ? `Parsing ${parseCount}/${parseTotal}…` : "Parsing…"}</>
            : done ? <><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Parsed</>
            : <><Upload className="h-3.5 w-3.5" /> Upload &amp; Parse</>}
        </Button>
      )}
    </div>
  );
}

// ── Life multi-class benefit section ────────────────────────────────────────
const LIFE_CLASSES = [
  { label: "class1Label", benefit: "class1Benefit", max: "class1Maximum", gi: "class1GI", placeholder: "e.g. All Employees / All Others" },
  { label: "class2Label", benefit: "class2Benefit", max: "class2Maximum", gi: "class2GI", placeholder: "e.g. Management / Executives" },
] as const;

function LifeClassSection({
  draft,
  setField,
}: {
  draft: PlanDraft;
  setField: (key: string, value: string) => void;
}) {
  const hasAnyClass = LIFE_CLASSES.some(c =>
    draft.planData[c.label] || draft.planData[c.benefit] || draft.planData[c.max] || draft.planData[c.gi]
  );
  const [expanded, setExpanded] = useState(hasAnyClass);

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="w-full text-left text-[10px] text-muted-foreground hover:text-foreground border border-dashed rounded px-2 py-1 transition-colors"
      >
        + Add employee class structure (Mgmt vs All Others, etc.)
      </button>
    );
  }

  return (
    <div className="space-y-1.5 border rounded bg-white/70 px-2 py-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Employee Classes</span>
        {!hasAnyClass && (
          <button type="button" onClick={() => setExpanded(false)} className="text-[10px] text-muted-foreground hover:text-foreground">✕</button>
        )}
      </div>
      {LIFE_CLASSES.map((c, i) => (
        <div key={i} className="space-y-1">
          <Input
            value={draft.planData[c.label] ?? ""}
            onChange={e => setField(c.label, e.target.value)}
            placeholder={c.placeholder}
            className="h-6 text-xs px-2 font-medium"
          />
          <div className="grid grid-cols-3 gap-1">
            {(["benefit", "max", "gi"] as const).map((k, j) => (
              <div key={k}>
                <span className="text-[9px] text-muted-foreground block leading-tight mb-0.5">{["Benefit", "Maximum", "GI"][j]}</span>
                <Input
                  value={draft.planData[c[k]] ?? ""}
                  onChange={e => setField(c[k], e.target.value)}
                  placeholder="—"
                  className="h-6 text-xs px-1"
                />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Single plan column ─────────────────────────────────────────────────────
function PlanColumn({
  role, coverageType, planNumber, draft, onChange, existingId, quoteId, onSaved, onDeleted, onMultipleParsed, onImportExcel, getLogoUrl, getCanonicalCarrierName, sbcEnriching, inForceMonthly, contribution, noCurrentCarrier, switchablePlanCount, onSwitchPlan, isRecommended, inForceDraft
}: {
  role: Role;
  coverageType: string;
  planNumber: number;
  draft: PlanDraft;
  onChange: (d: PlanDraft) => void;
  existingId?: number;
  quoteId: number;
  onSaved: (plan: QuotePlan) => void;
  onDeleted: () => void;
  onMultipleParsed?: (plans: any[]) => void;
  onImportExcel?: (file: File) => void;
  getLogoUrl?: (carrierName: string) => string | null;
  getCanonicalCarrierName?: (name: string) => string;
  sbcEnriching?: boolean;
  inForceMonthly?: number;
  contribution?: { type: "pct" | "flat"; value: number };
  noCurrentCarrier?: boolean;
  switchablePlanCount?: number;
  onSwitchPlan?: () => void;
  isRecommended?: boolean;
  inForceDraft?: PlanDraft;
}) {
  const [autoSaveStatus, setAutoSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [deleting, setDeleting] = useState(false);
  const [editingHeader, setEditingHeader] = useState(false);
  const roleInfo = ALL_ROLES.find(r => r.value === role)!;
  const fields = COVERAGE_PLAN_FIELDS[coverageType] ?? [];
  const isCurrRole = draft.isCurrentPlan ?? (role === "current");
  const premiums = calcPremiums(draft, coverageType, isCurrRole ? undefined : inForceDraft);

  // isCurrent drives rate column display; user can override the role default.
  // When the quote is marked as a virgin/new account (no current carrier), all columns show Proposed.
  const isCurrent = noCurrentCarrier ? false : (draft.isCurrentPlan ?? (role === "current"));
  const toggleCurrentPlan = () => onChange({ ...draft, isCurrentPlan: !isCurrent });

  // Employee cost calculation from employer contribution
  const singleRate = parseFloat(String(
    isCurrent
      ? (draft.tiers?.single?.renewalRate || draft.tiers?.single?.currentRate || "0")
      : (draft.tiers?.single?.proposedRate || "0")
  )) || 0;
  const eeCostData = (() => {
    if (!contribution || singleRate <= 0) return null;
    const erAmt = contribution.type === "pct"
      ? singleRate * (contribution.value / 100)
      : contribution.value;
    return { erAmt, eeCost: Math.max(0, singleRate - erAmt) };
  })();
  const logoUrl = getLogoUrl?.(draft.carrier) ?? null;

  // Normalize pct-type field values: convert 0–1 decimal to percentage integer for display
  const normalizePct = (val: string | undefined, type?: string): string => {
    if (!val || type !== "pct") return val ?? "";
    const n = parseFloat(val);
    if (isNaN(n) || n === 0) return val;
    if (n > 0 && n <= 1) return String(Math.round(n * 100));
    return val;
  };

  // Auto-save: debounce 1.5s after last change; only when carrier is filled
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedRef = useRef<string>(JSON.stringify(draft));
  const existingIdRef = useRef(existingId);
  existingIdRef.current = existingId;

  const executeSave = useCallback(async (d: PlanDraft) => {
    if (!d.carrier) return;
    setAutoSaveStatus("saving");
    try {
      const payload = { ...draftToApiPayload(d, coverageType, role), planNumber };
      const plan = existingIdRef.current
        ? await quotesApi.updatePlan(quoteId, existingIdRef.current, payload)
        : await quotesApi.createPlan(quoteId, payload);
      lastSavedRef.current = JSON.stringify(d);
      onSaved(plan);
      setAutoSaveStatus("saved");
      setTimeout(() => setAutoSaveStatus("idle"), 2000);
    } catch {
      setAutoSaveStatus("idle");
    }
  }, [coverageType, role, planNumber, quoteId, onSaved]);

  useEffect(() => {
    const serialized = JSON.stringify(draft);
    if (serialized === lastSavedRef.current) return;
    if (!draft.carrier) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setAutoSaveStatus("idle");
    saveTimerRef.current = setTimeout(() => executeSave(draft), 1500);
    return () => { if (saveTimerRef.current) clearTimeout(saveTimerRef.current); };
  }, [draft, executeSave]);

  const handleParsed = (data: any) => {
    const newDraft = { ...draft };
    if (data.carrier) newDraft.carrier = getCanonicalCarrierName ? getCanonicalCarrierName(data.carrier) : data.carrier;
    if (data.planType) newDraft.planType = normalizePlanType(data.planType);
    if (data.planName) newDraft.planData = { ...(newDraft.planData ?? {}), planName: data.planName };
    if (data.rateGuarantee) newDraft.rateGuarantee = data.rateGuarantee;
    if (data.planData) {
      newDraft.planData = { ...newDraft.planData };
      for (const [k, v] of Object.entries(data.planData)) {
        if (v != null) newDraft.planData[k] = String(v);
      }
    }
    if (coverageType === "medical" && !newDraft.planData.fundingType) {
      newDraft.planData = { ...newDraft.planData, fundingType: "Fully Insured" };
    }
    if (data.tiers) {
      newDraft.tiers = { ...newDraft.tiers };
      for (const [key, t] of Object.entries(data.tiers as any)) {
        if (!newDraft.tiers[key]) newDraft.tiers[key] = { count: "", currentRate: "", renewalRate: "", proposedRate: "" };
        const tier = t as any;
        if (isCurrent && tier.count != null) {
          // Only store AI-extracted counts for the in-force plan (counts from alternative
          // plan documents are unreliable and should never override real enrollment data).
          newDraft.tiers[key].count = String(tier.count);
        } else if (!isCurrent && inForceDraft?.tiers?.[key]?.count) {
          newDraft.tiers[key].count = String(inForceDraft.tiers[key].count);
        }
        if (isCurrent) {
          if (tier.currentRate != null) newDraft.tiers[key].currentRate = String(tier.currentRate);
          if (tier.renewalRate != null) newDraft.tiers[key].renewalRate = String(tier.renewalRate);
          if (tier.proposedRate != null) newDraft.tiers[key].proposedRate = String(tier.proposedRate);
        } else {
          const rate = tier.proposedRate ?? tier.renewalRate ?? tier.currentRate;
          if (rate != null) newDraft.tiers[key].proposedRate = String(rate);
        }
      }
    }
    onChange(newDraft);
  };

  const handleDelete = async () => {
    if (!existingId) { onDeleted(); return; }
    if (!confirm("Remove this plan?")) return;
    setDeleting(true);
    try { await quotesApi.deletePlan(quoteId, existingId); onDeleted(); }
    finally { setDeleting(false); }
  };

  const setField = (key: string, val: string) => {
    const updatedPlanData = { ...draft.planData, [key]: val };
    // For Basic Life AD&D, auto-compute combined rate from lifeRate + adndRate
    if (coverageType === "life" && (key === "lifeRate" || key === "adndRate")) {
      const lr = parseFloat(key === "lifeRate" ? val : (draft.planData["lifeRate"] ?? "0")) || 0;
      const ar = parseFloat(key === "adndRate" ? val : (draft.planData["adndRate"] ?? "0")) || 0;
      const combined = parseFloat((lr + ar).toFixed(5));
      const cs = combined > 0 ? String(combined) : "";
      const updatedTiers = Object.fromEntries(
        Object.entries(draft.tiers).map(([tk, tv]) => [
          tk,
          isCurrent
            ? { ...tv, currentRate: cs, renewalRate: tv.renewalRate }
            : { ...tv, proposedRate: cs },
        ])
      );
      onChange({ ...draft, planData: updatedPlanData, tiers: updatedTiers });
      return;
    }
    onChange({ ...draft, planData: updatedPlanData });
  };

  const setTier = (tier: string, key: string, val: string) =>
    onChange({ ...draft, tiers: { ...draft.tiers, [tier]: { ...draft.tiers[tier], [key]: val } } });

  return (
    <div className={cn(
      "flex flex-col rounded-xl overflow-hidden bg-white min-w-[280px] shadow-sm transition-shadow",
      isRecommended ? "border-2 border-emerald-300 ring-2 ring-emerald-100/60" : "border border-slate-200/70"
    )}>
      {/* Best Value indicator */}
      {isRecommended && (
        <div className="px-3 pt-2 pb-1.5 bg-emerald-50/60 flex items-center justify-center border-b border-emerald-100">
          <span className="inline-flex items-center gap-1 text-[9px] font-bold tracking-wider text-emerald-700 uppercase">
            ★ Best Value
          </span>
        </div>
      )}
      {/* Column header */}
      <div className="px-0 py-3">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={cn("text-xs font-semibold uppercase tracking-wide leading-tight", isCurrent ? "text-blue-600" : roleInfo.accent)}>
                {noCurrentCarrier
                  ? `Proposed ${ALL_ROLES.findIndex(r => r.value === role) + 1}`
                  : isCurrent
                    ? role === "current" ? "Current / Renewal" : `Current / Renewal ${ALL_ROLES.findIndex(r => r.value === role) + 1}`
                    : roleInfo.label}
              </span>
              {draft.carrier ? (
                <p className="text-sm font-semibold leading-tight text-slate-900 truncate">{draft.carrier}</p>
              ) : null}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {!noCurrentCarrier && (
              <button
                type="button"
                onClick={toggleCurrentPlan}
                title="Toggle between current plan (shows Current + Renewal rates) and alternative plan (shows Proposed rates)"
                className={cn(
                  "inline-flex items-center rounded-full px-1.5 py-px text-[8px] font-semibold uppercase tracking-wide border transition-colors shrink-0",
                  isCurrent
                    ? "bg-blue-100 text-blue-700 border-blue-300 hover:bg-blue-200"
                    : "bg-slate-100 text-slate-500 border-slate-300 hover:bg-slate-200"
                )}
              >
                {isCurrent ? "In-Force" : "Alt"}
              </button>
            )}
            {(existingId || draft.carrier) && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                title="Delete this plan"
                className="inline-flex items-center justify-center rounded-full p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 disabled:pointer-events-none"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            {sbcEnriching && (
              <span className="flex items-center gap-1 text-[10px] text-teal-600 whitespace-nowrap">
                <Loader2 className="h-3 w-3 animate-spin" /> SBC…
              </span>
            )}
            {(existingId || draft.carrier) && (
              <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive" disabled={deleting} onClick={handleDelete}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>

        {/* Row 2: Upload button — full when empty, compact "Replace quote" when populated */}
        {draft.carrier ? (
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <UploadParseButton coverageType={coverageType} onParsed={handleParsed} onMultipleParsed={onMultipleParsed} onImportExcel={onImportExcel} compact />
            <span className="text-muted-foreground/40 text-[10px] select-none">·</span>
            <SbcEnrichButton coverageType={coverageType} draft={draft} onEnriched={onChange} />
            {(switchablePlanCount ?? 0) > 1 && (
              <button
                type="button"
                onClick={onSwitchPlan}
                title={`Switch to a different plan from the same quote (${switchablePlanCount} parsed)`}
                className="text-[11px] text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
              >
                <ArrowLeftRight className="h-3 w-3" /> Switch
              </button>
            )}
          </div>
        ) : (
          <div className="mb-2">
            <UploadParseButton coverageType={coverageType} onParsed={handleParsed} onMultipleParsed={onMultipleParsed} onImportExcel={onImportExcel} />
          </div>
        )}

        {/* Row 3: Carrier info — read-only when populated and not editing, inputs otherwise */}
        {draft.carrier && !editingHeader ? (
          <div className="group/hdr relative">
            {logoUrl && (
              <div className="mb-1 flex h-7 w-full items-center justify-center">
                <img src={logoUrl} alt={draft.carrier} className="max-h-7 w-auto max-w-[150px] object-contain object-center" />
              </div>
            )}
            <div className="flex items-start justify-between gap-1">
              <div className="min-w-0">
                {draft.planData["planName"] && (
                  <p className="text-xs font-medium text-foreground leading-snug truncate">
                    {draft.planData["planName"]}
                  </p>
                )}
                {(draft.planType || draft.planData["network"]) && (
                  <p className="text-xs text-muted-foreground leading-snug">
                    {[draft.planType, draft.planData["network"]].filter(Boolean).join(" · ")}
                  </p>
                )}
                {draft.rateGuarantee && (
                  <p className="text-xs text-muted-foreground leading-snug">Rate guarantee: {draft.rateGuarantee}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setEditingHeader(true)}
                title="Edit carrier details"
                className="h-5 w-5 flex items-center justify-center rounded text-muted-foreground/30 hover:text-muted-foreground hover:bg-muted/50 opacity-0 group-hover/hdr:opacity-100 transition-all shrink-0 mt-0.5"
              >
                <Pencil className="h-3 w-3" />
              </button>
            </div>
          </div>
        ) : (
          <>
            {logoUrl && (
              <div className="mb-1 flex h-7 w-full items-center justify-center">
                <img src={logoUrl} alt={draft.carrier} className="max-h-7 w-auto max-w-[150px] object-contain object-center" />
              </div>
            )}
            <Input placeholder="Carrier name" value={draft.carrier} onChange={e => onChange({ ...draft, carrier: e.target.value })}
              className="h-8 text-sm font-medium mb-1.5 bg-white/70" />
            <Input placeholder="Plan name (e.g. Gold Choice PPO)" value={draft.planData["planName"] ?? ""} onChange={e => onChange({ ...draft, planData: { ...draft.planData, planName: e.target.value } })}
              className="h-7 text-xs mb-1.5 bg-white/70" />
            <div className="grid grid-cols-2 gap-1.5">
              <Input placeholder="Plan type (PPO…)" value={draft.planType} onChange={e => onChange({ ...draft, planType: e.target.value })}
                className="h-7 text-xs bg-white/70" />
              <Input placeholder="Network" value={draft.planData["network"] ?? ""} onChange={e => onChange({ ...draft, planData: { ...draft.planData, network: e.target.value } })}
                className="h-7 text-xs bg-white/70" />
            </div>
            {draft.carrier && (
              <button type="button" onClick={() => setEditingHeader(false)} className="mt-1.5 text-[10px] text-muted-foreground hover:text-foreground transition-colors">
                Done editing
              </button>
            )}
          </>
        )}
      </div>

      {/* Plan design fields */}
      <div className="px-3 py-2 border-b bg-slate-50/50 space-y-1.5">
        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider pt-0.5">Plan Design</p>
        {/* Life multi-class section */}
        {coverageType === "life" && (
          <LifeClassSection draft={draft} setField={setField} />
        )}
        {fields.filter(f =>
          f.key !== "rateGuarantee" &&
          f.key !== "network" &&
          !f.key.startsWith("class")
        ).map(f => (
          <div key={f.key} className="grid grid-cols-2 gap-1 items-start">
            <span className="text-xs text-muted-foreground leading-tight pt-1 break-words">{f.label}</span>
            <Input
              value={normalizeFieldValue(f.key, normalizePct(draft.planData[f.key], f.type))}
              onChange={e => setField(f.key, e.target.value)}
              placeholder={f.type === "pct" ? "80" : f.type === "text" ? "—" : "0"}
              className="h-6 text-xs px-2"
            />
          </div>
        ))}
      </div>

      {/* Enrollment & Rates */}
      <div className="px-3 py-2 flex-1">
        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">Enrollment &amp; Rates</p>
        <div className="space-y-1">
          {!COMPOSITE_COVERAGE_TYPES.has(coverageType) ? (
            /* Tier-rated: medical, dental, vision, vol_ci, vol_accident, vol_hospital */
            isCurrent ? (
              <>
                <div className="grid gap-0.5 text-[10px] text-muted-foreground font-medium" style={{ gridTemplateColumns: "1fr 46px 1fr 1fr" }}>
                  <span>Tier</span>
                  <span className="text-center">Lives</span>
                  <span className="text-center">Current</span>
                  <span className="text-center">Renewal</span>
                </div>
                {Object.entries(TIER_LABELS_SHORT).map(([key, label]) => (
                  <div key={key} className="grid gap-0.5 items-center" style={{ gridTemplateColumns: "1fr 46px 1fr 1fr" }}>
                    <span className="text-[11px] text-muted-foreground truncate">{label}</span>
                    <Input value={draft.tiers[key]?.count ?? ""} onChange={e => setTier(key, "count", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" min={0} />
                    <Input value={draft.tiers[key]?.currentRate ?? ""} onChange={e => setTier(key, "currentRate", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="0.01" />
                    <Input value={draft.tiers[key]?.renewalRate ?? ""} onChange={e => setTier(key, "renewalRate", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="0.01" />
                  </div>
                ))}
              </>
            ) : (
              <>
                <div className="grid gap-0.5 text-[10px] text-muted-foreground font-medium" style={{ gridTemplateColumns: "1fr 46px 1fr" }}>
                  <span>Tier</span>
                  <span className="text-center">Lives</span>
                  <span className="text-center">Proposed</span>
                </div>
                {Object.entries(TIER_LABELS_SHORT).map(([key, label]) => (
                  <div key={key} className="grid gap-0.5 items-center" style={{ gridTemplateColumns: "1fr 46px 1fr" }}>
                    <span className="text-[11px] text-muted-foreground truncate">{label}</span>
                    <Input value={draft.tiers[key]?.count ?? ""} onChange={e => setTier(key, "count", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" min={0} />
                    <Input value={draft.tiers[key]?.proposedRate ?? ""} onChange={e => setTier(key, "proposedRate", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="0.01" />
                  </div>
                ))}
              </>
            )
          ) : (
            /* Composite: life, std, ltd, vol_life */
            coverageType === "std" ? (
              /* STD: per-$10-of-weekly-benefit rate model */
              isCurrent ? (
                <>
                  <div className="grid gap-0.5 text-[10px] text-muted-foreground font-medium" style={{ gridTemplateColumns: "40px 1fr 1fr 1fr" }}>
                    <span className="text-center">Lives</span>
                    <span className="text-center">Wkly Ben. ($)</span>
                    <span className="text-center">Curr/$10</span>
                    <span className="text-center">Ren/$10</span>
                  </div>
                  <div className="grid gap-0.5 items-center" style={{ gridTemplateColumns: "40px 1fr 1fr 1fr" }}>
                    <Input value={draft.tiers["single"]?.count ?? ""} onChange={e => setTier("single", "count", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" min={0} placeholder="#" />
                    <Input value={(draft.tiers["single"] as any)?.weeklyBenefitVolume ?? ""} onChange={e => setTier("single", "weeklyBenefitVolume", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="1" placeholder="$36,893" />
                    <Input value={draft.tiers["single"]?.currentRate ?? ""} onChange={e => setTier("single", "currentRate", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="0.001" />
                    <Input value={draft.tiers["single"]?.renewalRate ?? ""} onChange={e => setTier("single", "renewalRate", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="0.001" />
                  </div>
                  <p className="text-[9px] text-muted-foreground mt-0.5">Monthly = (Weekly Benefit ÷ 10) × Rate</p>
                </>
              ) : (
                <>
                  <div className="grid gap-0.5 text-[10px] text-muted-foreground font-medium" style={{ gridTemplateColumns: "40px 1fr 1fr" }}>
                    <span className="text-center">Lives</span>
                    <span className="text-center">Wkly Ben. ($)</span>
                    <span className="text-center">Rate/$10</span>
                  </div>
                  <div className="grid gap-0.5 items-center" style={{ gridTemplateColumns: "40px 1fr 1fr" }}>
                    <Input value={draft.tiers["single"]?.count ?? ""} onChange={e => setTier("single", "count", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" min={0} placeholder="#" />
                    <Input value={(draft.tiers["single"] as any)?.weeklyBenefitVolume ?? ""} onChange={e => setTier("single", "weeklyBenefitVolume", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="1" placeholder="$36,893" />
                    <Input value={draft.tiers["single"]?.proposedRate ?? ""} onChange={e => setTier("single", "proposedRate", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="0.001" />
                  </div>
                  <p className="text-[9px] text-muted-foreground mt-0.5">Monthly = (Weekly Benefit ÷ 10) × Rate</p>
                </>
              )
            ) : coverageType === "life" ? (
              /* Life — per-$1,000-of-benefit-volume rate model */
              isCurrent ? (
                <>
                  <div className="grid gap-0.5 text-[10px] text-muted-foreground font-medium" style={{ gridTemplateColumns: "40px 1fr 1fr 1fr" }}>
                    <span className="text-center">Lives</span>
                    <span className="text-center">Benefit Volume ($)</span>
                    <span className="text-center">Curr/$1k</span>
                    <span className="text-center">Ren/$1k</span>
                  </div>
                  <div className="grid gap-0.5 items-center" style={{ gridTemplateColumns: "40px 1fr 1fr 1fr" }}>
                    <Input value={draft.tiers["single"]?.count ?? ""} onChange={e => setTier("single", "count", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" min={0} placeholder="#" />
                    <Input value={(draft.tiers["single"] as any)?.lifeVolume ?? ""} onChange={e => setTier("single", "lifeVolume", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="1000" placeholder="$1,500,000" />
                    <Input value={draft.tiers["single"]?.currentRate ?? ""} onChange={e => setTier("single", "currentRate", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="0.001" />
                    <Input value={draft.tiers["single"]?.renewalRate ?? ""} onChange={e => setTier("single", "renewalRate", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="0.001" />
                  </div>
                  <p className="text-[9px] text-muted-foreground mt-0.5">Monthly = (Volume ÷ 1,000) × Rate · Rate = Life Rate + AD&D Rate combined</p>
                </>
              ) : (
                <>
                  <div className="grid gap-0.5 text-[10px] text-muted-foreground font-medium" style={{ gridTemplateColumns: "40px 1fr 1fr" }}>
                    <span className="text-center">Lives</span>
                    <span className="text-center">Benefit Volume ($)</span>
                    <span className="text-center">Rate/$1k</span>
                  </div>
                  <div className="grid gap-0.5 items-center" style={{ gridTemplateColumns: "40px 1fr 1fr" }}>
                    <Input value={draft.tiers["single"]?.count ?? ""} onChange={e => setTier("single", "count", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" min={0} placeholder="#" />
                    <Input value={(draft.tiers["single"] as any)?.lifeVolume ?? ""} onChange={e => setTier("single", "lifeVolume", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="1000" placeholder="$1,500,000" />
                    <Input value={draft.tiers["single"]?.proposedRate ?? ""} onChange={e => setTier("single", "proposedRate", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="0.001" />
                  </div>
                  <p className="text-[9px] text-muted-foreground mt-0.5">Monthly = (Volume ÷ 1,000) × Rate · Rate = Life Rate + AD&D Rate combined</p>
                </>
              )
            ) : coverageType === "ltd" ? (
              /* LTD — per-$100-of-monthly-payroll rate model */
              isCurrent ? (
                <>
                  <div className="grid gap-0.5 text-[10px] text-muted-foreground font-medium" style={{ gridTemplateColumns: "40px 1fr 1fr 1fr" }}>
                    <span className="text-center">Lives</span>
                    <span className="text-center">Monthly Payroll ($)</span>
                    <span className="text-center">Curr/$100</span>
                    <span className="text-center">Ren/$100</span>
                  </div>
                  <div className="grid gap-0.5 items-center" style={{ gridTemplateColumns: "40px 1fr 1fr 1fr" }}>
                    <Input value={draft.tiers["single"]?.count ?? ""} onChange={e => setTier("single", "count", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" min={0} placeholder="#" />
                    <Input value={(draft.tiers["single"] as any)?.monthlyPayroll ?? ""} onChange={e => setTier("single", "monthlyPayroll", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="100" placeholder="$278,917" />
                    <Input value={draft.tiers["single"]?.currentRate ?? ""} onChange={e => setTier("single", "currentRate", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="0.001" />
                    <Input value={draft.tiers["single"]?.renewalRate ?? ""} onChange={e => setTier("single", "renewalRate", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="0.001" />
                  </div>
                  <p className="text-[9px] text-muted-foreground mt-0.5">Monthly = (Payroll ÷ 100) × Rate</p>
                </>
              ) : (
                <>
                  <div className="grid gap-0.5 text-[10px] text-muted-foreground font-medium" style={{ gridTemplateColumns: "40px 1fr 1fr" }}>
                    <span className="text-center">Lives</span>
                    <span className="text-center">Monthly Payroll ($)</span>
                    <span className="text-center">Rate/$100</span>
                  </div>
                  <div className="grid gap-0.5 items-center" style={{ gridTemplateColumns: "40px 1fr 1fr" }}>
                    <Input value={draft.tiers["single"]?.count ?? ""} onChange={e => setTier("single", "count", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" min={0} placeholder="#" />
                    <Input value={(draft.tiers["single"] as any)?.monthlyPayroll ?? ""} onChange={e => setTier("single", "monthlyPayroll", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="100" placeholder="$278,917" />
                    <Input value={draft.tiers["single"]?.proposedRate ?? ""} onChange={e => setTier("single", "proposedRate", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="0.001" />
                  </div>
                  <p className="text-[9px] text-muted-foreground mt-0.5">Monthly = (Payroll ÷ 100) × Rate</p>
                </>
              )
            ) : (
              /* Vol Life and others — per-enrolled-life rate */
              isCurrent ? (
                <>
                  <div className="grid gap-0.5 text-[10px] text-muted-foreground font-medium" style={{ gridTemplateColumns: "1fr 46px 1fr 1fr" }}>
                    <span>Lives</span>
                    <span className="text-center">#</span>
                    <span className="text-center">Current</span>
                    <span className="text-center">Renewal</span>
                  </div>
                  <div className="grid gap-0.5 items-center" style={{ gridTemplateColumns: "1fr 46px 1fr 1fr" }}>
                    <span className="text-[11px] text-muted-foreground truncate">Enrolled</span>
                    <Input value={draft.tiers["single"]?.count ?? ""} onChange={e => setTier("single", "count", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" min={0} />
                    <Input value={draft.tiers["single"]?.currentRate ?? ""} onChange={e => setTier("single", "currentRate", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="0.01" />
                    <Input value={draft.tiers["single"]?.renewalRate ?? ""} onChange={e => setTier("single", "renewalRate", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="0.01" />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid gap-0.5 text-[10px] text-muted-foreground font-medium" style={{ gridTemplateColumns: "1fr 46px 1fr" }}>
                    <span>Lives</span>
                    <span className="text-center">#</span>
                    <span className="text-center">Proposed</span>
                  </div>
                  <div className="grid gap-0.5 items-center" style={{ gridTemplateColumns: "1fr 46px 1fr" }}>
                    <span className="text-[11px] text-muted-foreground truncate">Enrolled</span>
                    <Input value={draft.tiers["single"]?.count ?? ""} onChange={e => setTier("single", "count", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" min={0} />
                    <Input value={draft.tiers["single"]?.proposedRate ?? ""} onChange={e => setTier("single", "proposedRate", e.target.value)}
                      className="h-6 text-xs px-1 text-center" type="number" step="0.01" />
                  </div>
                </>
              )
            )
          )}
        </div>
      </div>

      {/* Premiums footer */}
      <div className="px-3 py-2 border-t bg-slate-50 space-y-1">
        {isCurrent ? (
          <>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Monthly</span>
              <span className="font-medium tabular-nums">
                {premiums.current > 0 && premiums.renewal > 0
                  ? <>{formatCurrency(premiums.current)} <span className="text-muted-foreground">→</span> {formatCurrency(premiums.renewal)}</>
                  : formatCurrency(premiums.renewal || premiums.current)}
              </span>
            </div>
            {premiums.current > 0 && (
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Annual (Current)</span>
                <span className="tabular-nums">{formatCurrency(premiums.current * 12)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-bold pt-1 border-t">
              <span>Annual (Renewal)</span>
              <span>{formatCurrency((premiums.renewal || premiums.current) * 12)}</span>
            </div>
            {premiums.current > 0 && premiums.renewal > 0 && (() => {
              const diff = (premiums.renewal - premiums.current) * 12;
              const pct  = (premiums.renewal - premiums.current) / premiums.current * 100;
              return (
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Carrier Increase</span>
                  <span className={`tabular-nums font-medium ${pct >= 0 ? "text-red-600" : "text-green-600"}`}>
                    {pct >= 0 ? "+" : ""}{pct.toFixed(1)}% ({pct >= 0 ? "+" : ""}{formatCurrency(diff)})
                  </span>
                </div>
              );
            })()}
          </>
        ) : (
          <>
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Monthly (Proposed)</span>
              <span className="font-semibold text-foreground">{formatCurrency(premiums.proposed)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold pt-1 border-t">
              <span>Annual (Proposed)</span>
              <span>{formatCurrency(premiums.proposed * 12)}</span>
            </div>
            {(inForceMonthly ?? 0) > 0 && premiums.proposed > 0 && (() => {
              const diff = premiums.proposed - (inForceMonthly ?? 0);
              const pct  = diff / (inForceMonthly ?? 1) * 100;
              return (
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">vs. In-Force</span>
                  <span className={`tabular-nums font-medium ${pct < 0 ? "text-green-600" : "text-red-600"}`}>
                    {pct >= 0 ? "+" : ""}{pct.toFixed(1)}% ({pct < 0 ? "Saves " : "Costs "}{formatCurrency(Math.abs(diff * 12))}/yr)
                  </span>
                </div>
              );
            })()}
          </>
        )}
      </div>

      {/* Employee cost section */}
      {eeCostData && (
        <div className="px-3 py-2 border-t bg-teal-50 space-y-1">
          <p className="text-[10px] font-semibold text-teal-700 uppercase tracking-wider">Employee Cost (EE/Single)</p>
          <div className="flex justify-between text-xs">
            <span className="text-teal-600">ER Contributes</span>
            <span className="font-medium tabular-nums text-teal-700">{formatCurrency(eeCostData.erAmt)}/mo</span>
          </div>
          <div className="flex justify-between text-sm font-bold border-t border-teal-200 pt-1">
            <span className="text-teal-800">EE Pays/mo</span>
            <span className="text-teal-800">{formatCurrency(eeCostData.eeCost)}</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-teal-600">EE Annual</span>
            <span className="tabular-nums text-teal-700">{formatCurrency(eeCostData.eeCost * 12)}/yr</span>
          </div>
        </div>
      )}

      {/* Auto-save status */}
      <div className="px-3 pb-1 pt-1.5 flex justify-end min-h-[28px]">
        {autoSaveStatus === "saving" && (
          <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" /> Saving…
          </span>
        )}
        {autoSaveStatus === "saved" && (
          <span className="flex items-center gap-1 text-[11px] text-teal-600">
            <CheckCircle2 className="h-3 w-3" /> Saved
          </span>
        )}
      </div>
      {/* Selection indicator — bottom of card */}
      <label className={cn(
        "flex items-center justify-center gap-2 px-3 py-2.5 cursor-pointer select-none border-t transition-colors",
        draft.isSelected
          ? isCurrent ? "bg-blue-50 border-blue-200" : "bg-[#5333FC]/10 border-[#5333FC]/30"
          : "bg-muted/30 border-border hover:bg-muted/50"
      )}>
        <input
          type="checkbox"
          checked={!!draft.isSelected}
          onChange={() => onChange({ ...draft, isSelected: !draft.isSelected })}
          className="h-3.5 w-3.5 rounded cursor-pointer accent-[#5333FC]"
        />
        <span className={cn(
          "text-xs font-semibold",
          draft.isSelected
            ? isCurrent ? "text-blue-600" : "text-[#5333FC]"
            : "text-muted-foreground"
        )}>
          {isCurrent ? "Renew" : "Sold"}
        </span>
      </label>
    </div>
  );
}

// ── Comparison summary row ─────────────────────────────────────────────────
// ── Pre-analysis empty-state hero ─────────────────────────────────────────
// ── Sample medical comparison matrix — mirrors real export layout ──
// Set to a Mux / Cloudflare Stream / Wistia URL to enable the demo video section.
const DEMO_VIDEO_SRC = "";

const SAMPLE_CARRIERS = [
  { mono: "BC", name: "BCBS Gold",  lookup: "BlueCross BlueShield", color: "#00529B", win: true  },
  { mono: "UH", name: "UHC Choice", lookup: "UnitedHealthcare",     color: "#E87722", win: false },
  { mono: "AE", name: "Aetna PPO",  lookup: "Aetna",               color: "#7B2281", win: false },
  { mono: "CI", name: "Cigna OA",   lookup: "Cigna",               color: "#009B77", win: false },
] as const;

// Inline SVG paths for each carrier brand mark (rendered at 16×16 inside a white tile)
const CARRIER_ICON_SVG: Record<string, React.ReactNode> = {
  // BCBS — classic blue plus/cross
  BC: (
    <svg viewBox="0 0 24 24" fill="none" className="w-full h-full">
      <rect x="9.5" y="2"   width="5" height="20" rx="1.2" fill="#00529B" />
      <rect x="2"   y="9.5" width="20" height="5" rx="1.2" fill="#00529B" />
    </svg>
  ),
  // UHC — bold open U arc, viewBox cropped tight so the U fills the container
  UH: (
    <svg viewBox="2.5 2 19 20" fill="none" className="w-full h-full">
      <path d="M5 4 L5 13 Q5 20.5 12 20.5 Q19 20.5 19 13 L19 4"
        stroke="#E87722" strokeWidth="3.8" strokeLinecap="round" fill="none" />
    </svg>
  ),
  // Aetna — solid triangle (their mark)
  AE: (
    <svg viewBox="0 0 24 24" fill="none" className="w-full h-full">
      <path d="M12 2.5 L22 21.5 H2 Z" fill="#7B2281" />
    </svg>
  ),
  // Cigna — tree: round canopy + trunk
  CI: (
    <svg viewBox="0 0 24 24" fill="none" className="w-full h-full">
      <circle cx="12" cy="9.5" r="6.5" fill="#009B77" />
      <rect x="10.5" y="14.5" width="3" height="6" rx="1" fill="#009B77" />
    </svg>
  ),
};

type SampleMatrixRow =
  | { section: string; label?: never; values?: never }
  | { label: string; values: string[]; section?: never };

const SAMPLE_MATRIX_ROWS: SampleMatrixRow[] = [
  { section: "Carrier Info" },
  { label: "Plan Type",        values: ["PPO",      "PPO",      "HDHP",     "PPO"      ] },
  { label: "Network",          values: ["Broad",    "National", "Open Chc", "Open Acc" ] },
  { label: "Funding",          values: ["Fully Ins","Fully Ins","Fully Ins","Fully Ins" ] },
  { section: "Plan Design" },
  { label: "Ded. Indiv (IN)",  values: ["$500",     "$750",     "$1,500",   "$1,000"   ] },
  { label: "Ded. Family (IN)", values: ["$1,500",   "$2,000",   "$3,000",   "$2,500"   ] },
  { label: "OOP Indiv (IN)",   values: ["$3,000",   "$4,000",   "$5,000",   "$4,500"   ] },
  { label: "OOP Family (IN)",  values: ["$6,000",   "$8,000",   "$10,000",  "$9,000"   ] },
  { section: "Cost Sharing" },
  { label: "PCP Copay",        values: ["$20",      "$25",      "$30",      "$25"      ] },
  { label: "Specialist",       values: ["$40",      "$50",      "$50",      "$40"      ] },
];

function PreAnalysisHero({
  fullQuoteUploading,
  renewalUploading,
  onUploadClick,
  onRenewalClick,
  onFileDrop,
}: {
  fullQuoteUploading: boolean;
  renewalUploading: boolean;
  onUploadClick: () => void;
  onRenewalClick: () => void;
  onFileDrop: (files: FileList, type: "renewal" | "quote") => void;
}) {
  const { getLogoUrl } = useCarrierLogos();
  const [isDragOver, setIsDragOver] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const dragCounter = useRef(0);

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounter.current++;
    setIsDragOver(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounter.current--;
    if (dragCounter.current === 0) setIsDragOver(false);
  };
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounter.current = 0;
    setIsDragOver(false);
    const files = e.dataTransfer.files;
    if (!files.length) return;
    const isExcel = /\.(xlsx|xlsm|xls)$/i.test(files[0].name);
    onFileDrop(files, isExcel ? "renewal" : "quote");
  };

  return (
    <div className="space-y-3">
      {/* ── Hero card ── */}
      <div
        className={cn(
          "relative overflow-hidden rounded-2xl border transition-all duration-200",
          isDragOver
            ? "border-dashed border-2 border-[#016BFF]/40 shadow-md bg-white"
            : "border-slate-200/70 shadow-sm bg-white"
        )}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        {/* Drag-over overlay */}
        {isDragOver && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-white/90 backdrop-blur-sm rounded-2xl pointer-events-none">
            <Upload className="h-9 w-9 mb-3" style={{ color: "#016BFF" }} />
            <p className="text-[15px] font-medium text-slate-800">Drop to upload</p>
            <p className="text-[13px] mt-1" style={{ color: "#6B6B6B" }}>XLSX → renewal · PDF → quotes</p>
          </div>
        )}

        <div className="relative grid grid-cols-1 lg:grid-cols-5 gap-0">
          {/* ── Left: CTAs (2 cols) ── */}
          <div className="lg:col-span-2 p-8 space-y-6 flex flex-col justify-center">
            <div className="space-y-2.5">
              <h2 className="text-[26px] font-medium tracking-tight text-slate-900 leading-snug">
                Add plans to start analyzing.
              </h2>
              <p className="text-[14px] font-normal leading-relaxed" style={{ color: "#4A4A4A" }}>
                Upload a renewal or drop in carrier quotes — Paragon parses, normalizes, and recommends.
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                onClick={onRenewalClick}
                disabled={renewalUploading || fullQuoteUploading}
                className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-lg text-white text-[13px] font-medium transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ backgroundColor: "#016BFF" }}
                onMouseEnter={e => { if (!e.currentTarget.disabled) e.currentTarget.style.backgroundColor = "#0055CC"; }}
                onMouseLeave={e => (e.currentTarget.style.backgroundColor = "#016BFF")}
              >
                {renewalUploading
                  ? <><Loader2 className="h-4 w-4 animate-spin" /> Importing…</>
                  : <><FileSpreadsheet className="h-4 w-4" /> Upload renewal</>}
              </button>
              <button
                onClick={onUploadClick}
                disabled={fullQuoteUploading || renewalUploading}
                className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-lg border border-slate-200 text-[13px] font-normal hover:bg-slate-50 hover:border-slate-300 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ color: "#4A4A4A" }}
              >
                {fullQuoteUploading
                  ? <><Loader2 className="h-4 w-4 animate-spin" /> Parsing…</>
                  : <><Upload className="h-4 w-4" /> Upload quotes</>}
              </button>
            </div>
            <p className="text-[11px] font-normal" style={{ color: "#94A3B8" }}>
              Paragon parses 200+ carrier formats. Average analysis time: 12 seconds.
            </p>
          </div>

          {/* ── Right: comparison matrix (3 cols) ── */}
          <div className="lg:col-span-3 hidden lg:block p-5 pl-2">
            {/* Device chrome wrapper */}
            <div className="h-full rounded-xl border border-slate-200/70 shadow-sm overflow-hidden relative" style={{ minHeight: 320 }}>

              {/* Title bar — dark navy matching export header */}
              <div className="flex items-center gap-2 px-3 h-8 shrink-0" style={{ backgroundColor: "#0B1C2E" }}>
                <span className="text-[9px] font-semibold tracking-[0.14em] uppercase text-white/60">
                  Sample analysis
                </span>
                <div className="flex-1" />
                <span className="text-[9px] text-white/40">Medical · 4 carriers</span>
              </div>

              {/* Carrier header row */}
              <div className="flex border-b border-slate-100" style={{ backgroundColor: "#F9FAFB" }}>
                {/* Label column */}
                <div className="w-[100px] shrink-0 border-r border-slate-100 px-2 py-2" />
                {/* Carrier columns */}
                {SAMPLE_CARRIERS.map((c) => (
                  <div
                    key={c.mono}
                    className="flex-1 flex flex-col items-center py-2 px-1 gap-1 border-r border-slate-100 last:border-r-0 relative"
                    style={c.win ? { backgroundColor: "rgba(225,245,238,0.5)" } : {}}
                  >
                    {c.win && (
                      <span
                        className="absolute -top-0 left-1/2 -translate-x-1/2 text-[8px] font-semibold px-1.5 py-0.5 rounded-b"
                        style={{ backgroundColor: "#016BFF", color: "#fff", letterSpacing: "0.06em" }}
                      >
                        AI pick
                      </span>
                    )}
                    <div className="w-12 h-12 flex items-center justify-center shrink-0 mt-1">
                      {getLogoUrl(c.lookup) ? (
                        <img
                          src={getLogoUrl(c.lookup)!}
                          alt={c.name}
                          className="w-full h-full object-contain"
                          style={{ mixBlendMode: "multiply" }}
                        />
                      ) : (
                        CARRIER_ICON_SVG[c.mono]
                      )}
                    </div>
                    <span className="text-[9px] text-center leading-tight truncate w-full text-center" style={{ color: "#4A5568" }}>
                      {c.name}
                    </span>
                  </div>
                ))}
              </div>

              {/* Matrix rows */}
              <div className="overflow-hidden">
                {SAMPLE_MATRIX_ROWS.map((row, idx) => {
                  if (row.section !== undefined) {
                    return (
                      <div
                        key={idx}
                        className="flex items-center px-3 py-[5px]"
                        style={{ backgroundColor: "#1A2744" }}
                      >
                        <span className="text-[9px] font-semibold tracking-[0.12em] uppercase text-white">
                          {row.section}
                        </span>
                      </div>
                    );
                  }
                  const isOdd = idx % 2 === 0;
                  return (
                    <div
                      key={idx}
                      className="flex items-center border-b border-slate-100/60 last:border-b-0"
                      style={{ backgroundColor: isOdd ? "#F9FAFB" : "#FFFFFF" }}
                    >
                      {/* Label */}
                      <div
                        className="w-[100px] shrink-0 px-2 py-[5px] border-r border-slate-100 text-[10px]"
                        style={{ color: "#4A5568" }}
                      >
                        {row.label}
                      </div>
                      {/* Values */}
                      {SAMPLE_CARRIERS.map((c, ci) => (
                        <div
                          key={c.mono}
                          className="flex-1 text-center py-[5px] px-1 text-[10px] border-r border-slate-100 last:border-r-0 tabular-nums"
                          style={{
                            color: "#1A202C",
                            backgroundColor: c.win
                              ? (isOdd ? "rgba(225,245,238,0.45)" : "rgba(225,245,238,0.3)")
                              : undefined,
                          }}
                        >
                          {row.values?.[ci] ?? "—"}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>

              {/* Bottom fade — suggests more rows below */}
              <div
                className="absolute bottom-0 inset-x-0 h-16 pointer-events-none"
                style={{ background: "linear-gradient(to top, rgba(255,255,255,1) 0%, rgba(255,255,255,0) 100%)" }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Caption line */}
      <p className="text-[12px]" style={{ color: "#4A4A4A" }}>
        Sample analysis · BCBS Gold recommended — saves $42,800/yr vs. current
      </p>

      {/* ── Optional demo video ── */}
      {DEMO_VIDEO_SRC && (
        <div className="pt-1">
          <button
            onClick={() => setVideoOpen(v => !v)}
            className="inline-flex items-center gap-1.5 text-[12px] transition-colors"
            style={{ color: "#016BFF" }}
            onMouseEnter={e => (e.currentTarget.style.color = "#0055CC")}
            onMouseLeave={e => (e.currentTarget.style.color = "#016BFF")}
          >
            <span>▶</span> Watch how it works (30s)
          </button>
          {videoOpen && (
            <div className="mt-3 rounded-xl overflow-hidden border border-slate-200/70 shadow-sm" style={{ maxWidth: 640 }}>
              <video
                src={DEMO_VIDEO_SRC}
                controls
                muted
                playsInline
                className="w-full block"
                style={{ display: "block" }}
              >
                <track kind="captions" />
              </video>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────
export default function QuoteDetail({ params }: { params: { id: string } }) {
  const [, navigate] = useLocation();
  const quoteId = parseInt(params.id);
  const { user } = useUser();

  const { profile } = useProfile();
  const { toast } = useToast();
  const [analysis, setAnalysis] = useState<QuoteAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [brokerName, setBrokerName] = useState("");
  const [brokerageName, setBrokerageName] = useState("");
  const [analystName, setAnalystName] = useState("");

  // drafts: "${coverageType}:${planNumber}" → role → PlanDraft
  const [drafts, setDrafts] = useState<Record<string, Record<string, PlanDraft>>>({});
  // existingIds: same composite key → role → plan id
  const [existingIds, setExistingIds] = useState<Record<string, Record<string, number | undefined>>>({});
  // planNumbers: coverageType → sorted list of plan numbers that exist
  const [planNumbers, setPlanNumbers] = useState<Record<string, number[]>>({});

  // Composite key for draft/existingIds maps
  const dk = (ct: string, num: number) => `${ct}:${num}`;

  const [visibleRolesByCt, setVisibleRolesByCt] = useState<Record<string, Role[]>>({});

  // Carrier logo lookup
  const { getLogoUrl, getCanonicalCarrierName } = useCarrierLogos();

  // Employer contribution per plan group key → { type, value }
  const [contributions, setContributions] = useState<Record<string, { type: "pct" | "flat"; value: number }>>({});
  const [contribModal, setContribModal] = useState<{ key: string; ct: string; label: string } | null>(null);
  const [contribDraft, setContribDraft] = useState<{ type: "pct" | "flat"; value: string }>({ type: "pct", value: "" });

  const [fullQuoteUploading, setFullQuoteUploading] = useState(false);
  const fullQuoteInputRef = useRef<HTMLInputElement>(null);
  const [renewalUploading, setRenewalUploading] = useState(false);
  const renewalInputRef = useRef<HTMLInputElement>(null);
  const [parseProgress, setParseProgress] = useState<number | null>(null);
  const [planPickerFilter, setPlanPickerFilter] = useState<{ search: string; ct: string }>({ search: "", ct: "all" });

  // Push to Sold
  const [pushToSoldOpen, setPushToSoldOpen] = useState(false);
  const [soldEmailTo, setSoldEmailTo] = useState("");
  const [soldEmailSubject, setSoldEmailSubject] = useState("");
  const [soldEmailBody, setSoldEmailBody] = useState("");
  const [soldMarkingDone, setSoldMarkingDone] = useState(false);
  const [aiRec, setAiRec] = useState<AiRecommendation | null>(null);
  const [aiRecLoading, setAiRecLoading] = useState(false);
  const [aiRecOpen, setAiRecOpen] = useState(true);
  const [aiRecAutoTried, setAiRecAutoTried] = useState(false);
  const [summaryView, setSummaryView] = useState(true);
  const [detailsKey, setDetailsKey] = useState<{ ct: string; planNum: number; role: Role } | null>(null);
  const { data: allCarrierContacts = [] } = useCarrierContacts();
  const { data: allCarrierDocs = [] } = useCarrierDocuments();

  // Plan picker (Excel aggregator import)
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerCarriers, setPickerCarriers] = useState<ImportedCarrier[]>([]);
  const [pickerParsing, setPickerParsing] = useState(false);
  const [sbcEnriching, setSbcEnriching] = useState<Set<string>>(new Set());
  const [activeCoverageTab, setActiveCoverageTab] = useState<string>("");

  // AI multi-plan picker (shown when a single carrier PDF contains multiple plan designs)
  const [aiPlanPicker, setAiPlanPicker] = useState<{
    plans: any[];
    assignments: ({ planNum: number; role: Role } | "")[];
  } | null>(null);
  // When true, applying the picker will wipe all existing drafts first (re-upload flow)
  const wipeOnApply = useRef(false);
  // Stores all parsed plans per coverage type so the user can re-open the picker
  // and switch to a different plan without re-uploading the document.
  const [cachedParsedPlans, setCachedParsedPlans] = useState<Record<string, any[]>>({});
  const excelInputRef = useRef<HTMLInputElement>(null);

  const allEmptyRoles = () =>
    Object.fromEntries(ALL_ROLES.map(r => [r.value, emptyDraft()])) as Record<string, PlanDraft>;

  useEffect(() => {
    quotesApi.get(quoteId).then(data => {
      setAnalysis(data);
      setBrokerName(data.brokerName ?? "");
      setBrokerageName(data.brokerageName ?? "");
      setAnalystName(data.analystName ?? "");

      const newDrafts: typeof drafts = {};
      const newIds: typeof existingIds = {};
      const newPlanNums: Record<string, Set<number>> = {};

      // Initialize plan 1 for every coverage type on the quote
      for (const ct of data.coverageTypes ?? []) {
        const key = dk(ct, 1);
        newDrafts[key] = allEmptyRoles();
        newIds[key] = Object.fromEntries(ALL_ROLES.map(r => [r.value, undefined]));
        newPlanNums[ct] = new Set([1]);
      }

      const usedRolesByCt: Record<string, Set<Role>> = {};
      for (const plan of data.plans ?? []) {
        const ct = plan.coverageType;
        const num = plan.planNumber ?? 1;
        const role = plan.role as Role;
        const key = dk(ct, num);
        if (!newDrafts[key]) {
          newDrafts[key] = allEmptyRoles();
          newIds[key] = Object.fromEntries(ALL_ROLES.map(r => [r.value, undefined]));
        }
        newDrafts[key][role] = planToDraft(plan);
        newIds[key][role] = plan.id;
        if (!newPlanNums[ct]) newPlanNums[ct] = new Set();
        newPlanNums[ct].add(num);
        if (!usedRolesByCt[ct]) usedRolesByCt[ct] = new Set();
        usedRolesByCt[ct].add(role);
      }

      const newPlanNumbersRecord: Record<string, number[]> = {};
      for (const ct of data.coverageTypes ?? []) {
        newPlanNumbersRecord[ct] = Array.from(newPlanNums[ct] ?? new Set([1])).sort((a, b) => a - b);
      }

      const newVisibleRolesByCt: Record<string, Role[]> = {};
      for (const ct of data.coverageTypes ?? []) {
        const ctRoles = usedRolesByCt[ct];
        if (ctRoles && ctRoles.size > 0) {
          newVisibleRolesByCt[ct] = ALL_ROLES.map(r => r.value).filter(v => ctRoles.has(v)) as Role[];
        } else {
          newVisibleRolesByCt[ct] = ["current"];
        }
      }
      setVisibleRolesByCt(newVisibleRolesByCt);

      setDrafts(newDrafts);
      setExistingIds(newIds);
      setPlanNumbers(newPlanNumbersRecord);
    }).finally(() => setLoading(false));
  }, [quoteId]);

  const updateDraft = useCallback((key: string, role: Role, draft: PlanDraft) => {
    setDrafts(prev => ({ ...prev, [key]: { ...prev[key], [role]: draft } }));
  }, []);

  const onSaved = useCallback((key: string, role: Role, plan: QuotePlan) => {
    setExistingIds(prev => ({ ...prev, [key]: { ...prev[key], [role]: plan.id } }));
    setAnalysis(prev => {
      if (!prev) return prev;
      const num = plan.planNumber ?? 1;
      const others = (prev.plans ?? []).filter(p => !(p.coverageType === plan.coverageType && p.role === role && (p.planNumber ?? 1) === num));
      return { ...prev, plans: [...others, plan] };
    });
    if (aiRec) setAiRec(null);
  }, [aiRec]);

  const onDeleted = useCallback((key: string, role: Role, ct: string, planNum: number) => {
    setDrafts(prev => ({ ...prev, [key]: { ...prev[key], [role]: emptyDraft() } }));
    setExistingIds(prev => ({ ...prev, [key]: { ...prev[key], [role]: undefined } }));
    setAnalysis(prev => {
      if (!prev) return prev;
      return { ...prev, plans: (prev.plans ?? []).filter(p => !(p.coverageType === ct && p.role === role && (p.planNumber ?? 1) === planNum)) };
    });
    if (aiRec) setAiRec(null);
  }, [aiRec]);

  const coverageTypes = analysis?.coverageTypes ?? [];
  const firstCoverage = coverageTypes[0] ?? "";

  const addCoverageType = async (ct: string) => {
    if (!analysis || coverageTypes.includes(ct)) return;
    const newTypes = [...coverageTypes, ct];
    const updated = await quotesApi.update(quoteId, { coverageTypes: newTypes });
    setAnalysis(prev => prev ? { ...prev, coverageTypes: updated.coverageTypes } : prev);
    setPlanNumbers(prev => ({ ...prev, [ct]: [1] }));
    setDrafts(prev => ({ ...prev, [dk(ct, 1)]: allEmptyRoles() }));
    setExistingIds(prev => ({ ...prev, [dk(ct, 1)]: Object.fromEntries(ALL_ROLES.map(r => [r.value, undefined])) }));
    setActiveCoverageTab(ct);
  };

  const removeCoverageType = async (ct: string) => {
    if (!analysis || ct === "medical") return;
    const newTypes = coverageTypes.filter(t => t !== ct);
    const updated = await quotesApi.update(quoteId, { coverageTypes: newTypes });
    setAnalysis(prev => {
      if (!prev) return prev;
      const filteredPlans = (prev.plans ?? []).filter(p => p.coverageType !== ct);
      return { ...prev, coverageTypes: updated.coverageTypes, plans: filteredPlans };
    });
    setDrafts(prev => {
      const next = { ...prev };
      // Remove all composite keys for this coverage type
      for (const k of Object.keys(next)) {
        if (k.startsWith(`${ct}:`)) delete next[k];
      }
      return next;
    });
    setPlanNumbers(prev => { const n = { ...prev }; delete n[ct]; return n; });
    setActiveCoverageTab(newTypes[0] ?? "");
  };

  const addMedicalPlan = (ct: string) => {
    setPlanNumbers(prev => {
      const existing = prev[ct] ?? [1];
      const next = Math.max(...existing) + 1;
      const nums = [...existing, next];
      setDrafts(d => ({ ...d, [dk(ct, next)]: allEmptyRoles() }));
      setExistingIds(e => ({ ...e, [dk(ct, next)]: Object.fromEntries(ALL_ROLES.map(r => [r.value, undefined])) }));
      return { ...prev, [ct]: nums };
    });
  };

  const removeMedicalPlan = (ct: string, planNum: number) => {
    if (planNum === 1) return;
    const key = dk(ct, planNum);
    const planDrafts = drafts[key] ?? {};
    const hasData = Object.values(planDrafts).some(d => d.carrier);
    if (hasData && !confirm(`Remove Medical Plan ${planNum}? Any unsaved data will be lost.`)) return;
    setPlanNumbers(prev => ({ ...prev, [ct]: (prev[ct] ?? [1]).filter(n => n !== planNum) }));
    setDrafts(prev => { const n = { ...prev }; delete n[key]; return n; });
    setExistingIds(prev => { const n = { ...prev }; delete n[key]; return n; });
  };

  const movePlan = useCallback(async (ct: string, fromPlanNum: number, fromRole: Role, toPlanNum: number, toRole: Role) => {
    const fromKey = dk(ct, fromPlanNum);
    const toKey   = dk(ct, toPlanNum);
    const fromDraft = drafts[fromKey]?.[fromRole];
    if (!fromDraft?.carrier) return;
    const fromId = existingIds[fromKey]?.[fromRole];
    const toId   = existingIds[toKey]?.[toRole];
    const targetHasData = !!(drafts[toKey]?.[toRole]?.carrier);
    if (targetHasData && !confirm(`The target slot already has a plan. Replace it?`)) return;
    // Remove old DB records so next Save creates them fresh in the correct positions
    if (fromId) quotesApi.deletePlan(quoteId, fromId).catch(() => {});
    if (toId)   quotesApi.deletePlan(quoteId, toId).catch(() => {});
    setDrafts(prev => ({
      ...prev,
      [fromKey]: { ...prev[fromKey], [fromRole]: emptyDraft() },
      [toKey]:   { ...prev[toKey],   [toRole]:   fromDraft },
    }));
    setExistingIds(prev => ({
      ...prev,
      [fromKey]: { ...prev[fromKey], [fromRole]: undefined },
      [toKey]:   { ...prev[toKey],   [toRole]:   undefined },
    }));
    setAnalysis(prev => {
      if (!prev) return prev;
      const withoutTarget = (prev.plans ?? []).filter(p =>
        !(targetHasData && p.coverageType === ct && p.role === toRole && (p.planNumber ?? 1) === toPlanNum)
      );
      const moved = withoutTarget.map(p =>
        p.coverageType === ct && p.role === fromRole && (p.planNumber ?? 1) === fromPlanNum
          ? { ...p, role: toRole, planNumber: toPlanNum }
          : p
      );
      return { ...prev, plans: moved };
    });
    setVisibleRolesByCt(prev => {
      const existing = prev[ct] ?? ["current"];
      if (existing.includes(toRole)) return prev;
      const ordered = ALL_ROLES.map(r => r.value).filter(r => existing.includes(r) || r === toRole) as Role[];
      return { ...prev, [ct]: ordered };
    });
    toast({ title: "Plan moved", description: `Moved to Plan ${toPlanNum} · ${ALL_ROLES.find(r => r.value === toRole)?.label ?? toRole}` });
  }, [drafts, existingIds, quoteId, toast]);

  // Convert an ImportedPlan → PlanDraft for the given coverage type
  const importedPlanToDraft = useCallback((plan: ImportedPlan, enrollment: ImportedCarrier["enrollment"]): PlanDraft => {
    const isHDHP = /hdhp|hsa/i.test(plan.planType);
    return {
      carrier: plan.carrier,
      planType: normalizePlanType(plan.planType),
      rateGuarantee: "",
      planData: {
        ...(plan.planName ? { planName: plan.planName } : {}),
        fundingType: "Fully Insured",
        deductibleType: "Embedded",
        network: "",
        deductibleIndivIN: plan.deductibleIndivIN,
        deductibleFamilyIN: plan.deductibleFamilyIN,
        deductibleIndivOON: "",
        deductibleFamilyOON: "",
        coinsuranceIN: plan.coinsuranceIN,
        coinsuranceOON: plan.coinsuranceOON,
        oopMaxIndivIN: plan.oopMaxIndivIN,
        oopMaxFamilyIN: plan.oopMaxFamilyIN,
        oopMaxIndivOON: "",
        oopMaxFamilyOON: "",
        pcpCopay: plan.pcp,
        specialistCopay: plan.spec,
        urgentCareCopay: "",
        erCopay: "",
        preventiveCare: "Covered 100%",
        rxTier1: plan.rxTier1,
        rxTier2: plan.rxTier2,
        rxTier3: plan.rxTier3,
        rxTier4: plan.rxTier4,
        hsaEligible: isHDHP ? "Yes" : "No",
      },
      tiers: {
        single:   { count: String(parseEnrollmentCount(enrollment.eo)), currentRate: "", renewalRate: "", proposedRate: plan.eoRate != null ? String(plan.eoRate) : "" },
        eeSpouse: { count: String(parseEnrollmentCount(enrollment.es)), currentRate: "", renewalRate: "", proposedRate: plan.esRate != null ? String(plan.esRate) : "" },
        eeChild:  { count: String(parseEnrollmentCount(enrollment.ec)), currentRate: "", renewalRate: "", proposedRate: plan.ecRate != null ? String(plan.ecRate) : "" },
        family:   { count: String(parseEnrollmentCount(enrollment.ef)), currentRate: "", renewalRate: "", proposedRate: plan.efRate != null ? String(plan.efRate) : "" },
      },
    };
  }, []);

  const handleExcelFile = useCallback(async (file: File) => {
    setPickerParsing(true);
    try {
      const result = await parseAggregatorExcel(file);
      if (result.carriers.length === 0) {
        alert("No plan data found in this file. Make sure you are uploading a quoting aggregator Excel with carrier sheets.");
        return;
      }
      setPickerCarriers(result.carriers);
      setPickerOpen(true);
    } catch (e) {
      alert("Could not read this Excel file. Please check the format and try again.");
    } finally {
      setPickerParsing(false);
    }
  }, []);

  // ── Push to Sold ──────────────────────────────────────────────────────────────
  function openPushToSold() {
    if (!analysis) return;

    // Prefer explicitly-selected plans; fall back to all non-empty plans
    const allPlanRows: { coverageType: string; role: string; carrier: string; planType: string; proposedMonthly: number; isSelected: boolean }[] = [];
    for (const [key, roleDrafts] of Object.entries(drafts)) {
      const [coverageType] = key.split(":");
      for (const [role, draft] of Object.entries(roleDrafts)) {
        if (!draft.carrier) continue;
        const proposed = Object.values(draft.tiers).reduce((sum, t) => {
          const count = parseFloat(t.count || "0") || 0;
          const rate = parseFloat(t.proposedRate || "0") || 0;
          return sum + count * rate;
        }, 0);
        allPlanRows.push({ coverageType, role, carrier: draft.carrier, planType: draft.planType || "", proposedMonthly: proposed, isSelected: draft.isSelected ?? false });
      }
    }
    const selectedRows = allPlanRows.filter(p => p.isSelected);
    const planRows = selectedRows.length > 0 ? selectedRows : allPlanRows;

    // Unique carriers for matching enrollment docs
    const carriers = [...new Set(planRows.map(p => p.carrier.trim().toLowerCase()))];

    // Enrollment docs — forms the broker needs to complete and submit
    const enrollmentDocs = allCarrierDocs.filter(d =>
      carriers.some(name => d.carrierName.toLowerCase().includes(name) || name.includes(d.carrierName.toLowerCase())) &&
      ["enrollment_form", "underwriting_guidelines", "producer_guide"].includes(d.category)
    );

    // Group by coverage type for email
    const plansByType: Record<string, typeof planRows> = {};
    for (const p of planRows) {
      if (!plansByType[p.coverageType]) plansByType[p.coverageType] = [];
      plansByType[p.coverageType].push(p);
    }

    const ctLabel = (ct: string) => COVERAGE_TYPES.find(c => c.value === ct)?.label ?? (ct.charAt(0).toUpperCase() + ct.slice(1));

    const planLines = Object.entries(plansByType).map(([ct, plans]) => {
      const lines = plans.map(p =>
        `  • ${p.carrier}${p.planType ? ` (${p.planType})` : ""}${p.proposedMonthly > 0 ? ` — $${p.proposedMonthly.toLocaleString("en-US", { maximumFractionDigits: 0 })}/mo` : ""}`
      );
      return `${ctLabel(ct)}:\n${lines.join("\n")}`;
    }).join("\n\n");

    const totalMonthly = planRows.reduce((s, p) => s + p.proposedMonthly, 0);
    const totalLine = totalMonthly > 0
      ? `\nTotal Monthly Premium: $${totalMonthly.toLocaleString("en-US", { maximumFractionDigits: 0 })}/mo ($${(totalMonthly * 12).toLocaleString("en-US", { maximumFractionDigits: 0 })}/yr)\n`
      : "";

    const docLines = enrollmentDocs.length > 0
      ? `\nEnrollment Documents to Submit:\n${enrollmentDocs.map(d => `  • ${d.title} (${d.carrierName})`).join("\n")}\n`
      : "";

    const effectiveStr = analysis.effectiveDate
      ? new Date(analysis.effectiveDate).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
      : "TBD";

    const subject = `Sold — ${analysis.groupName} — Effective ${effectiveStr}`;

    const body = `Congratulations on closing ${analysis.groupName}!

Here is a summary of the coverage sold, effective ${effectiveStr}:

${planLines}
${totalLine}${docLines}${enrollmentDocs.length > 0 ? "Please complete and submit the enrollment forms above to each respective carrier to finalize coverage.\n\n" : ""}Thank you for your continued dedication to ${analysis.groupName}. This is a great win!

${analysis.brokerName ?? user?.fullName ?? ""}${analysis.brokerageName ? `\n${analysis.brokerageName}` : ""}`;

    const brokerEmail = user?.primaryEmailAddress?.emailAddress ?? "";
    setSoldEmailTo(brokerEmail);
    setSoldEmailSubject(subject);
    setSoldEmailBody(body);
    setSoldMarkingDone(false);
    setPushToSoldOpen(true);
  }

  async function handleMarkSold() {
    if (!analysis) return;
    setSoldMarkingDone(true);
    try {
      await quotesApi.update(analysis.id, { status: "sold" });
      setAnalysis(prev => prev ? { ...prev, status: "sold" } : prev);
    } catch {
      // Non-blocking — still open the email
    }
    // Graph API: replace mailto with toGraphBody(soldEmailBody) — Red Hat Display 11pt HTML email
    const mailto = `mailto:${encodeURIComponent(soldEmailTo)}?subject=${encodeURIComponent(soldEmailSubject)}&body=${encodeURIComponent(soldEmailBody)}`;
    window.location.href = mailto;
    toast({ title: "Marked as Sold", description: "Email drafted and opened in Outlook." });
    setPushToSoldOpen(false);
  }

  function buildCachedPickerAssignments(cached: any[]): ({ planNum: number; role: Role } | "")[] {
    const altRoles: Role[] = ["alternative1", "alternative2", "alternative3", "alternative4", "alternative5"];
    const allCurrentRenewal = cached.every((p: any) =>
      Object.values(p.tiers ?? {}).some((t: any) => t?.currentRate != null || t?.renewalRate != null)
    );
    if (allCurrentRenewal) {
      const byCt: Record<string, number> = {};
      return cached.map((p: any) => {
        const planCt = p.coverageType ?? "medical";
        byCt[planCt] = (byCt[planCt] ?? 0) + 1;
        return { planNum: byCt[planCt], role: "current" as Role };
      });
    }
    const carrierCtRoleIdx: Record<string, number> = {};
    const carrierCtPlanNum: Record<string, number> = {};
    let nextAltIdx = 0;
    return cached.map((p: any) => {
      const carrier = (p.carrier ?? "").toLowerCase().trim();
      const planCt = p.coverageType ?? "medical";
      const ccKey = `${planCt}::${carrier}`;
      if (carrier && carrierCtRoleIdx[ccKey] !== undefined) {
        carrierCtPlanNum[ccKey] += 1;
        return { planNum: carrierCtPlanNum[ccKey], role: altRoles[carrierCtRoleIdx[ccKey]] };
      }
      const altIdx = nextAltIdx++;
      if (carrier) {
        carrierCtRoleIdx[ccKey] = altIdx;
        carrierCtPlanNum[ccKey] = 1;
      }
      return altIdx < altRoles.length
        ? { planNum: 1, role: altRoles[altIdx] }
        : ("" as const);
    });
  }

  const handleMultipleParsed = useCallback(async (plans: any[]) => {
    const ct = activeCoverageTab || coverageTypes[0] || "";
    if (!ct || plans.length === 0) return;

    const allPlans = plans.map(p => ({ ...p, coverageType: p.coverageType ?? ct }));

    const validTypes: string[] = COVERAGE_TYPES.map(c => c.value);
    const filteredPlans = allPlans.filter(p => validTypes.includes(p.coverageType));
    if (filteredPlans.length === 0) return;

    const foundTypes = [...new Set(filteredPlans.map(p => p.coverageType))];
    const missingTypes = foundTypes.filter(t => !coverageTypes.includes(t));
    if (missingTypes.length > 0) {
      try {
        const newCoverageTypes = [...coverageTypes, ...missingTypes];
        const updated = await quotesApi.update(quoteId, { coverageTypes: newCoverageTypes });
        setAnalysis(prev => prev ? { ...prev, coverageTypes: updated.coverageTypes } : prev);
        for (const mct of missingTypes) {
          setPlanNumbers(prev => ({ ...prev, [mct]: [1] }));
          setExistingIds(prev => ({ ...prev, [dk(mct, 1)]: Object.fromEntries(ALL_ROLES.map(r => [r.value, undefined])) }));
        }
      } catch { /* non-blocking */ }
    }

    // Check whether the analysis already has plans entered (e.g. the in-force UHC plans).
    // This must be known BEFORE sorting — competitor proposed plans preserve document order
    // so planNum sequence matches how the carrier lists their own options.
    const hasExistingPlans = Object.values(drafts).some(rd =>
      Object.values(rd).some((d: any) => d?.carrier?.trim())
    );

    const allCurrentRenewal = filteredPlans.every((p: any) =>
      Object.values(p.tiers ?? {}).some((t: any) => t?.currentRate != null || t?.renewalRate != null)
    );

    // For competitor/proposed uploads (hasExistingPlans && !allCurrentRenewal) keep the
    // natural document order so multi-plan carriers land in the correct planNum slots.
    // For first-upload current/renewal docs, sort ascending by rate so the cheapest plan
    // becomes plan 1 (matching how UHC renewal docs list their lowest-tier plan first).
    const sorted = (hasExistingPlans && !allCurrentRenewal)
      ? [...filteredPlans]
      : [...filteredPlans].sort((a, b) => {
          const getRate = (p: any) => {
            const r = p.tiers?.single?.currentRate ?? p.tiers?.single?.renewalRate ?? p.tiers?.single?.proposedRate;
            return r != null ? parseFloat(String(r)) : null;
          };
          const rA = getRate(a), rB = getRate(b);
          if (rA != null && rB != null && !isNaN(rA) && !isNaN(rB)) return rA - rB;
          const parseDed = (p: any) => {
            const d = p.planData?.deductibleIndivIN;
            return d ? parseFloat(String(d).replace(/[^0-9.]/g, "")) : NaN;
          };
          const dA = parseDed(a), dB = parseDed(b);
          if (!isNaN(dA) && !isNaN(dB)) return dB - dA;
          return 0;
        });

    const assignments: ({ planNum: number; role: Role } | "")[] = sorted.map(() => "");
    const altRoles: Role[] = ["alternative1", "alternative2", "alternative3", "alternative4", "alternative5"];

    if (hasExistingPlans && allCurrentRenewal) {
      // Renewal/replacement docs uploaded alongside existing plans — keep same alt role
      // for the same carrier+ct, increment planNum per additional plan.
      const ctAltCount: Record<string, number> = {};
      const carrierCtRole: Record<string, number> = {};
      const carrierCtPlanNum: Record<string, number> = {};
      sorted.forEach((p, i) => {
        const planCt = p.coverageType;
        const carrier = (p.carrier ?? "").toLowerCase().trim();
        const ccKey = `${planCt}::${carrier}`;
        if (carrier && carrierCtRole[ccKey] !== undefined) {
          carrierCtPlanNum[ccKey] += 1;
          assignments[i] = { planNum: carrierCtPlanNum[ccKey], role: altRoles[carrierCtRole[ccKey]] };
        } else {
          const altIdx = ctAltCount[planCt] ?? 0;
          ctAltCount[planCt] = altIdx + 1;
          if (carrier) {
            carrierCtRole[ccKey] = altIdx;
            carrierCtPlanNum[ccKey] = 1;
          }
          assignments[i] = { planNum: 1, role: altRoles[altIdx % altRoles.length] };
        }
      });
    } else if (hasExistingPlans) {
      // Competitor proposed-only plans: find which alt roles are already occupied in
      // existing drafts, then assign each new carrier to the next free alt slot.
      // Plans are in natural document order, so same-carrier multi-plan groups land in
      // the right planNum slots (e.g. Active PPO → planNum=1, Passive MAC → planNum=2).
      const occupiedAltByCt: Record<string, Set<Role>> = {};
      for (const [draftKey, roleMap] of Object.entries(drafts)) {
        const draftCt = draftKey.split(":")[0];
        for (const [role, d] of Object.entries(roleMap as Record<string, any>)) {
          if ((d as any)?.carrier?.trim() && role !== "current") {
            if (!occupiedAltByCt[draftCt]) occupiedAltByCt[draftCt] = new Set();
            occupiedAltByCt[draftCt].add(role as Role);
          }
        }
      }
      const ctNextAltIdx: Record<string, number> = {};
      const carrierCtRoleIdx: Record<string, number> = {};
      const carrierCtPlanNum: Record<string, number> = {};
      sorted.forEach((p, i) => {
        const planCt = p.coverageType;
        const carrier = (p.carrier ?? "").toLowerCase().trim();
        const ccKey = `${planCt}::${carrier}`;
        if (carrier && carrierCtRoleIdx[ccKey] !== undefined) {
          // Same carrier, same ct → keep same alt role, increment planNum
          carrierCtPlanNum[ccKey] += 1;
          assignments[i] = { planNum: carrierCtPlanNum[ccKey], role: altRoles[carrierCtRoleIdx[ccKey]] };
        } else {
          // New carrier — find the first alt role not yet occupied for this ct
          let altIdx = ctNextAltIdx[planCt] ?? 0;
          const occupied = occupiedAltByCt[planCt] ?? new Set<Role>();
          while (altIdx < altRoles.length && occupied.has(altRoles[altIdx])) altIdx++;
          ctNextAltIdx[planCt] = altIdx + 1;
          if (carrier) {
            carrierCtRoleIdx[ccKey] = altIdx;
            carrierCtPlanNum[ccKey] = 1;
          }
          assignments[i] = { planNum: 1, role: altRoles[altIdx % altRoles.length] };
        }
      });
    } else if (allCurrentRenewal) {
      // First upload — all current/renewal plans. Assign by ct order → planNum 1, 2, …
      const byCt: Record<string, number> = {};
      sorted.forEach((p, i) => {
        const planCt = p.coverageType;
        byCt[planCt] = (byCt[planCt] ?? 0) + 1;
        assignments[i] = { planNum: byCt[planCt], role: "current" as Role };
      });
    }

    for (const planCt of [...new Set(sorted.map(p => p.coverageType))]) {
      const ctPlans = sorted.filter(p => p.coverageType === planCt);
      setCachedParsedPlans(prev => ({ ...prev, [planCt]: ctPlans }));
    }
    setAiPlanPicker({ plans: sorted, assignments });
  }, [activeCoverageTab, coverageTypes, quoteId, drafts]);

  // Auto-load (or generate) the AI recommendation so the hero appears as soon
  // as a quote with plans is opened — no extra click required.
  useEffect(() => {
    if (!analysis || aiRecAutoTried || aiRec || aiRecLoading) return;
    const hasPlans = Object.values(drafts).some(rd =>
      Object.values(rd).some(d => d?.carrier?.trim())
    );
    if (!hasPlans) return;
    // Need at least 2 distinct carriers across drafts for a meaningful comparison
    const carriers = new Set<string>();
    for (const rd of Object.values(drafts)) {
      for (const d of Object.values(rd)) {
        const c = d?.carrier?.trim().toLowerCase();
        if (c) carriers.add(c);
      }
    }
    setAiRecAutoTried(true);
    setAiRecOpen(true);
    (async () => {
      try {
        const cached = await quotesApi.getAiRecommendation(quoteId);
        if (cached) { setAiRec(cached); return; }
      } catch {}
      if (carriers.size < 2) return; // nothing to recommend against
      setAiRecLoading(true);
      try {
        const rec = await quotesApi.generateAiRecommendation(quoteId);
        setAiRec(rec);
      } catch {} finally { setAiRecLoading(false); }
    })();
  }, [analysis, drafts, aiRec, aiRecLoading, aiRecAutoTried, quoteId]);

  const handleAiRecommendation = useCallback(async () => {
    if (!analysis) return;
    if (aiRec && !aiRecOpen) {
      setAiRecOpen(true);
      return;
    }
    setAiRecLoading(true);
    setAiRecOpen(true);
    try {
      const cached = await quotesApi.getAiRecommendation(quoteId);
      if (cached) {
        setAiRec(cached);
        setAiRecLoading(false);
        return;
      }
    } catch {}
    try {
      const rec = await quotesApi.generateAiRecommendation(quoteId);
      setAiRec(rec);
    } catch (err: any) {
      toast({ title: "AI Recommendation failed", description: err.message, variant: "destructive" });
    } finally {
      setAiRecLoading(false);
    }
  }, [analysis, quoteId, toast, aiRec, aiRecOpen]);

  const handleRegenerateAiRec = useCallback(async () => {
    if (!analysis) return;
    setAiRecLoading(true);
    try {
      const rec = await quotesApi.generateAiRecommendation(quoteId);
      setAiRec(rec);
    } catch (err: any) {
      toast({ title: "AI Recommendation failed", description: err.message, variant: "destructive" });
    } finally {
      setAiRecLoading(false);
    }
  }, [analysis, quoteId, toast]);

  // ── Upload a full combined ancillary quote PDF/Excel and spread across all sections ──
  // Shared grouping + coverage-type registration helper used by both upload flows
  const processPlansIntoPicker = useCallback(async (
    allPlans: any[],
    makeAssignments: (plans: any[]) => ({ planNum: number; role: Role } | "")[],
    label: string
  ) => {
    if (allPlans.length === 0) {
      toast({ title: "No plans found", description: `Could not extract plan data from this ${label}.`, variant: "destructive" });
      return;
    }
    const rawGrouped: Record<string, any[]> = {};
    for (const plan of allPlans) {
      const ct = plan.coverageType;
      if (!ct || ct === "other") continue;
      if (!rawGrouped[ct]) rawGrouped[ct] = [];
      rawGrouped[ct].push(plan);
    }
    const CLASS_VARIANT_TYPES = new Set(["life", "vol_life"]);
    const grouped: Record<string, any[]> = {};
    for (const [ct, plans] of Object.entries(rawGrouped)) {
      if (plans.length <= 1 || !CLASS_VARIANT_TYPES.has(ct)) { grouped[ct] = plans; continue; }
      const byCarrier: Record<string, any[]> = {};
      for (const plan of plans) {
        const key = getCanonicalCarrierName(plan.carrier ?? "Unknown");
        if (!byCarrier[key]) byCarrier[key] = [];
        byCarrier[key].push(plan);
      }
      grouped[ct] = Object.values(byCarrier).map(carrierPlans => {
        if (carrierPlans.length === 1) return carrierPlans[0];
        const classNames = carrierPlans
          .map(p => (p.planName ?? "").split(/\s[-—]\s/).pop()?.trim() ?? "")
          .filter(Boolean).join(" / ");
        return { ...carrierPlans[0], planName: classNames ? `${getCanonicalCarrierName(carrierPlans[0].carrier)} — ${classNames}` : carrierPlans[0].planName };
      });
    }
    const foundTypes = Object.keys(grouped);
    if (foundTypes.length === 0) {
      toast({ title: "No recognizable coverage types", description: `The ${label} did not contain identifiable plan data.`, variant: "destructive" });
      return;
    }
    const validTypes: string[] = COVERAGE_TYPES.map(c => c.value);
    const missingTypes = foundTypes.filter(t => !coverageTypes.includes(t) && validTypes.includes(t));
    if (missingTypes.length > 0) {
      const updated = await quotesApi.update(quoteId, { coverageTypes: [...coverageTypes, ...missingTypes] });
      setAnalysis(prev => prev ? { ...prev, coverageTypes: updated.coverageTypes } : prev);
      for (const ct of missingTypes) {
        setPlanNumbers(prev => ({ ...prev, [ct]: [1] }));
        setExistingIds(prev => ({ ...prev, [dk(ct, 1)]: Object.fromEntries(ALL_ROLES.map(r => [r.value, undefined])) }));
      }
    }
    const allPickerPlans: any[] = [];
    for (const [ct, plans] of Object.entries(grouped)) {
      for (const plan of plans) allPickerPlans.push({ ...plan, coverageType: ct });
    }
    const assignments = makeAssignments(allPickerPlans);
    const primaryCt = foundTypes.includes("medical") ? "medical" : foundTypes[0];
    setAiPlanPicker({ plans: allPickerPlans, assignments });
    setActiveCoverageTab(primaryCt);
    setPlanPickerFilter({ search: "", ct: "all" });
  }, [coverageTypes, quoteId, toast, getCanonicalCarrierName]);

  // Upload Renewal — Excel or PDF. Auto-assigns parsed plans to Current slot and shows the picker pre-filled.
  const handleRenewalUpload = useCallback(async (files: FileList) => {
    if (!files.length || !analysis) return;
    const excelFiles = Array.from(files).filter(f => /\.(xlsx|xlsm|xls)$/i.test(f.name));
    const pdfFiles   = Array.from(files).filter(f => /\.(pdf|png|jpe?g|gif|webp)$/i.test(f.name));
    if (!excelFiles.length && !pdfFiles.length) return;
    setRenewalUploading(true);
    try {
      let allPlans: any[] = [];
      for (const xlFile of excelFiles) {
        try {
          const ancillary = await parseAncillaryAnalysisExcel(xlFile);
          if (ancillary.isAncillaryFormat && ancillary.plans.length > 0) {
            allPlans.push(...ancillary.plans.map(p => ({
              coverageType: p.coverageType, carrier: p.carrier, planName: p.planName,
              planType: "", rateGuarantee: p.rateGuarantee || undefined,
              tiers: p.tiers, planData: p.planData, _isCurrentRenewal: p.isCurrentRenewal,
            })));
            continue;
          }
        } catch { /* fall through */ }
        try {
          const agg = await parseAggregatorExcel(xlFile);
          for (const carrier of agg.carriers) {
            for (const plan of carrier.plans) {
              allPlans.push({
                coverageType: "medical", carrier: plan.carrier || carrier.name,
                planName: plan.planName, planType: plan.planType,
                tiers: {
                  single:   { count: String(carrier.enrollment.eo || ""), proposedRate: plan.eoRate != null ? String(plan.eoRate) : "" },
                  eeSpouse: { count: String(carrier.enrollment.es || ""), proposedRate: plan.esRate != null ? String(plan.esRate) : "" },
                  eeChild:  { count: String(carrier.enrollment.ec || ""), proposedRate: plan.ecRate != null ? String(plan.ecRate) : "" },
                  family:   { count: String(carrier.enrollment.ef || ""), proposedRate: plan.efRate != null ? String(plan.efRate) : "" },
                },
                planData: {
                  deductibleIndivIN: plan.deductibleIndivIN, deductibleFamilyIN: plan.deductibleFamilyIN,
                  coinsuranceIN: plan.coinsuranceIN, oopMaxIndivIN: plan.oopMaxIndivIN, oopMaxFamilyIN: plan.oopMaxFamilyIN,
                  rxTier1: plan.rxTier1, rxTier2: plan.rxTier2, rxTier3: plan.rxTier3, rxTier4: plan.rxTier4,
                  pcpCopay: plan.pcp, specialistCopay: plan.spec,
                },
                _isCurrentRenewal: true,
              });
            }
          }
        } catch { /* ignore */ }
      }
      // PDF renewal letters — AI-parsed, same as quotes upload but forced to Current slot
      for (const f of pdfFiles) {
        try {
          const plans = await quotesApi.parseDocumentStream(f, undefined, (count) => setParseProgress(count));
          if (plans?.length) {
            allPlans.push(...plans.map((p: any) => ({ ...p, _isCurrentRenewal: true })));
          }
          setParseProgress(null);
        } catch { /* ignore */ }
      }
      const noCurrentCoverage = !!analysis?.noCurrentCarrier;
      const ALT_ROLES: Role[] = ["alternative1", "alternative2", "alternative3", "alternative4", "alternative5"];
      await processPlansIntoPicker(allPlans, (plans) => {
        const assignments: ({ planNum: number; role: Role } | "")[] = plans.map(() => "");
        if (!noCurrentCoverage) {
          const currentPlanNumByCt: Record<string, number> = {};
          const altCountByCt: Record<string, number> = {};
          plans.forEach((p: any, i: number) => {
            const ct = p.coverageType as string;
            if (p._isCurrentRenewal) {
              currentPlanNumByCt[ct] = (currentPlanNumByCt[ct] ?? 0) + 1;
              assignments[i] = { planNum: currentPlanNumByCt[ct], role: "current" as Role };
            } else {
              altCountByCt[ct] = (altCountByCt[ct] ?? 0) + 1;
              assignments[i] = { planNum: 1, role: ALT_ROLES[Math.min(altCountByCt[ct] - 1, ALT_ROLES.length - 1)] };
            }
          });
        }
        return assignments;
      }, "spreadsheet");
    } catch {
      toast({ title: "Parse failed", description: "Could not read the spreadsheet. Please try again.", variant: "destructive" });
    } finally {
      setRenewalUploading(false);
    }
  }, [analysis, processPlansIntoPicker, toast]);

  // Upload Quotes — carrier PDFs. Streams AI parse. Opens picker with NO pre-assignments.
  const handleQuotesUpload = useCallback(async (files: FileList) => {
    if (!files.length || !analysis) return;
    setFullQuoteUploading(true);
    setParseProgress(null);
    try {
      let allPlans: any[] = [];
      const excelFiles = Array.from(files).filter(f => /\.(xlsx|xlsm|xls)$/i.test(f.name));
      const nonExcelFiles = Array.from(files).filter(f => !/\.(xlsx|xlsm|xls)$/i.test(f.name));

      for (const xlFile of excelFiles) {
        try {
          const agg = await parseAggregatorExcel(xlFile);
          for (const carrier of agg.carriers) {
            for (const plan of carrier.plans) {
              allPlans.push({
                coverageType: "medical", carrier: plan.carrier || carrier.name,
                planName: plan.planName, planType: plan.planType,
                tiers: {
                  single:   { count: String(carrier.enrollment.eo || ""), proposedRate: plan.eoRate != null ? String(plan.eoRate) : "" },
                  eeSpouse: { count: String(carrier.enrollment.es || ""), proposedRate: plan.esRate != null ? String(plan.esRate) : "" },
                  eeChild:  { count: String(carrier.enrollment.ec || ""), proposedRate: plan.ecRate != null ? String(plan.ecRate) : "" },
                  family:   { count: String(carrier.enrollment.ef || ""), proposedRate: plan.efRate != null ? String(plan.efRate) : "" },
                },
                planData: {
                  deductibleIndivIN: plan.deductibleIndivIN, deductibleFamilyIN: plan.deductibleFamilyIN,
                  coinsuranceIN: plan.coinsuranceIN, oopMaxIndivIN: plan.oopMaxIndivIN, oopMaxFamilyIN: plan.oopMaxFamilyIN,
                  rxTier1: plan.rxTier1, rxTier2: plan.rxTier2, rxTier3: plan.rxTier3, rxTier4: plan.rxTier4,
                  pcpCopay: plan.pcp, specialistCopay: plan.spec,
                },
              });
            }
          }
        } catch { /* ignore */ }
      }

      for (const f of nonExcelFiles) {
        try {
          const plans = await quotesApi.parseDocumentStream(f, undefined, (count) => setParseProgress(count));
          allPlans.push(...(plans ?? []));
          setParseProgress(null);
        } catch { /* ignore */ }
      }

      // Merge current/renewal split pairs
      const mergeCRPairs = (plans: any[]): any[] => {
        const norm = (s: string) => String(s ?? "")
          .replace(/\s*[-–—]\s*(current|in[- ]force|renewal|proposed)\s*$/i, "")
          .replace(/\s*(current|renewal)\s*(?:plan|rates?)?/gi, "")
          .replace(/\s+/g, " ").trim().toLowerCase();
        const has = (p: any, k: "currentRate" | "renewalRate") =>
          Object.values(p.tiers ?? {}).some((t: any) => t?.[k] != null && t[k] !== "");
        const used = new Set<number>();
        const out: any[] = [];
        plans.forEach((p, i) => {
          if (used.has(i)) return;
          if (!has(p, "currentRate") || has(p, "renewalRate")) { used.add(i); out.push(p); return; }
          const pKey = `${p.coverageType}||${String(p.carrier ?? "").toLowerCase().trim()}`;
          const pN = norm(p.planName ?? "");
          const qi = plans.findIndex((q, qi) => {
            if (used.has(qi) || qi === i) return false;
            if (has(q, "currentRate") || !has(q, "renewalRate")) return false;
            if (`${q.coverageType}||${String(q.carrier ?? "").toLowerCase().trim()}` !== pKey) return false;
            const qN = norm(q.planName ?? "");
            return qN === pN || qN === "" || pN === "";
          });
          if (qi !== -1) {
            const rp = plans[qi]; used.add(i); used.add(qi);
            const mt: any = {};
            for (const tk of new Set([...Object.keys(p.tiers ?? {}), ...Object.keys(rp.tiers ?? {})])) {
              mt[tk] = { ...(p.tiers?.[tk] ?? {}), ...(rp.tiers?.[tk] ?? {}) };
              if (p.tiers?.[tk]?.currentRate != null) mt[tk].currentRate = p.tiers[tk].currentRate;
              if (rp.tiers?.[tk]?.renewalRate != null) mt[tk].renewalRate = rp.tiers[tk].renewalRate;
            }
            out.push({ ...p, tiers: mt });
          } else { used.add(i); out.push(p); }
        });
        return out;
      };

      if (!allPlans.some((p: any) => "_isCurrentRenewal" in p)) allPlans = mergeCRPairs(allPlans);

      // No auto-assignment — broker picks each plan manually
      await processPlansIntoPicker(allPlans, (plans) => plans.map(() => ""), "document");
    } catch {
      toast({ title: "Parse failed", description: "Could not read the document. Please try again.", variant: "destructive" });
    } finally {
      setFullQuoteUploading(false);
      setParseProgress(null);
    }
  }, [analysis, processPlansIntoPicker, toast]);

  // Apply selections from the AI plan picker modal
  const applyAiPlanPicker = useCallback(() => {
    if (!aiPlanPicker) return;
    const { plans, assignments } = aiPlanPicker;

    // Re-upload flow: wipe all existing drafts and plan numbers first
    if (wipeOnApply.current) {
      wipeOnApply.current = false;
      setDrafts({});
      setPlanNumbers(prev => Object.fromEntries(Object.keys(prev).map(ct => [ct, [1]])));
      setExistingIds(prev => Object.fromEntries(Object.keys(prev).map(k => [k, Object.fromEntries(ALL_ROLES.map(r => [r.value, undefined]))])));
    }

    const neededNumsByCt: Record<string, Set<number>> = {};
    plans.forEach((data: any, i: number) => {
      const asgn = assignments[i];
      if (!asgn || typeof asgn !== "object") return;
      const planCt = data.coverageType;
      if (!neededNumsByCt[planCt]) neededNumsByCt[planCt] = new Set();
      neededNumsByCt[planCt].add(asgn.planNum);
    });

    setPlanNumbers(prev => {
      const next = { ...prev };
      for (const [planCt, nums] of Object.entries(neededNumsByCt)) {
        const existing = new Set(next[planCt] ?? [1]);
        nums.forEach(n => existing.add(n));
        next[planCt] = Array.from(existing).sort((a, b) => a - b);
      }
      return next;
    });

    setDrafts(prev => {
      const next = { ...prev };
      plans.forEach((data: any, i: number) => {
        const asgn = assignments[i];
        if (!asgn || typeof asgn !== "object") return;
        const { planNum, role } = asgn;
        const planCt = data.coverageType;
        const key = dk(planCt, planNum);
        const ctDrafts = { ...(next[key] ?? allEmptyRoles()) };
        const base = { ...ctDrafts[role] };
        if (data.carrier) base.carrier = getCanonicalCarrierName(data.carrier);
        if (data.planType) base.planType = normalizePlanType(data.planType);
        if (data.rateGuarantee) base.rateGuarantee = data.rateGuarantee;
        if (data.planData) {
          base.planData = { ...base.planData };
          for (const [k, v] of Object.entries(data.planData)) {
            if (v != null) base.planData[k] = String(v);
          }
        }
        if (data.planName) base.planData = { ...(base.planData ?? {}), planName: data.planName };
        if (planCt === "medical" && !base.planData?.fundingType) {
          base.planData = { ...(base.planData ?? {}), fundingType: "Fully Insured" };
        }
        if (data.tiers) {
          base.tiers = { ...base.tiers };
          const currentDraft = ctDrafts["current"];
          for (const [tKey, t] of Object.entries(data.tiers as any)) {
            if (!base.tiers[tKey]) base.tiers[tKey] = { count: "", currentRate: "", renewalRate: "", proposedRate: "" };
            const tier = t as any;
            if (tier.count != null) {
              base.tiers[tKey].count = String(tier.count);
            } else if (role !== "current" && currentDraft?.tiers?.[tKey]?.count) {
              base.tiers[tKey].count = currentDraft.tiers[tKey].count;
            }
            if (role === "current") {
              if (tier.currentRate != null) base.tiers[tKey].currentRate = String(tier.currentRate);
              if (tier.renewalRate != null) base.tiers[tKey].renewalRate = String(tier.renewalRate);
              if (tier.proposedRate != null) base.tiers[tKey].proposedRate = String(tier.proposedRate);
            } else {
              const rate = tier.proposedRate ?? tier.renewalRate ?? tier.currentRate;
              if (rate != null) base.tiers[tKey].proposedRate = String(rate);
            }
            // Copy volume/payroll fields for life/std/ltd (ancillary imports)
            if (tier.lifeVolume != null && tier.lifeVolume !== "") (base.tiers[tKey] as any).lifeVolume = String(tier.lifeVolume);
            if (tier.weeklyBenefitVolume != null && tier.weeklyBenefitVolume !== "") (base.tiers[tKey] as any).weeklyBenefitVolume = String(tier.weeklyBenefitVolume);
            if (tier.monthlyPayroll != null && tier.monthlyPayroll !== "") (base.tiers[tKey] as any).monthlyPayroll = String(tier.monthlyPayroll);
          }
        }
        ctDrafts[role] = base;
        next[key] = ctDrafts;
      });
      for (const [planCt, nums] of Object.entries(neededNumsByCt)) {
        nums.forEach(n => {
          const key = dk(planCt, n);
          if (!next[key]) next[key] = allEmptyRoles();
        });
      }
      return next;
    });

    const assignedRolesByCt: Record<string, Set<Role>> = {};
    plans.forEach((data: any, i: number) => {
      const asgn = assignments[i];
      if (!asgn || typeof asgn !== "object") return;
      const planCt = data.coverageType;
      if (!assignedRolesByCt[planCt]) assignedRolesByCt[planCt] = new Set();
      assignedRolesByCt[planCt].add(asgn.role);
    });
    setVisibleRolesByCt(prev => {
      const next = { ...prev };
      for (const [planCt, roles] of Object.entries(assignedRolesByCt)) {
        const existing = new Set(next[planCt] ?? ["current"]);
        roles.forEach(r => existing.add(r));
        next[planCt] = ALL_ROLES.map(r => r.value).filter(r => existing.has(r)) as Role[];
      }
      return next;
    });

    const buildPayload = (data: any, coverageType: string, role: Role, planNumber: number) => ({
      carrier: getCanonicalCarrierName(data.carrier ?? ""),
      planType: normalizePlanType(data.planType) || null,
      rateGuarantee: data.rateGuarantee ?? null,
      planData: {
        ...(data.planData ?? {}),
        ...(data.planName ? { planName: data.planName } : {}),
        ...(coverageType === "medical" && !(data.planData ?? {}).fundingType ? { fundingType: "Fully Insured" } : {}),
      },
      tiers: Object.fromEntries(
        Object.entries(data.tiers ?? {}).map(([k, t]: [string, any]) => {
          const isAlt = role !== "current";
          if (isAlt) {
            const rate = t?.proposedRate ?? t?.renewalRate ?? t?.currentRate;
            return [k, {
              count: parseFloat(String(t?.count ?? 0)) || 0,
              currentRate: null,
              renewalRate: null,
              proposedRate: rate != null ? parseFloat(String(rate)) : null,
            }];
          }
          return [k, {
            count: parseFloat(String(t?.count ?? 0)) || 0,
            currentRate: t?.currentRate != null ? parseFloat(String(t.currentRate)) : null,
            renewalRate: t?.renewalRate != null ? parseFloat(String(t.renewalRate)) : null,
            proposedRate: t?.proposedRate != null ? parseFloat(String(t.proposedRate)) : null,
          }];
        })
      ),
      coverageType,
      role,
      planNumber,
      isSelected: false,
    });

    const saveEntries = plans
      .map((data: any, i: number) => {
        const asgn = assignments[i];
        if (!asgn || typeof asgn !== "object" || !data.carrier) return null;
        return { data, coverageType: data.coverageType, role: asgn.role, planNum: asgn.planNum };
      })
      .filter(Boolean) as { data: any; coverageType: string; role: Role; planNum: number }[];

    Promise.all(
      saveEntries.map(({ data, coverageType: ct2, role: r, planNum }) =>
        quotesApi.createPlan(quoteId, buildPayload(data, ct2, r, planNum)).catch(() => null)
      )
    ).then(results => {
      setExistingIds(prev => {
        const next = { ...prev };
        results.forEach((plan, i) => {
          if (!plan || !saveEntries[i]) return;
          const { coverageType: ct2, role: r, planNum } = saveEntries[i];
          const key = dk(ct2, planNum);
          next[key] = { ...(next[key] ?? {}), [r]: plan.id };
        });
        return next;
      });
    }).catch(console.error);

    const appliedCount = assignments.filter(Boolean).length;
    const appliedTypes = [...new Set(saveEntries.map(e => COVERAGE_TYPES.find(c => c.value === e.coverageType)?.label ?? e.coverageType.toUpperCase()))];
    toast({ title: "Plans imported", description: `${appliedCount} plan${appliedCount !== 1 ? "s" : ""} applied (${appliedTypes.join(", ")}). Review each section.` });

    setAiPlanPicker(null);
  }, [aiPlanPicker, quoteId, toast]);

  const handlePickerApply = useCallback((
    selections: Partial<Record<Role, { plan: ImportedPlan; enrollment: ImportedCarrier["enrollment"] }>>
  ) => {
    const ct = activeCoverageTab || coverageTypes[0] || "";
    if (!ct) return;
    const planKey = dk(ct, 1);

    // Apply selections to drafts immediately (Benefix always goes to Plan 1)
    setDrafts(prev => {
      const ctDrafts = { ...(prev[planKey] ?? allEmptyRoles()) };
      for (const [role, sel] of Object.entries(selections)) {
        if (sel) ctDrafts[role as Role] = importedPlanToDraft(sel.plan, sel.enrollment);
      }
      return { ...prev, [planKey]: ctDrafts };
    });

    const newRoles = Object.keys(selections) as Role[];
    setVisibleRolesByCt(prev => {
      const existing = new Set(prev[ct] ?? ["current"]);
      newRoles.forEach(r => existing.add(r));
      return { ...prev, [ct]: ALL_ROLES.map(r => r.value).filter(r => existing.has(r)) as Role[] };
    });

    // Auto-enrich from SBC URL if the plan has one embedded in the spreadsheet
    for (const [role, sel] of Object.entries(selections)) {
      const sbcUrl = sel?.plan.sbcUrl;
      if (!sbcUrl) continue;
      const sbcKey = `${ct}:1-${role}`;
      setSbcEnriching(prev => new Set([...prev, sbcKey]));
      quotesApi.parseDocumentUrl(sbcUrl, ct)
        .then(result => {
          if (!result.success || !result.plans?.length) return;
          const sbcData = result.plans[0];
          setDrafts(prev => {
            const ctDrafts = { ...(prev[planKey] ?? allEmptyRoles()) };
            const existing = { ...ctDrafts[role as Role] };
            if (sbcData.planData) {
              existing.planData = { ...existing.planData };
              for (const [k, v] of Object.entries(sbcData.planData as Record<string, any>)) {
                if (v != null) existing.planData[k] = String(v);
              }
            }
            if (sbcData.carrier && !existing.carrier) existing.carrier = sbcData.carrier;
            ctDrafts[role as Role] = existing;
            return { ...prev, [planKey]: ctDrafts };
          });
        })
        .catch(err => console.warn("[SBC auto-enrich] failed:", sbcUrl, err))
        .finally(() => setSbcEnriching(prev => { const n = new Set(prev); n.delete(sbcKey); return n; }));
    }
  }, [activeCoverageTab, coverageTypes, importedPlanToDraft]);

  // Contribution helpers
  const openContribModal = (key: string, ct: string, label: string) => {
    const existing = contributions[key];
    setContribDraft({ type: existing?.type ?? "pct", value: existing ? String(existing.value) : "" });
    setContribModal({ key, ct, label });
  };

  const applyContribution = () => {
    if (!contribModal) return;
    const val = parseFloat(contribDraft.value);
    if (isNaN(val) || val < 0) return;
    setContributions(prev => ({ ...prev, [contribModal.key]: { type: contribDraft.type, value: val } }));
    setContribModal(null);
  };

  const removeContribution = (key: string) => {
    setContributions(prev => { const n = { ...prev }; delete n[key]; return n; });
    setContribModal(null);
  };

  const applyContribToAll = () => {
    if (!contribModal) return;
    const pct = parseFloat(contribDraft.value);
    if (isNaN(pct) || pct <= 0 || contribDraft.type !== "pct") return;
    const allKeys = Object.keys(drafts);
    const singleRates = allKeys.flatMap(k => {
      const keyCt = k.split(":")[0];
      const ctRoles = visibleRolesByCt[keyCt] ?? ["current"];
      return ctRoles
        .filter(r => drafts[k]?.[r]?.isCurrentPlan ?? r === "current")
        .map(r => {
          const t = drafts[k]?.[r]?.tiers?.single;
          return parseFloat(String(t?.renewalRate || t?.currentRate || "0")) || 0;
        });
    }).filter(v => v > 0);
    if (singleRates.length === 0) return;
    const baseRate = Math.min(...singleRates);
    const flatAmount = parseFloat((baseRate * pct / 100).toFixed(2));
    const newContribs: Record<string, { type: "pct" | "flat"; value: number }> = {};
    allKeys.forEach(k => { newContribs[k] = { type: "flat", value: flatAmount }; });
    setContributions(prev => ({ ...prev, ...newContribs }));
    setContribModal(null);
  };

  // Build a QuotePlan[] from the current draft state (including unsaved Benefix imports).
  // This ensures exports always reflect what's visible on screen, not just saved DB records.
  const draftsToPlansForExport = (): QuotePlan[] => {
    const result: QuotePlan[] = [];
    for (const ct of coverageTypes) {
      const nums = planNumbers[ct] ?? [1];
      for (const planNum of nums) {
        const key = dk(ct, planNum);
        for (const role of (visibleRolesByCt[ct] ?? ["current"])) {
          const draft = drafts[key]?.[role];
          if (!draft?.carrier) continue;
          result.push({
            id: existingIds[key]?.[role] ?? 0,
            quoteAnalysisId: quoteId,
            role,
            coverageType: ct,
            planNumber: planNum,
            carrier: draft.carrier,
            planType: draft.planType || null,
            rateGuarantee: draft.rateGuarantee || null,
            planData: draft.planData as Record<string, unknown>,
            tiers: draft.tiers as unknown as Record<string, QuoteTier>,
            monthlyPremiumCurrent: 0,
            monthlyPremiumRenewal: 0,
            monthlyPremiumProposed: 0,
            annualPremiumCurrent: 0,
            annualPremiumRenewal: 0,
            annualPremiumProposed: 0,
            sourceDocumentName: draft.sourceDocumentName ?? null,
            createdAt: "",
            updatedAt: "",
          });
        }
      }
    }
    return result;
  };

  if (loading) {
    return (
      <div className="space-y-8">
        <Card className="border-slate-200/60 shadow-sm">
          <CardContent className="p-6 space-y-3">
            <Skeleton className="h-8 w-1/3" />
            <Skeleton className="h-4 w-1/4" />
          </CardContent>
        </Card>
        <Skeleton className="h-[500px] w-full" />
      </div>
    );
  }

  if (!analysis) {
    return (
      <div className="space-y-8">
        <Card className="border-slate-200/60 shadow-sm">
          <CardContent className="py-12 text-center text-sm text-slate-500">
            Plan analysis not found.
          </CardContent>
        </Card>
      </div>
    );
  }

  // Pre-analysis state: no draft across any coverage type has a carrier yet
  const noPlansYet = !Object.values(drafts).some(rd =>
    Object.values(rd).some(d => d?.carrier?.trim())
  );

  return (
    <div className="space-y-8">

      {/* ── Zone 1: Identity strip ── */}
      <div>
        {/* Back button — top-left, above the breadcrumb */}
        <button
          onClick={() => setDetailsKey(null)}
          className="inline-flex items-center gap-1.5 text-[13px] font-normal mb-3 transition-colors duration-150"
          style={{ color: "#6B6B6B" }}
          onMouseEnter={e => (e.currentTarget.style.color = "#1A1A1A")}
          onMouseLeave={e => (e.currentTarget.style.color = "#6B6B6B")}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>
        <div className="flex items-start justify-between gap-4">
          <div>
            {/* H1: title only — group name already in breadcrumb */}
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-[22px] font-medium text-slate-900 leading-tight">{(() => {
                const grp = analysis.groupName ?? "";
                const raw = analysis.title ?? "";
                const stripped = raw.toLowerCase().startsWith(grp.toLowerCase())
                  ? raw.slice(grp.length).replace(/^[\s\-–—·,]+/, "")
                  : raw;
                return stripped || raw || grp;
              })()}</h1>
              {/* Status pill */}
              {(() => {
                const s = analysis.status ?? "draft";
                type PillCfg = { label: string; style?: React.CSSProperties; cls?: string };
                const cfg: Record<string, PillCfg> = {
                  draft:        { label: "Draft",        style: { backgroundColor: "#FAEEDA", color: "#854F0B", borderColor: "#F0D5B0" } },
                  under_review: { label: "Under review", cls: "bg-amber-50 text-amber-700 border-amber-200" },
                  sent:         { label: "Sent",         cls: "bg-blue-50 text-blue-600 border-blue-200" },
                  sold:         { label: "Sold",         cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
                };
                const c = cfg[s] ?? cfg.draft;
                return (
                  <span
                    className={cn("inline-flex items-center text-[11px] font-medium border rounded-full px-2 py-0.5", c.cls)}
                    style={c.style}
                  >
                    {c.label}
                  </span>
                );
              })()}
            </div>
            {/* Metadata — middot separator throughout, no icons, no commas */}
            <div className="mt-2 flex items-center gap-0 flex-wrap text-[13px]">
              {analysis.effectiveDate && (
                <span className="font-medium text-slate-900">{formatDate(analysis.effectiveDate)}</span>
              )}
              {analysis.effectiveDate && analysis.brokerName && (
                <span className="mx-2" style={{ color: "#B8B8B8" }}>·</span>
              )}
              {analysis.brokerName && (
                <span className="font-normal text-slate-900">{analysis.brokerName}</span>
              )}
              {(analysis.brokerName || analysis.effectiveDate) && analysis.brokerageName && (
                <span className="mx-2" style={{ color: "#B8B8B8" }}>·</span>
              )}
              {analysis.brokerageName && (
                <span className="font-normal" style={{ color: "#4A4A4A" }}>{analysis.brokerageName}</span>
              )}
            </div>
          </div>
          {/* Right actions — Export + Push to sold always grouped together */}
          <div className="flex items-center gap-2 shrink-0 mt-0.5">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  disabled={noPlansYet}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-600 hover:bg-slate-50 transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export
                  <ChevronDown className="h-3 w-3 text-slate-400" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={async () => { await exportToExcel({ ...analysis!, plans: draftsToPlansForExport() }, getLogoUrl); }}>Excel</DropdownMenuItem>
                <DropdownMenuItem onSelect={async () => { await exportToPDF({ ...analysis!, plans: draftsToPlansForExport() }, getLogoUrl, profile?.agency); }}>PDF</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <button
              onClick={openPushToSold}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-white text-[13px] font-medium transition-colors duration-150"
              style={{ backgroundColor: "#016BFF" }}
              onMouseEnter={e => (e.currentTarget.style.backgroundColor = "#0055CC")}
              onMouseLeave={e => (e.currentTarget.style.backgroundColor = "#016BFF")}
            >
              <Send className="h-3.5 w-3.5" />
              {analysis?.status === "sold" ? "Sold" : "Push to sold"}
            </button>
          </div>
        </div>
        <div className="mt-8 border-t border-slate-200" />
      </div>

      {/* Pre-analysis hero — only when no plans uploaded yet */}
      {noPlansYet && (
        <PreAnalysisHero
          fullQuoteUploading={fullQuoteUploading}
          renewalUploading={renewalUploading}
          onUploadClick={() => fullQuoteInputRef.current?.click()}
          onRenewalClick={() => renewalInputRef.current?.click()}
          onFileDrop={(files, type) => {
            if (type === "renewal") {
              handleRenewalUpload(files);
            } else {
              handleQuotesUpload(files);
            }
          }}
        />
      )}

      {/* Hidden file inputs */}
      <input
        ref={fullQuoteInputRef}
        type="file"
        multiple
        accept=".pdf,.png,.jpg,.jpeg,.xlsx,.xls,.csv"
        className="hidden"
        onChange={e => { if (e.target.files?.length) handleQuotesUpload(e.target.files); e.target.value = ""; }}
      />
      <input
        ref={renewalInputRef}
        type="file"
        multiple
        accept=".xlsx,.xls,.xlsm,.pdf,.png,.jpg,.jpeg,.gif,.webp"
        className="hidden"
        onChange={e => { if (e.target.files?.length) handleRenewalUpload(e.target.files); e.target.value = ""; }}
      />

      {!noPlansYet && (<>

      {/* ── Zone 2: The answer — single recommendation card ── */}
      {aiRec && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row gap-6">
          {aiRecLoading ? (
            <div className="flex items-center gap-3 py-4">
              <Loader2 className="h-4 w-4 text-slate-400 animate-spin" />
              <span className="text-[15px] text-slate-500">Analyzing plans…</span>
            </div>
          ) : (() => {
            const act = activeCoverageTab || coverageTypes[0] || "";
            const rec = aiRec.coverages?.[act];
            const headline = rec?.recommendedCarrier
              ? `Switch to ${rec.recommendedCarrier}${rec.recommendedPlan ? ` — ${rec.recommendedPlan}` : ""}`
              : aiRec.overallSummary?.split(/[.,]/)[0] || "AI recommendation";
            const savings = rec?.annualSavings ?? aiRec.totalAnnualSavings;
            const ctDraftsForHero = drafts[dk(act, 1)] ?? {};
            let recRoleKey: Role | null = null;
            let compareAnnual = 0;
            let compareCarrier = "";
            if (rec?.recommendedCarrier) {
              const target = rec.recommendedCarrier.toLowerCase();
              for (const [r, d] of Object.entries(ctDraftsForHero) as [Role, PlanDraft][]) {
                if (d?.carrier && (d.carrier.toLowerCase().includes(target) || target.includes(d.carrier.toLowerCase()))) {
                  recRoleKey = r; break;
                }
              }
            }
            if (savings && savings > 0) {
              for (const [r, d] of Object.entries(ctDraftsForHero) as [Role, PlanDraft][]) {
                if (r === recRoleKey) continue;
                const isCurr = d?.isCurrentPlan ?? r === "current";
                const p = calcPremiums(d ?? emptyDraft(), act);
                const a = (isCurr ? (p.renewal || p.current) : p.proposed) * 12;
                if (a > compareAnnual) { compareAnnual = a; compareCarrier = d?.carrier ?? ""; }
              }
            }
            const savingsPct = compareAnnual > 0 && savings ? Math.round((Math.abs(savings) / compareAnnual) * 100) : 0;
            const bullets: string[] = [];
            if (rec?.rationale) {
              rec.rationale.split(/(?<=\.)\s+(?=[A-Z])/).slice(0, 3).forEach((s: string) => {
                const trimmed = s.trim().replace(/\.$/, "");
                if (trimmed) bullets.push(trimmed);
              });
            }
            if (bullets.length === 0 && aiRec.overallSummary) {
              aiRec.overallSummary.split(/(?<=\.)\s+(?=[A-Z])/).slice(0, 3).forEach((s: string) => {
                const trimmed = s.trim().replace(/\.$/, "");
                if (trimmed) bullets.push(trimmed);
              });
            }
            const headlineLower = headline.toLowerCase().slice(0, 60);
            const dedupedBullets = bullets.filter(b => {
              const bl = b.toLowerCase().slice(0, 60);
              return !bl.startsWith(headlineLower.slice(0, 30)) && !headlineLower.startsWith(bl.slice(0, 30));
            }).slice(0, 3);

            return (
              <>
                {/* Left: hero stat — 30% width */}
                <div className="md:w-[30%] shrink-0 flex flex-col justify-center gap-2 md:border-r md:border-slate-100 md:pr-6">
                  {savings != null && savings !== 0 ? (
                    <>
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className={cn("text-[32px] font-medium leading-none", savings > 0 ? "text-emerald-600" : "text-amber-600")}>
                          {savings > 0 ? "−" : "+"}{formatCurrency(Math.abs(savings))}/yr
                        </span>
                        {savingsPct > 0 && (
                          <span className="text-[12px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5">
                            {savingsPct}%
                          </span>
                        )}
                      </div>
                      <p className="text-[13px] text-slate-400">
                        {savings > 0 ? "savings" : "more"} vs.{compareCarrier ? ` ${compareCarrier}` : " current"}
                      </p>
                      <p className="text-[15px] text-slate-700 mt-2 leading-snug">{headline}</p>
                    </>
                  ) : (
                    <p className="text-[15px] font-medium text-slate-800 leading-snug">{headline}</p>
                  )}
                </div>

                {/* Right: reasoning bullets + footer */}
                <div className="flex-1 flex flex-col gap-3">
                  <ul className="space-y-3 flex-1">
                    {dedupedBullets.map((b, i) => (
                      <li key={i} className="flex items-start gap-3">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-300 shrink-0 mt-[7px]" />
                        <span className="text-[15px] text-slate-600 leading-snug">{b}</span>
                      </li>
                    ))}
                    {dedupedBullets.length === 0 && rec?.considerations?.slice(0, 2).map((c, i) => (
                      <li key={`c-${i}`} className="flex items-start gap-3">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-300 shrink-0 mt-[7px]" />
                        <span className="text-[15px] text-slate-600 leading-snug">{c}</span>
                      </li>
                    ))}
                    {dedupedBullets.length === 0 && !rec?.considerations?.length && aiRec.overallSummary && (
                      <li className="text-[15px] text-slate-500 leading-relaxed">{aiRec.overallSummary}</li>
                    )}
                  </ul>
                  <div className="flex justify-end items-center gap-1.5 pt-3 border-t border-slate-100">
                    <span className="text-[11px] text-slate-300 font-medium tracking-wider">AI</span>
                    {aiRec.generatedAt && (
                      <>
                        <span className="text-[11px] text-slate-300">·</span>
                        <span className="text-[11px] text-slate-400">
                          Updated {new Date(aiRec.generatedAt).toLocaleDateString("en-US", { month: "numeric", day: "numeric" })}
                        </span>
                      </>
                    )}
                    <span className="text-[11px] text-slate-300">·</span>
                    <button
                      onClick={handleRegenerateAiRec}
                      disabled={aiRecLoading}
                      className="text-[11px] text-slate-400 hover:text-slate-700 transition-colors duration-150 disabled:opacity-50"
                    >
                      Regenerate
                    </button>
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* Coverage tabs */}
      {coverageTypes.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground text-sm mb-4">No coverage lines added yet.</p>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-slate-300 px-4 py-2 text-sm text-muted-foreground hover:border-primary hover:text-primary transition-colors">
                  <Plus className="h-4 w-4" /> Add Coverage Line
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                {COVERAGE_TYPES.map(c => (
                  <DropdownMenuItem key={c.value} onSelect={() => addCoverageType(c.value)} className="text-sm">
                    {c.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </CardContent>
        </Card>
      ) : (
        <Tabs defaultValue={firstCoverage} value={activeCoverageTab || firstCoverage} onValueChange={setActiveCoverageTab}>
          {/* ── Zone 3: Toolbar — sticky, 48px, hairline border-bottom only ── */}
          <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200 flex items-center justify-between h-12 mb-8">
            {/* LEFT: coverage filter pills */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <TabsList className="flex-wrap h-auto gap-1.5 bg-transparent p-0 border-0 shadow-none">
                {coverageTypes.map((ct) => {
                  const label = COVERAGE_TYPES.find(c => c.value === ct)?.label ?? ct;
                  const removable = ct !== "medical";
                  const isActiveTab = (activeCoverageTab || firstCoverage) === ct;
                  // Count plans with a carrier set for this coverage type
                  const planCount = (planNumbers[ct] ?? [1]).reduce((acc, planNum) => {
                    const ctDrafts = drafts[dk(ct, planNum)] ?? {};
                    return acc + Object.values(ctDrafts).filter((d: any) => d?.carrier).length;
                  }, 0);
                  const trigger = (
                    <TabsTrigger
                      key={ct}
                      value={ct}
                      className="px-3 py-1.5 rounded-full border text-[13px] font-medium transition-all duration-150 cursor-pointer select-none data-[state=active]:bg-slate-900 data-[state=active]:border-slate-900 data-[state=active]:text-white data-[state=inactive]:border-slate-200 data-[state=inactive]:text-slate-500 data-[state=inactive]:bg-transparent hover:data-[state=inactive]:bg-slate-50 hover:data-[state=inactive]:text-slate-700 hover:data-[state=inactive]:border-slate-300"
                      onDoubleClick={removable ? () => removeCoverageType(ct) : undefined}
                    >
                      {label}
                      {planCount > 0 && (
                        <span className={cn(
                          "ml-1.5 inline-flex items-center justify-center rounded-full text-[9px] font-bold w-4 h-4",
                          isActiveTab ? "bg-white/25 text-white" : "bg-slate-100 text-slate-500"
                        )}>
                          {planCount}
                        </span>
                      )}
                    </TabsTrigger>
                  );
                  if (!removable) return <Fragment key={ct}>{trigger}</Fragment>;
                  return (
                    <Fragment key={ct}>
                      <ContextMenu>
                        <ContextMenuTrigger asChild>{trigger}</ContextMenuTrigger>
                        <ContextMenuContent>
                          <ContextMenuItem
                            className="text-destructive focus:text-destructive focus:bg-destructive/10"
                            onClick={() => removeCoverageType(ct)}
                          >
                            <Trash2 className="mr-2 h-3.5 w-3.5" />
                            Remove {label}
                          </ContextMenuItem>
                        </ContextMenuContent>
                      </ContextMenu>
                    </Fragment>
                  );
                })}
              </TabsList>
              {COVERAGE_TYPES.filter(c => !coverageTypes.includes(c.value)).length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      title="Add a coverage line"
                      className="flex items-center gap-1 rounded-full px-3 py-1.5 text-[13px] text-slate-400 hover:text-slate-700 hover:bg-slate-50 transition-all duration-150 border border-slate-200"
                    >
                      <Plus className="h-3.5 w-3.5" /> More
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {COVERAGE_TYPES.filter(c => !coverageTypes.includes(c.value)).map(c => (
                      <DropdownMenuItem key={c.value} onSelect={() => addCoverageType(c.value)} className="text-sm">
                        {c.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            {/* RIGHT: Upload + AI rec (subtle) + view toggle */}
            <div className="flex items-center gap-2">
              {/* Get AI rec — subtle ghost only when no rec yet */}
              {!aiRec && !aiRecLoading && !noPlansYet && (
                <button
                  onClick={handleAiRecommendation}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-[13px] text-slate-500 hover:text-slate-800 hover:bg-slate-50 transition-colors duration-150"
                >
                  <Sparkles className="h-3 w-3" />
                  AI rec
                </button>
              )}

              {/* Upload dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    disabled={renewalUploading || fullQuoteUploading}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50 hover:border-slate-300 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {renewalUploading || fullQuoteUploading
                      ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Uploading…</>
                      : <><Upload className="h-3.5 w-3.5" /> Upload <ChevronDown className="h-3 w-3 ml-0.5" /></>
                    }
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onSelect={() => renewalInputRef.current?.click()}
                    disabled={renewalUploading}
                    className="text-sm"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 mr-2 text-slate-400" />
                    Upload Renewal
                    <span className="ml-auto text-[10px] text-slate-400 pl-4">XLSX / PDF</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => { wipeOnApply.current = false; fullQuoteInputRef.current?.click(); }}
                    disabled={fullQuoteUploading}
                    className="text-sm"
                  >
                    <Upload className="h-3.5 w-3.5 mr-2 text-slate-400" />
                    Upload Quotes
                    {parseProgress !== null && parseProgress > 0 && (
                      <span className="ml-1 text-[10px] text-slate-400">({parseProgress})</span>
                    )}
                    <span className="ml-auto text-[10px] text-slate-400 pl-4">PDF / XLSX</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Summary / Matrix toggle */}
              <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200 gap-0.5">
                <button
                  onClick={() => setSummaryView(true)}
                  className={cn(
                    "px-3 py-1.5 rounded-md text-[13px] font-medium transition-all duration-150",
                    summaryView ? "bg-white text-slate-800 shadow-sm border border-slate-200" : "text-slate-500 hover:text-slate-700"
                  )}
                >
                  Summary
                </button>
                <button
                  onClick={() => setSummaryView(false)}
                  className={cn(
                    "px-3 py-1.5 rounded-md text-[13px] font-medium transition-all duration-150",
                    !summaryView ? "bg-white text-slate-800 shadow-sm border border-slate-200" : "text-slate-500 hover:text-slate-700"
                  )}
                >
                  Matrix
                </button>
              </div>
            </div>
          </div>

          {coverageTypes.map(ct => {
            const ctLabel = COVERAGE_TYPES.find(c => c.value === ct)?.label ?? ct;
            const nums = planNumbers[ct] ?? [1];

            return (
              <TabsContent key={ct} value={ct} className="mt-0 space-y-8">
                {nums.map((planNum) => {
                  const key = dk(ct, planNum);
                  const ctDrafts = drafts[key] ?? allEmptyRoles();
                  const ctIds = existingIds[key] ?? Object.fromEntries(ALL_ROLES.map(r => [r.value, undefined]));

                  return (
                    <div key={planNum} className="space-y-4">
                      {/* Plan group header — left-aligned, only when multiple plan groups */}
                      {nums.length > 1 && (
                        <div className="flex items-center gap-2 pt-1">
                          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                            {ctLabel} Plan {planNum}
                          </span>
                          {planNum > 1 && (
                            <button
                              onClick={() => removeMedicalPlan(ct, planNum)}
                              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-slate-400 hover:text-rose-500 hover:bg-rose-50 border border-transparent transition-colors"
                              title={`Remove ${ctLabel} Plan ${planNum}`}
                            >
                              <X className="h-3 w-3" /> Remove
                            </button>
                          )}
                        </div>
                      )}

                      {(() => {
                        const ctVisibleRoles = visibleRolesByCt[ct] ?? ["current"];
                        return (
                          <>
                      <div className="overflow-x-auto pb-2">
                        <div className="flex gap-5 min-w-0 items-start">
                          {(() => {
                            const virginMode = !!analysis.noCurrentCarrier;
                            const hasInForce = ctVisibleRoles.some(r => ctDrafts[r]?.isCurrentPlan ?? r === "current");
                            const inForceRoles = virginMode ? [] : ctVisibleRoles.filter(r => ctDrafts[r]?.isCurrentPlan ?? r === "current");
                            const ifDraft = inForceRoles.length > 0 ? (ctDrafts[inForceRoles[0]] ?? emptyDraft()) : undefined;
                            const ifMonthly = virginMode ? 0 : inForceRoles
                              .reduce((sum, r) => {
                                const p = calcPremiums(ctDrafts[r] ?? emptyDraft(), ct);
                                return sum + (p.current || p.renewal);
                              }, 0);
                            const altRoles = virginMode ? ctVisibleRoles : ctVisibleRoles.filter(r => !(ctDrafts[r]?.isCurrentPlan ?? r === "current"));
                            let bestAltRole: string | null = null;
                            let bestAltMonthly = Infinity;
                            for (const r of altRoles) {
                              const m = calcPremiums(ctDrafts[r] ?? emptyDraft(), ct, ifDraft).proposed;
                              if (m > 0 && m < bestAltMonthly) { bestAltMonthly = m; bestAltRole = r; }
                            }
                            if (summaryView) {
                              const aiRecCarrier = (aiRec?.coverages?.[ct]?.recommendedCarrier ?? "").toLowerCase();
                              // Pre-compute SINGLE recommended role — prevents multiple "Recommended" badges
                              let aiRecommendedRole: Role | null = null;
                              if (aiRecCarrier) {
                                let bestScore = 0;
                                for (const rv of ctVisibleRoles) {
                                  const dd = ctDrafts[rv] ?? emptyDraft();
                                  const isCurRv = !virginMode && (dd.isCurrentPlan ?? rv === "current");
                                  if (isCurRv) continue;
                                  const dc = (dd.carrier ?? "").toLowerCase();
                                  if (!dc) continue;
                                  let score = 0;
                                  if (dc === aiRecCarrier) score = 10;
                                  else if (dc.includes(aiRecCarrier) && aiRecCarrier.length >= 4) score = 4;
                                  else if (aiRecCarrier.includes(dc) && dc.length >= 4) score = 2;
                                  else if (dc.split(/\s+/).some((w: string) => w.length > 3 && aiRecCarrier.includes(w))) score = 1;
                                  if (score > bestScore) { bestScore = score; aiRecommendedRole = rv as Role; }
                                }
                              }
                              const planData = ctVisibleRoles.map((roleValue) => {
                                const d = ctDrafts[roleValue] ?? emptyDraft();
                                const isCurrentP = !virginMode && (d.isCurrentPlan ?? roleValue === "current");
                                const p = calcPremiums(d, ct, isCurrentP ? undefined : ifDraft);
                                const rawMonthly = virginMode
                                  ? p.proposed
                                  : (isCurrentP ? (p.renewal || p.current || p.proposed) : p.proposed);
                                const VOLUME_RATED = new Set(["life", "vol_life", "std", "ltd"]);
                                const tierRate = !VOLUME_RATED.has(ct)
                                  ? (d.tiers?.single?.proposedRate || d.tiers?.single?.renewalRate || d.tiers?.single?.currentRate || "0")
                                  : "0";
                                const monthly = rawMonthly > 0 ? rawMonthly : parseFloat(String(tierRate)) || 0;
                                const annual = monthly * 12;
                                const hasPremium = monthly > 0;
                                const isBest = !!bestAltRole && roleValue === bestAltRole;
                                // Only ONE card can be Recommended — derived from the single pre-computed role
                                const isRecommended = !isCurrentP && (aiRec ? roleValue === aiRecommendedRole : isBest);
                                const network = d.planData["network"] || d.planType || "";
                                const rateGuarantee = d.rateGuarantee || "";
                                const carrierName = inferCarrierFromPlan(d, getCanonicalCarrierName);
                                const logoUrl = getLogoUrl(carrierName);
                                const rxTiers = [
                                  d.planData["rxTier1"],
                                  d.planData["rxTier2"],
                                  d.planData["rxTier3"],
                                ].filter(Boolean);
                                const hsaEligible = /yes|true|hdhp|hsa/i.test(String(d.planData["hsaEligible"] ?? d.planType ?? ""));
                                const formatCoinsurance = (value: unknown) => {
                                  const raw = typeof value === "string" ? value.trim() : value;
                                  if (raw === "" || raw == null) return "—";
                                  const num = typeof raw === "number" ? raw : Number(raw);
                                  if (!Number.isFinite(num)) return String(raw);
                                  const pct = num <= 1 ? num * 100 : num;
                                  return `${Math.round(pct)}%`;
                                };
                                const rxValue = rxTiers.length > 0 ? rxTiers.join(" / ") : "—";
                                const formatMoneyPair = (primary: unknown, secondary: unknown) => {
                                  const a = primary == null || primary === "" ? "—" : String(primary);
                                  const b = secondary == null || secondary === "" ? "—" : String(secondary);
                                  return `${a} / ${b}`;
                                };
                                const metrics: { label: string; value: string }[] = ct === "medical" ? [
                                  { label: "Deductible", value: formatMoneyPair(d.planData["deductibleIndivIN"] || d.planData["deductibleInd"], d.planData["deductibleFamilyIN"] || d.planData["deductibleFamily"]) },
                                  { label: "OOP Max", value: formatMoneyPair(d.planData["oopMaxIndivIN"] || d.planData["oopMaxInd"], d.planData["oopMaxFamilyIN"] || d.planData["oopMaxFamily"] || d.planData["oopMax"]) },
                                  { label: "Coinsurance", value: formatCoinsurance(d.planData["coinsuranceIN"] || d.planData["coinsurance"]) },
                                  { label: "PCP", value: d.planData["pcpCopay"] || (hsaEligible ? formatCoinsurance(d.planData["coinsuranceIN"] || d.planData["coinsurance"]) : "—") },
                                  { label: "Specialist", value: d.planData["specialistCopay"] || (hsaEligible ? formatCoinsurance(d.planData["coinsuranceIN"] || d.planData["coinsurance"]) : "—") },
                                  { label: "Rx G / B / NF", value: rxValue !== "—" ? rxValue : (hsaEligible ? formatCoinsurance(d.planData["coinsuranceIN"] || d.planData["coinsurance"]) : "—") },
                                ] : ct === "dental" ? [
                                  { label: "Deductible / Ind", value: d.planData["deductibleInd"] || "—" },
                                  { label: "Annual Maximum", value: d.planData["annualMaximum"] || d.planData["annualMax"] || "—" },
                                  { label: "Rate Guarantee", value: rateGuarantee || "—" },
                                ] : ct === "vision" ? [
                                  { label: "Exam Copay", value: d.planData["examCopay"] || "—" },
                                  { label: "Frame Allowance", value: d.planData["frameAllowance"] || "—" },
                                  { label: "Rate Guarantee", value: rateGuarantee || "—" },
                                ] : [
                                  { label: "Network", value: network || "—" },
                                  { label: "Annual Maximum", value: d.planData["annualMaximum"] || d.planData["annualMax"] || "—" },
                                  { label: "Rate Guarantee", value: rateGuarantee || "—" },
                                ];
                                const deltaAnnual = !isCurrentP && !virginMode && ifMonthly > 0 ? Math.round(annual - ifMonthly * 12) : null;
                                return { roleValue, d, isCurrentP, annual, deltaAnnual, hasPremium, isBest, isRecommended, network, logoUrl, metrics };
                              });
                              // Diff pass: compare each non-current plan's metrics against the current plan
                              const curMetrics = planData.find(p => p.isCurrentP)?.metrics ?? [];
                              const planDataWithDiff = planData.map(p => ({
                                ...p,
                                metricDiffs: p.isCurrentP
                                  ? p.metrics.map(() => "neutral" as const)
                                  : p.metrics.map((m, i) => computeMetricDiff(m.label, m.value, curMetrics[i]?.value ?? "")),
                              }));
                              const hasDiffs = !virginMode && curMetrics.length > 0 && planDataWithDiff.some(p => !p.isCurrentP && p.metricDiffs.some(d => d !== "neutral"));
                              const showGhostCard = planDataWithDiff.length < 3;
                              const cols = Math.min((planDataWithDiff.length + (showGhostCard ? 1 : 0)) || 1, 4);
                              return (
                                <>
                                <div className="grid gap-3.5 items-stretch" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
                                  {planDataWithDiff.map(({ roleValue, d, isCurrentP, annual, deltaAnnual, hasPremium, isRecommended, network, logoUrl, metrics, metricDiffs }) => (
                                    <article
                                      key={roleValue}
                                      className={cn(
                                        "group border rounded-xl cursor-pointer transition-all duration-150 flex flex-col min-w-0 h-full",
                                        isRecommended
                                          ? "bg-white border-2 border-emerald-400 hover:border-emerald-500 hover:shadow-sm"
                                          : "bg-white border border-slate-200 hover:border-slate-300 hover:shadow-sm"
                                      )}
                                      onClick={() => setDetailsKey({ ct, planNum, role: roleValue as Role })}
                                    >
                                      {/* Top section */}
                                      <div className="p-4 border-b border-slate-100 flex flex-col gap-2 flex-1">
                                        {/* Row 1: positioning pill + actions */}
                                        <div className="flex items-center justify-between min-h-[20px]">
                                          {isCurrentP ? (
                                            <span className="inline-flex items-center text-[11px] font-medium text-slate-500 bg-slate-100 border border-slate-200 rounded-full px-2 py-0.5">
                                              Current plan
                                            </span>
                                          ) : isRecommended ? (
                                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5">
                                              Recommended
                                            </span>
                                          ) : (
                                            <span className="inline-flex items-center text-[11px] font-medium text-slate-500 rounded-full px-2 py-0.5">
                                              Alternative
                                            </span>
                                          )}
                                          <div className="flex items-center gap-1">
                                            {ct === "medical" && (
                                              <SbcEnrichButton coverageType={ct} draft={d} onEnriched={(merged) => updateDraft(dk(ct, planNum), roleValue as Role, merged)} />
                                            )}
                                            {d.carrier && (
                                              <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                  <button
                                                    type="button"
                                                    title="Move plan to another slot"
                                                    onClick={e => e.stopPropagation()}
                                                    className="opacity-0 group-hover:opacity-100 inline-flex items-center justify-center rounded-full p-1 text-slate-300 hover:text-violet-500 hover:bg-violet-50 transition-all duration-150"
                                                  >
                                                    <ArrowLeftRight className="h-3.5 w-3.5" />
                                                  </button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent onClick={e => e.stopPropagation()} align="end" className="w-56">
                                                  <div className="px-2 py-1.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Move to…</div>
                                                  <DropdownMenuSeparator />
                                                  {(planNumbers[ct] ?? [1]).flatMap(pNum =>
                                                    ALL_ROLES
                                                      .filter(r => !(pNum === planNum && r.value === roleValue))
                                                      .map(r => (
                                                        <DropdownMenuItem
                                                          key={`${pNum}-${r.value}`}
                                                          onClick={() => movePlan(ct, planNum, roleValue as Role, pNum, r.value)}
                                                          className="text-[13px] cursor-pointer"
                                                        >
                                                          {(planNumbers[ct] ?? [1]).length > 1 ? `Plan ${pNum} · ${r.label}` : r.label}
                                                        </DropdownMenuItem>
                                                      ))
                                                  )}
                                                </DropdownMenuContent>
                                              </DropdownMenu>
                                            )}
                                            <button
                                              type="button"
                                              title="Delete this plan"
                                              onClick={async (e) => {
                                                e.stopPropagation();
                                                const planId = ctIds[roleValue];
                                                if (!planId && !d.carrier) return;
                                                if (!confirm("Remove this plan?")) return;
                                                if (planId) await quotesApi.deletePlan(quoteId, planId);
                                                onDeleted(key, roleValue as Role, ct, planNum);
                                              }}
                                              className="opacity-0 group-hover:opacity-100 inline-flex items-center justify-center rounded-full p-1 text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-all duration-150"
                                            >
                                              <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                          </div>
                                        </div>
                                        {/* Row 2: Plan type pill — primary visual differentiator above logo */}
                                        {network && (
                                          <div className="flex justify-center">
                                            <span className="inline-flex items-center text-[10px] font-bold uppercase tracking-wider text-slate-600 bg-slate-100 border border-slate-200 rounded px-2 py-0.5">
                                              {network}
                                            </span>
                                          </div>
                                        )}
                                        {/* Row 3: Logo */}
                                        <div className="h-9 flex items-center justify-center">
                                          {logoUrl ? (
                                            <img src={logoUrl} alt={d.carrier ?? ""} className="max-h-8 max-w-[120px] w-auto object-contain" />
                                          ) : d.carrier && d.carrier !== "Unknown" ? (
                                            <div className="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">
                                              {d.carrier.slice(0, 2).toUpperCase()}
                                            </div>
                                          ) : (
                                            <div className="h-9 w-9 rounded-full bg-slate-100 shrink-0" />
                                          )}
                                        </div>
                                        {/* Row 4: Premium */}
                                        <div>
                                          <div className="text-2xl font-medium text-slate-900 leading-none tracking-tight text-center">
                                            {hasPremium ? formatCurrency(annual) : <span className="text-[13px] text-slate-400 font-normal">No pricing</span>}
                                          </div>
                                          {hasPremium && <div className="text-[11px] text-slate-400 mt-0.5 text-center">/ year</div>}
                                          {deltaAnnual !== null && deltaAnnual !== 0 && (
                                            <div className={cn("text-[12px] text-center mt-0.5 font-medium", deltaAnnual < 0 ? "text-emerald-600" : "text-amber-600")}>
                                              {deltaAnnual < 0 ? "↓" : "↑"} {formatCurrency(Math.abs(deltaAnnual))} / yr vs. current
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                      {/* Metrics — diff highlighting */}
                                      <div className="py-3 flex-1 space-y-0 min-h-[108px]">
                                        {metrics.map((m, i) => {
                                          const diff = metricDiffs[i] ?? "neutral";
                                          return (
                                            <div
                                              key={i}
                                              className={cn(
                                                "flex justify-between items-start gap-3 text-xs px-4 py-[5px] rounded",
                                                diff === "better" && "bg-green-50/70",
                                                diff === "worse"  && "bg-amber-50/70",
                                              )}
                                            >
                                              <span className="text-slate-500 min-w-0 break-words">{m.label}</span>
                                              <span className={cn(
                                                "font-semibold text-right break-words max-w-[60%]",
                                                diff === "better" ? "text-emerald-700" : diff === "worse" ? "text-amber-700" : "text-slate-800"
                                              )}>{m.value}</span>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </article>
                                  ))}
                                  {/* Ghost slot — animated carrier carousel */}
                                  {showGhostCard && (
                                    <GhostSlotCarousel label={ctLabel} onClick={() => addMedicalPlan(ct)} />
                                  )}
                                </div>
                                </>
                              );
                            }
                            // ── "Add another plan" ghost card — shown in summary view inside the grid ──
                            return ctVisibleRoles.map(roleValue => (
                              <div key={roleValue} className="flex-1 min-w-[280px] max-w-[340px]">
                                <PlanColumn
                                  role={roleValue}
                                  coverageType={ct}
                                  planNumber={planNum}
                                  draft={ctDrafts[roleValue] ?? emptyDraft()}
                                  onChange={(d) => updateDraft(key, roleValue, d)}
                                  existingId={ctIds[roleValue]}
                                  quoteId={quoteId}
                                  onSaved={(plan) => onSaved(key, roleValue, plan)}
                                  onDeleted={() => onDeleted(key, roleValue, ct, planNum)}
                                  onMultipleParsed={handleMultipleParsed}
                                  onImportExcel={handleExcelFile}
                                  getLogoUrl={getLogoUrl}
                                  getCanonicalCarrierName={getCanonicalCarrierName}
                                  sbcEnriching={sbcEnriching.has(`${ct}:${planNum}-${roleValue}`)}
                                  inForceMonthly={ifMonthly}
                                  contribution={contributions[key]}
                                  noCurrentCarrier={virginMode}
                                  switchablePlanCount={cachedParsedPlans[ct]?.length ?? 0}
                                  isRecommended={!!bestAltRole && roleValue === bestAltRole}
                                  inForceDraft={ifDraft}
                                  onSwitchPlan={() => {
                                    const cached = cachedParsedPlans[ct];
                                    if (!cached?.length) return;
                                    setAiPlanPicker({ plans: cached, assignments: buildCachedPickerAssignments(cached) });
                                  }}
                                />
                              </div>
                            ));
                          })()}
                        </div>
                      </div>
                          </>
                        );
                      })()}

                    </div>
                  );
                })}

                {summaryView && (
                  <p className="text-xs text-slate-500 italic px-1">Costs shown are annual premiums.</p>
                )}
                {/* Add Plan button — only shown in detailed view; summary view uses inline ghost card */}
                {!summaryView && (
                  <div className="flex justify-center pb-2">
                    <button
                      onClick={() => addMedicalPlan(ct)}
                      className="flex items-center gap-1.5 rounded-md border border-dashed border-slate-300 px-4 py-2 text-xs text-slate-500 hover:border-[#5333FC] hover:text-[#5333FC] transition-colors"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add {ctLabel} Plan {(planNumbers[ct] ?? [1]).length + 1}
                    </button>
                  </div>
                )}
              </TabsContent>
            );
          })}
        </Tabs>
      )}
      </>)}

      {/* Plan picker modal (Excel / Benefix import) */}
      {pickerOpen && pickerCarriers.length > 0 && (
        <PlanPickerModal
          open={pickerOpen}
          onClose={() => setPickerOpen(false)}
          carriers={pickerCarriers}
          availableRoles={ALL_ROLES.map(r => r.value)}
          onApply={handlePickerApply}
        />
      )}

      {/* AI plan picker modal — shown when a carrier PDF contains multiple plan designs */}
      {(() => {
        const allPickerPlansForDialog = aiPlanPicker?.plans ?? [];
        const uniqueCts = Array.from(new Set(allPickerPlansForDialog.map(p => p.coverageType))).filter(Boolean);
        const activeCt = planPickerFilter.ct;
        const searchQ = planPickerFilter.search.toLowerCase().trim();

        const visibleIndices = allPickerPlansForDialog
          .map((p, i) => ({ p, i }))
          .filter(({ p }) => {
            if (activeCt !== "all" && p.coverageType !== activeCt) return false;
            if (searchQ) {
              const hay = [p.planName, p.carrier, p.planType, p.planData?.deductibleIndivIN].join(" ").toLowerCase();
              if (!hay.includes(searchQ)) return false;
            }
            return true;
          });

        const maxPlanNum = Math.max(
          6,
          ...(aiPlanPicker?.assignments ?? [])
            .filter(a => a && typeof a === "object")
            .map(a => (a as any).planNum)
        );

        return (
          <Dialog open={!!aiPlanPicker} onOpenChange={(open) => { if (!open) setAiPlanPicker(null); }}>
            <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
              <DialogHeader className="shrink-0 pb-0">
                <DialogTitle className="text-sm font-semibold">
                  {allPickerPlansForDialog.length} plan{allPickerPlansForDialog.length !== 1 ? "s" : ""} found — assign to columns
                </DialogTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Filter by type, search by name, then assign each plan to a column or skip it.
                </p>
              </DialogHeader>

              {/* Filter toolbar */}
              <div className="shrink-0 flex flex-col gap-2 pt-2">
                {/* Coverage type pills */}
                {uniqueCts.length > 1 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[{ value: "all", label: `All (${allPickerPlansForDialog.length})` }, ...uniqueCts.map(ct => ({
                      value: ct,
                      label: `${COVERAGE_TYPES.find(c => c.value === ct)?.label ?? ct} (${allPickerPlansForDialog.filter(p => p.coverageType === ct).length})`
                    }))].map(tab => (
                      <button
                        key={tab.value}
                        onClick={() => setPlanPickerFilter(f => ({ ...f, ct: tab.value }))}
                        className={cn(
                          "px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors",
                          activeCt === tab.value
                            ? "bg-[#5333FC] text-white border-[#5333FC]"
                            : "bg-white text-slate-600 border-slate-200 hover:border-[#5333FC] hover:text-[#5333FC]"
                        )}
                      >
                        {tab.label}
                      </button>
                    ))}
                    {activeCt !== "all" && (
                      <button
                        onClick={() => {
                          setAiPlanPicker(prev => {
                            if (!prev) return prev;
                            const next = [...prev.assignments];
                            allPickerPlansForDialog.forEach((p, i) => {
                              if (p.coverageType === activeCt) next[i] = "";
                            });
                            return { ...prev, assignments: next };
                          });
                        }}
                        className="ml-auto text-[10px] text-slate-400 hover:text-rose-600 transition-colors px-1"
                      >
                        Skip all {COVERAGE_TYPES.find(c => c.value === activeCt)?.label ?? activeCt}
                      </button>
                    )}
                  </div>
                )}
                {/* Search */}
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                  <Input
                    className="pl-8 h-8 text-xs"
                    placeholder="Search by plan name, carrier, deductible…"
                    value={planPickerFilter.search}
                    onChange={e => setPlanPickerFilter(f => ({ ...f, search: e.target.value }))}
                  />
                </div>
              </div>

              {/* Plan list */}
              <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 py-1">
                {visibleIndices.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center py-6">No plans match your filter.</p>
                )}
                {visibleIndices.map(({ p: plan, i }) => {
                  const assignment = aiPlanPicker!.assignments[i];
                  const selectVal = assignment && typeof assignment === "object"
                    ? `${(assignment as any).planNum}:${(assignment as any).role}`
                    : "";
                  const hasBothRates =
                    Object.values(plan.tiers ?? {}).some((t: any) => t?.currentRate != null && t?.currentRate !== "") &&
                    Object.values(plan.tiers ?? {}).some((t: any) => t?.renewalRate != null && t?.renewalRate !== "");

                  return (
                    <div
                      key={i}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5 rounded-md border transition-colors",
                        assignment ? "border-[#5333FC]/40 bg-[#5333FC]/5" : "border-border bg-muted/30"
                      )}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[9px] font-medium uppercase tracking-wide text-muted-foreground bg-muted px-1.5 py-0.5 rounded shrink-0">
                            {COVERAGE_TYPES.find(c => c.value === plan.coverageType)?.label ?? plan.coverageType}
                          </span>
                          {hasBothRates && (
                            <span className="text-[9px] font-medium bg-teal-50 text-teal-700 border border-teal-100 px-1.5 py-0.5 rounded shrink-0">
                              Current + Renewal
                            </span>
                          )}
                          <span className="text-xs font-medium leading-snug truncate">
                            {plan.planName || plan.carrier || `Plan ${i + 1}`}
                          </span>
                        </div>
                        <div className="text-[10px] text-muted-foreground mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                          <span>{[plan.carrier, plan.planType].filter(Boolean).join(" · ")}</span>
                          {plan.planData?.deductibleIndivIN && (
                            <span>Ded: <span className="font-medium text-slate-600">{plan.planData.deductibleIndivIN}</span></span>
                          )}
                          {plan.planData?.oopMaxIndivIN && (
                            <span>OOP: <span className="font-medium text-slate-600">{plan.planData.oopMaxIndivIN}</span></span>
                          )}
                          {(() => {
                            const cur = plan.tiers?.single?.currentRate;
                            const ren = plan.tiers?.single?.renewalRate;
                            const prop = plan.tiers?.single?.proposedRate;
                            if (cur != null && ren != null) return (
                              <span>EE: <span className="font-medium text-slate-600">${Number(cur).toFixed(2)}</span> → <span className="font-medium text-slate-600">${Number(ren).toFixed(2)}</span>/mo</span>
                            );
                            const rate = cur ?? ren ?? prop;
                            return rate != null ? (
                              <span>EE: <span className="font-medium text-slate-600">${Number(rate).toFixed(2)}/mo</span></span>
                            ) : null;
                          })()}
                        </div>
                      </div>
                      <select
                        className="text-xs border border-border rounded px-2 py-1 bg-background shrink-0 max-w-[200px]"
                        value={selectVal}
                        onChange={e => {
                          const val = e.target.value;
                          setAiPlanPicker(prev => {
                            if (!prev) return prev;
                            const next = [...prev.assignments];
                            if (!val) {
                              next[i] = "";
                            } else {
                              const [pn, ...rest] = val.split(":");
                              next[i] = { planNum: parseInt(pn), role: rest.join(":") as Role };
                            }
                            return { ...prev, assignments: next };
                          });
                        }}
                      >
                        <option value="">Skip</option>
                        {Array.from({ length: maxPlanNum }, (_, n) => n + 1).map(pn => (
                          <optgroup key={pn} label={`Plan ${pn}`}>
                            {ALL_ROLES.map((r, ri) => (
                              <option key={r.value} value={`${pn}:${r.value}`}>
                                {analysis.noCurrentCarrier ? `Proposed ${ri + 1}` : `Plan ${pn} — ${r.label}`}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>

              <div className="shrink-0 flex justify-between items-center pt-3 border-t gap-2">
                <p className="text-[10px] text-muted-foreground">
                  {aiPlanPicker?.assignments.filter(Boolean).length ?? 0} of {allPickerPlansForDialog.length} plan(s) assigned
                  {searchQ || activeCt !== "all" ? ` · showing ${visibleIndices.length}` : ""}
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="text-xs" onClick={() => setAiPlanPicker(null)}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    className="text-xs bg-[#5333FC] hover:bg-[#5333FC]/90 text-white"
                    onClick={applyAiPlanPicker}
                    disabled={!aiPlanPicker?.assignments.some(Boolean)}
                  >
                    Apply
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        );
      })()}

      {/* Employer Contribution Modal */}
      <Dialog open={!!contribModal} onOpenChange={(open) => { if (!open) setContribModal(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-teal-600" />
              Employer Contribution — {contribModal?.label}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-1">
            {/* Type toggle */}
            <div className="flex rounded-md border overflow-hidden">
              {(["pct", "flat"] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setContribDraft(d => ({ ...d, type: t }))}
                  className={cn(
                    "flex-1 py-1.5 text-xs font-medium transition-colors",
                    contribDraft.type === t
                      ? "bg-[#5333FC] text-white"
                      : "text-muted-foreground hover:bg-muted"
                  )}
                >
                  {t === "pct" ? "% of Premium" : "$/mo per EE"}
                </button>
              ))}
            </div>

            {/* Value input */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                {contribDraft.type === "pct"
                  ? <Percent className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  : <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">$</span>
                }
                <Input
                  type="number"
                  min="0"
                  max={contribDraft.type === "pct" ? 100 : undefined}
                  step="0.01"
                  placeholder={contribDraft.type === "pct" ? "e.g. 50" : "e.g. 250"}
                  value={contribDraft.value}
                  onChange={e => setContribDraft(d => ({ ...d, value: e.target.value }))}
                  className="pl-8 text-sm"
                />
              </div>
              <Button size="sm" onClick={applyContribution} className="bg-[#5333FC] hover:bg-[#5333FC]/90 text-white shrink-0">
                Apply
              </Button>
            </div>

            {/* Apply to all plans (% only) */}
            {contribDraft.type === "pct" && (
              <div className="rounded-md bg-blue-50 border border-blue-200 p-3 space-y-2">
                <p className="text-xs text-blue-700 leading-snug">
                  Converts <strong>{contribDraft.value || "X"}%</strong> to a flat dollar amount based on the lowest-cost in-force single rate, then applies that same dollar contribution across all plan groups and benefit lines.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full text-xs border-blue-300 text-blue-700 hover:bg-blue-100 gap-1.5"
                  onClick={applyContribToAll}
                  disabled={!contribDraft.value || parseFloat(contribDraft.value) <= 0}
                >
                  <ChevronsRight className="h-3.5 w-3.5" />
                  Apply {contribDraft.value || "X"}% to All Plans
                </Button>
              </div>
            )}

            {/* Remove existing */}
            {contributions[contribModal?.key ?? ""] && (
              <button
                onClick={() => removeContribution(contribModal!.key)}
                className="text-xs text-destructive hover:underline w-full text-center"
              >
                Remove contribution
              </button>
            )}
          </div>
        </DialogContent>
      </Dialog>


      {/* ── Push to Sold Dialog ──────────────────────────────────────────────── */}
      <Dialog open={pushToSoldOpen} onOpenChange={setPushToSoldOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" /> Congratulations — {analysis?.groupName} is Sold!
            </DialogTitle>
            <DialogDescription>
              Review the sold plans and enrollment action items, then send yourself this summary. The quote will be marked as <strong>Sold</strong>.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto space-y-4 py-2 pr-1">
            {/* Plans sold */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Plans Sold</p>
              <div className="space-y-1">
                {(() => {
                  const allRows = Object.entries(drafts).flatMap(([key, roleDrafts]) => {
                    const [coverageType] = key.split(":");
                    return Object.entries(roleDrafts)
                      .filter(([, d]) => !!d.carrier)
                      .map(([role, d]) => ({ key, coverageType, role, d }));
                  });
                  const selectedRows = allRows.filter(({ d }) => d.isSelected);
                  const rows = selectedRows.length > 0 ? selectedRows : allRows;
                  return rows.map(({ key, coverageType, role, d }) => {
                    const roleInfo = ALL_ROLES.find(r => r.value === role);
                    const proposed = Object.values(d.tiers).reduce((s, t) => {
                      const c = parseFloat(t.count || "0") || 0;
                      const r = parseFloat(t.proposedRate || "0") || 0;
                      return s + c * r;
                    }, 0);
                    const ctLabel = COVERAGE_TYPES.find(c => c.value === coverageType)?.label ?? coverageType;
                    return (
                      <div key={`${key}:${role}`} className="flex items-center gap-2 text-sm py-1 px-2 rounded-md bg-emerald-50/60 border border-emerald-100">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span className="font-medium">{ctLabel}</span>
                        <span className="text-muted-foreground">·</span>
                        <span>{d.carrier}{d.planType ? ` (${d.planType})` : ""}</span>
                        {!d.isSelected && selectedRows.length === 0 && (
                          <span className="text-xs text-muted-foreground ml-1">({roleInfo?.label ?? role})</span>
                        )}
                        {proposed > 0 && <span className="ml-auto text-xs font-medium text-emerald-700">${proposed.toLocaleString("en-US", { maximumFractionDigits: 0 })}/mo</span>}
                      </div>
                    );
                  });
                })()}
              </div>
            </div>

            {/* Enrollment docs */}
            {(() => {
              const carriers = [...new Set(
                Object.values(drafts).flatMap(rd => Object.values(rd).map(d => d.carrier?.trim().toLowerCase() ?? "")).filter(Boolean)
              )];
              const docs = allCarrierDocs.filter(d =>
                carriers.some(n => d.carrierName.toLowerCase().includes(n) || n.includes(d.carrierName.toLowerCase())) &&
                ["enrollment_form", "underwriting_guidelines", "producer_guide"].includes(d.category)
              );
              if (docs.length === 0) return null;
              return (
                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Enrollment Documents to Submit</p>
                  <div className="flex flex-wrap gap-1.5">
                    {docs.map(doc => (
                      <span key={doc.id} className="inline-flex items-center gap-1 text-xs bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">
                        <FileText className="h-3 w-3" /> {doc.title}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1.5">Complete and submit these forms to each carrier to finalize coverage.</p>
                </div>
              );
            })()}

            {/* Email composer */}
            <div className="space-y-3 border rounded-lg p-3 bg-muted/20">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Email Summary to Broker</p>
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">To</label>
                <Input
                  value={soldEmailTo}
                  onChange={e => setSoldEmailTo(e.target.value)}
                  placeholder="your@email.com"
                  className="text-sm h-8"
                />
                {soldEmailTo === "" && (
                  <p className="text-xs text-amber-600">No account email found — enter your broker email manually.</p>
                )}
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">Subject</label>
                <Input
                  value={soldEmailSubject}
                  onChange={e => setSoldEmailSubject(e.target.value)}
                  className="text-sm h-8"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">Body</label>
                <Textarea
                  value={soldEmailBody}
                  onChange={e => setSoldEmailBody(e.target.value)}
                  rows={10}
                  className="text-sm font-mono resize-none"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="pt-2 shrink-0">
            <Button variant="outline" onClick={() => setPushToSoldOpen(false)}>Cancel</Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
              disabled={soldMarkingDone}
              onClick={handleMarkSold}
            >
              <Send className="h-4 w-4" />
              Mark as Sold &amp; Send Summary
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Plan Details Drawer ── */}
      <Sheet open={!!detailsKey} onOpenChange={(o) => !o && setDetailsKey(null)}>
        <SheetContent side="right" className="w-full sm:max-w-sm overflow-y-auto p-0">
          {(() => {
            if (!detailsKey || !analysis) return null;
            const { ct, planNum, role } = detailsKey;
            const key = dk(ct, planNum);
            const ctDrafts = drafts[key] ?? allEmptyRoles();
            const ctIds = existingIds[key] ?? Object.fromEntries(ALL_ROLES.map(r => [r.value, undefined]));
            const ctVisibleRoles = visibleRolesByCt[ct] ?? ["current"];
            const altRoles = ctVisibleRoles.filter(r => !(ctDrafts[r]?.isCurrentPlan ?? r === "current"));
            const inForceRoles = ctVisibleRoles.filter(r => ctDrafts[r]?.isCurrentPlan ?? r === "current");
            const ifDraft = inForceRoles.length > 0 ? (ctDrafts[inForceRoles[0]] ?? emptyDraft()) : undefined;
            let bestAltRole: string | null = null;
            let bestAltMonthly = Infinity;
            for (const r of altRoles) {
              const m = calcPremiums(ctDrafts[r] ?? emptyDraft(), ct, ifDraft).proposed;
              if (m > 0 && m < bestAltMonthly) { bestAltMonthly = m; bestAltRole = r; }
            }
            const d = ctDrafts[role] ?? emptyDraft();
            const isRecommended = !!bestAltRole && role === bestAltRole;
            const carrierName = inferCarrierFromPlan(d, getCanonicalCarrierName);
            const logoUrl = getLogoUrl(carrierName);
            const network = d.planData["network"] || d.planType || "—";
            const deductible = d.planData["deductibleInd"] && d.planData["deductibleFamily"]
              ? `${d.planData["deductibleInd"]} / ${d.planData["deductibleFamily"]}`
              : (d.planData["deductible"] || d.planData["deductibleInd"] || "—");
            const annualMax = d.planData["annualMaximum"] || d.planData["annualMax"] || "—";
            const preventiveCare = d.planData["preventiveCare"] || d.planData["preventive"] || "—";
            const coinsurance = d.planData["coinsurance"] || d.planData["basicCoinsurance"] || "—";
            const rateGuarantee = d.rateGuarantee || "—";
            const isEditMode = !summaryView;

            // Plan detail rows from the mockup
            const detailRows = [
              { label: "Network", value: network },
              { label: "Deductible", value: deductible },
              { label: "Annual Maximum", value: annualMax },
              { label: "Preventive Care", value: preventiveCare },
              { label: "Basic Coinsurance", value: coinsurance },
              { label: "Rate Guarantee", value: rateGuarantee },
            ];

            return (
              <div className="flex flex-col h-full">
                {/* Header */}
                <div className="flex items-start justify-between p-5 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    {logoUrl ? (
                      <div className="w-10 h-10 rounded-full border border-slate-100 bg-white flex items-center justify-center overflow-hidden shadow-sm shrink-0">
                        <img src={logoUrl} alt={carrierName} className="max-h-8 max-w-8 object-contain" />
                      </div>
                    ) : carrierName && carrierName !== "Unknown" ? (
                      <div className="w-10 h-10 rounded-full bg-[#5333FC]/10 text-[#5333FC] flex items-center justify-center font-bold text-sm shrink-0">
                        {carrierName.slice(0, 2).toUpperCase()}
                      </div>
                    ) : null}
                    <div>
                      <p className="text-base font-semibold text-slate-800 leading-tight">{d.carrier || "Plan Details"}</p>
                      {isRecommended && (
                        <Badge className="mt-1 bg-emerald-100 text-emerald-700 border-0 text-[10px] font-semibold tracking-wider px-2 py-0.5 hover:bg-emerald-100">
                          RECOMMENDED
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>

                {/* Plan Details */}
                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                  <div>
                    <p className="text-xs font-semibold text-slate-800 mb-3">Plan Details</p>
                    <div className="space-y-0 divide-y divide-slate-100 rounded-lg border border-slate-200/70 overflow-hidden">
                      {detailRows.map(row => (
                        <div key={row.label} className="flex items-center justify-between px-3.5 py-2.5 bg-white hover:bg-slate-50/50 transition-colors">
                          <span className="text-xs text-slate-500">{row.label}</span>
                          <span className="text-xs font-medium text-slate-800 text-right">{row.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div>
                    <p className="text-xs font-semibold text-slate-800 mb-3">Quick Actions</p>
                    <div className="space-y-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full justify-start gap-2 h-9 text-xs text-slate-700"
                        onClick={() => {
                          const cached = cachedParsedPlans[ct];
                          if (!cached?.length) return;
                          setAiPlanPicker({ plans: cached, assignments: buildCachedPickerAssignments(cached) });
                        }}
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-slate-400" /> Replace Quote
                      </Button>
                      <UploadParseButton
                        coverageType={ct}
                        onParsed={(parsed) => { updateDraft(key, role, { ...d, ...parsed }); }}
                        onMultipleParsed={handleMultipleParsed}
                        compact
                      />
                    </div>
                  </div>

                  {/* Edit toggle — link to full edit mode */}
                  {!isEditMode && (
                    <button
                      onClick={() => { setSummaryView(false); setDetailsKey(null); }}
                      className="text-xs text-[#5333FC] hover:underline flex items-center gap-1"
                    >
                      <Pencil className="h-3 w-3" /> Edit plan data
                    </button>
                  )}
                </div>
              </div>
            );
          })()}
        </SheetContent>
      </Sheet>
    </div>
  );
}
