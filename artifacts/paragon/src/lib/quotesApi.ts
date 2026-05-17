const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const API = `${BASE}/api`;

export interface QuoteTier {
  count: number | null;
  currentRate: number | null;
  renewalRate: number | null;
  proposedRate: number | null;
}

export interface QuotePlan {
  id: number;
  quoteAnalysisId: number;
  role: "current" | "alternative1" | "alternative2" | "alternative3" | "alternative4" | "alternative5";
  coverageType: string;
  planNumber: number;
  carrier: string;
  planType: string | null;
  planData: Record<string, unknown>;
  tiers: Record<string, QuoteTier>;
  monthlyPremiumCurrent: number;
  monthlyPremiumRenewal: number;
  monthlyPremiumProposed: number;
  annualPremiumCurrent: number;
  annualPremiumRenewal: number;
  annualPremiumProposed: number;
  rateGuarantee: string | null;
  sourceDocumentName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface QuoteAnalysis {
  id: number;
  groupId: number;
  groupName: string;
  title: string;
  effectiveDate: string | null;
  coverageTypes: string[];
  status: string;
  brokerUserId: string;
  brokerName: string | null;
  brokerageName: string | null;
  analystName: string | null;
  noCurrentCarrier: boolean | null;
  createdAt: string;
  updatedAt: string;
  plans?: QuotePlan[];
}

export interface AiCoverageRec {
  recommendation: string;
  recommendedCarrier: string;
  recommendedPlan: string;
  headline: string;
  monthlySavings: number | null;
  annualSavings: number | null;
  rationale: string;
  considerations: string[];
}

export interface AiRecommendation {
  coverages: Record<string, AiCoverageRec>;
  overallSummary: string;
  totalMonthlySavings: number | null;
  totalAnnualSavings: number | null;
  generatedAt: string;
}

export interface ParsedDocumentData {
  coverageType: string;
  carrier: string;
  planName?: string;
  planType: string;
  rateGuarantee: string;
  planData: Record<string, unknown>;
  tiers: Record<string, QuoteTier>;
}

async function apiFetch(path: string, init?: RequestInit) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`API error ${res.status}`);
  if (res.status === 204) return null;
  return res.json();
}

export const quotesApi = {
  list: (): Promise<QuoteAnalysis[]> => apiFetch("/quotes"),
  create: (data: { groupId: number; groupName: string; title: string; effectiveDate?: string; coverageTypes?: string[]; brokerName?: string; brokerageName?: string; analystName?: string; noCurrentCarrier?: boolean }): Promise<QuoteAnalysis> =>
    apiFetch("/quotes", { method: "POST", body: JSON.stringify(data) }),
  get: (id: number): Promise<QuoteAnalysis & { plans: QuotePlan[] }> => apiFetch(`/quotes/${id}`),
  update: (id: number, data: Partial<QuoteAnalysis>): Promise<QuoteAnalysis> =>
    apiFetch(`/quotes/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  delete: (id: number): Promise<null> =>
    apiFetch(`/quotes/${id}`, { method: "DELETE", headers: {} }),

  createPlan: (quoteId: number, data: Partial<QuotePlan>): Promise<QuotePlan> =>
    apiFetch(`/quotes/${quoteId}/plans`, { method: "POST", body: JSON.stringify(data) }),
  updatePlan: (quoteId: number, planId: number, data: Partial<QuotePlan>): Promise<QuotePlan> =>
    apiFetch(`/quotes/${quoteId}/plans/${planId}`, { method: "PUT", body: JSON.stringify(data) }),
  deletePlan: (quoteId: number, planId: number): Promise<null> =>
    apiFetch(`/quotes/${quoteId}/plans/${planId}`, { method: "DELETE", headers: {} }),

  parseDocument: async (file: File, coverageHint?: string): Promise<{ success: boolean; plans: ParsedDocumentData[]; fileName: string }> => {
    const form = new FormData();
    form.append("file", file);
    if (coverageHint) form.append("coverageHint", coverageHint);
    const res = await fetch(`${API}/quotes/parse-document`, { method: "POST", body: form });
    if (!res.ok) throw new Error(`Parse error ${res.status}`);
    return res.json();
  },

  parseDocumentStream: async (
    file: File,
    coverageHint: string | undefined,
    onProgress: (planCount: number) => void
  ): Promise<ParsedDocumentData[]> => {
    const form = new FormData();
    form.append("file", file);
    if (coverageHint) form.append("coverageHint", coverageHint);
    const response = await fetch(`${API}/quotes/parse-document-stream`, { method: "POST", body: form });
    if (!response.ok) throw new Error(`Parse error ${response.status}`);
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const parts = buf.split("\n\n");
      buf = parts.pop() ?? "";
      for (const part of parts) {
        if (!part.startsWith("data: ")) continue;
        try {
          const data = JSON.parse(part.slice(6));
          if (data.type === "progress") onProgress(data.planCount as number);
          if (data.type === "done") return (data.plans ?? []) as ParsedDocumentData[];
          if (data.type === "error") throw new Error((data.error as string) ?? "Parse failed");
        } catch (e) {
          if (e instanceof Error && e.message !== "Unexpected end of JSON input") throw e;
        }
      }
    }
    return [];
  },

  generateAiRecommendation: (quoteId: number): Promise<AiRecommendation> =>
    apiFetch(`/quotes/${quoteId}/ai-recommendation`, { method: "POST" }),
  getAiRecommendation: (quoteId: number): Promise<AiRecommendation | null> =>
    apiFetch(`/quotes/${quoteId}/ai-recommendation`),

  parseDocumentUrl: async (url: string, coverageHint?: string): Promise<{ success: boolean; plans: ParsedDocumentData[]; fileName: string }> => {
    const res = await fetch(`${API}/quotes/parse-document-url`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, coverageHint }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error ?? `Parse error ${res.status}`);
    }
    return res.json();
  },
};

export const COVERAGE_TYPES = [
  { value: "medical", label: "Medical" },
  { value: "dental", label: "Dental" },
  { value: "vision", label: "Vision" },
  { value: "life", label: "Basic Life AD&D" },
  { value: "std", label: "Short-Term Disability" },
  { value: "ltd", label: "Long-Term Disability" },
  { value: "vol_life", label: "Voluntary Life" },
  { value: "vol_ci", label: "Critical Illness" },
  { value: "vol_accident", label: "Accident" },
  { value: "vol_hospital", label: "Hospital" },
] as const;

export const COVERAGE_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  COVERAGE_TYPES.map(ct => [ct.value, ct.label])
);

export const COVERAGE_BADGE_COLORS: Record<string, string> = {
  medical: "bg-blue-50 text-blue-700 border-blue-200",
  dental: "bg-teal-50 text-teal-700 border-teal-200",
  vision: "bg-violet-50 text-violet-700 border-violet-200",
  life: "bg-amber-50 text-amber-700 border-amber-200",
  std: "bg-orange-50 text-orange-700 border-orange-200",
  ltd: "bg-rose-50 text-rose-700 border-rose-200",
  vol_life: "bg-yellow-50 text-yellow-700 border-yellow-200",
  vol_ci: "bg-pink-50 text-pink-700 border-pink-200",
  vol_accident: "bg-red-50 text-red-700 border-red-200",
  vol_hospital: "bg-indigo-50 text-indigo-700 border-indigo-200",
};

export const COVERAGE_PLAN_FIELDS: Record<string, Array<{ key: string; label: string; type?: string }>> = {
  medical: [
    { key: "fundingType", label: "Funding Type", type: "text" },
    { key: "hsaEligible", label: "HSA Eligible", type: "text" },
    { key: "deductibleType", label: "Deductible Type", type: "text" },
    { key: "deductibleIndivIN", label: "Deductible – Indiv. (In-Network)" },
    { key: "deductibleFamilyIN", label: "Deductible – Family (In-Network)" },
    { key: "deductibleIndivOON", label: "Deductible – Indiv. (Out-of-Network)" },
    { key: "deductibleFamilyOON", label: "Deductible – Family (Out-of-Network)" },
    { key: "oopMaxIndivIN", label: "OOP Max – Indiv. (In-Network)" },
    { key: "oopMaxFamilyIN", label: "OOP Max – Family (In-Network)" },
    { key: "oopMaxIndivOON", label: "OOP Max – Indiv. (Out-of-Network)" },
    { key: "oopMaxFamilyOON", label: "OOP Max – Family (Out-of-Network)" },
    { key: "coinsuranceIN", label: "Coinsurance (In-Network)", type: "pct" },
    { key: "coinsuranceOON", label: "Coinsurance (Out-of-Network)", type: "pct" },
    { key: "pcpCopay", label: "PCP Copay" },
    { key: "specialistCopay", label: "Specialist Copay" },
    { key: "urgentCareCopay", label: "Urgent Care Copay" },
    { key: "erCopay", label: "ER Copay" },
    { key: "preventiveCare", label: "Preventive Care", type: "text" },
    { key: "rxTier1", label: "Rx Tier 1" },
    { key: "rxTier2", label: "Rx Tier 2" },
    { key: "rxTier3", label: "Rx Tier 3" },
    { key: "rxTier4", label: "Rx Tier 4" },
    { key: "rateGuarantee", label: "Rate Guarantee", type: "text" },
  ],
  dental: [
    { key: "annualDeductibleIndividual", label: "Deductible / Individual" },
    { key: "annualDeductibleFamily", label: "Deductible / Family" },
    { key: "annualMaximum", label: "Annual Maximum" },
    { key: "preventiveCoinsurance", label: "Preventive Coinsurance", type: "pct" },
    { key: "basicCoinsurance", label: "Basic Coinsurance", type: "pct" },
    { key: "majorCoinsurance", label: "Major Coinsurance", type: "pct" },
    { key: "orthodontiaCoinsurance", label: "Orthodontia Coinsurance", type: "pct" },
    { key: "orthodontiaMaximum", label: "Orthodontia Maximum" },
    { key: "rolloverBenefit", label: "Rollover Benefit", type: "text" },
    { key: "implantIncluded", label: "Implants Included", type: "text" },
    { key: "rateGuarantee", label: "Rate Guarantee", type: "text" },
  ],
  vision: [
    { key: "examCopay", label: "Exam Copay" },
    { key: "materialsCopay", label: "Materials Copay" },
    { key: "examFrequency", label: "Exam Frequency (mos)" },
    { key: "lensFrequency", label: "Lens Frequency (mos)" },
    { key: "frameFrequency", label: "Frame Frequency (mos)" },
    { key: "frameAllowance", label: "Frame Allowance" },
    { key: "contactAllowance", label: "Contact Allowance" },
    { key: "rateGuarantee", label: "Rate Guarantee", type: "text" },
  ],
  life: [
    { key: "benefit", label: "Benefit Structure", type: "text" },
    { key: "lifeMaximum", label: "Life Maximum" },
    { key: "adndMaximum", label: "AD&D Maximum" },
    { key: "guaranteedIssue", label: "Guaranteed Issue" },
    { key: "reductionSchedule", label: "Reduction Schedule", type: "text" },
    { key: "lifeRate", label: "Life Rate (per $1,000)" },
    { key: "adndRate", label: "AD&D Rate (per $1,000)" },
    { key: "rateGuarantee", label: "Rate Guarantee", type: "text" },
    { key: "class1Label", label: "Class 1 Name", type: "text" },
    { key: "class1Benefit", label: "Class 1 Benefit", type: "text" },
    { key: "class1Maximum", label: "Class 1 Maximum" },
    { key: "class1GI", label: "Class 1 GI" },
    { key: "class2Label", label: "Class 2 Name", type: "text" },
    { key: "class2Benefit", label: "Class 2 Benefit", type: "text" },
    { key: "class2Maximum", label: "Class 2 Maximum" },
    { key: "class2GI", label: "Class 2 GI" },
  ],
  std: [
    { key: "benefitPercentage", label: "Benefit %", type: "pct" },
    { key: "maximumWeeklyBenefit", label: "Max Weekly Benefit" },
    { key: "eliminationAccident", label: "Elimination – Accident (days)" },
    { key: "eliminationSickness", label: "Elimination – Sickness (days)" },
    { key: "benefitDuration", label: "Benefit Duration", type: "text" },
    { key: "rateGuarantee", label: "Rate Guarantee", type: "text" },
  ],
  ltd: [
    { key: "benefitPercentage", label: "Benefit %", type: "pct" },
    { key: "maximumMonthlyBenefit", label: "Max Monthly Benefit" },
    { key: "eliminationPeriod", label: "Elimination Period (days)" },
    { key: "benefitDuration", label: "Benefit Duration", type: "text" },
    { key: "definition", label: "Disability Definition", type: "text" },
    { key: "rateGuarantee", label: "Rate Guarantee", type: "text" },
  ],
  vol_life: [
    { key: "eeIncrement", label: "EE Increment" },
    { key: "eeGI", label: "EE Guaranteed Issue" },
    { key: "eeMaximum", label: "EE Maximum" },
    { key: "spouseIncrement", label: "Spouse Increment" },
    { key: "spouseGI", label: "Spouse Guaranteed Issue" },
    { key: "spouseMaximum", label: "Spouse Maximum" },
    { key: "childIncrement", label: "Child Increment" },
    { key: "childGI", label: "Child Guaranteed Issue" },
    { key: "rateGuarantee", label: "Rate Guarantee", type: "text" },
  ],
  vol_ci: [
    { key: "coveredIllnesses", label: "Covered Illnesses", type: "text" },
    { key: "wellnessBenefit", label: "Wellness Benefit", type: "text" },
    { key: "lifetimePayout", label: "Lifetime Payout", type: "text" },
    { key: "rateGuarantee", label: "Rate Guarantee", type: "text" },
  ],
  vol_accident: [
    { key: "coverage24hr", label: "24-Hour Coverage", type: "text" },
    { key: "hospitalAdmission", label: "Hospital Admission" },
    { key: "hospitalDaily", label: "Hospital Daily Confinement" },
    { key: "accidentalDeath", label: "Accidental Death" },
    { key: "healthScreening", label: "Health Screening", type: "text" },
    { key: "rateGuarantee", label: "Rate Guarantee", type: "text" },
  ],
  vol_hospital: [
    { key: "dailyBenefit", label: "Daily Benefit" },
    { key: "admissionBenefit", label: "Admission Benefit" },
    { key: "icuBenefit", label: "ICU Benefit" },
    { key: "surgeryBenefit", label: "Surgery Benefit" },
    { key: "rateGuarantee", label: "Rate Guarantee", type: "text" },
  ],
};

/** Coverage types that use a single composite rate (one rate × total enrolled lives).
 *  Everything else uses 4 tiers: Single / EE+Spouse / EE+Child(ren) / Family. */
export const COMPOSITE_COVERAGE_TYPES = new Set(["life", "std", "ltd", "vol_life"]);

export const TIER_LABELS: Record<string, string> = {
  single: "Single",
  eeSpouse: "EE + Spouse",
  eeChild: "EE + Child(ren)",
  family: "Family",
};

export const TIER_LABELS_SHORT: Record<string, string> = {
  single: "EE",
  eeSpouse: "ESP",
  eeChild: "ECH",
  family: "FAM",
};

export function computeMonthlyPremium(tiers: Record<string, QuoteTier>, rateKey: "currentRate" | "renewalRate" | "proposedRate"): number {
  return Object.values(tiers).reduce((sum, t) => sum + (t.count ?? 0) * (t[rateKey] ?? 0), 0);
}

const CARRIER_NAME_PREFIXES = [
  /^unitedhealthcare\s+/i,
  /^aetna\s+/i,
  /^cigna\s+/i,
  /^humana\s+/i,
  /^kaiser\s*permanente\s+/i,
  /^anthem\s*(blue\s*cross\s*)?(blue\s*shield\s*)?/i,
  /^blue\s*cross\s*blue\s*shield(\s+of\s+\w+(\s+\w+)*)?\s+/i,
  /^bcbsm?\s+/i,
  /^metlife\s+/i,
  /^guardian\s+/i,
  /^delta\s*dental\s+/i,
  /^sunlife\s+/i,
  /^sun\s+life\s+/i,
  /^lincoln\s+(financial\s+)?/i,
  /^principal\s+/i,
  /^unum\s+/i,
  /^vsp\s+/i,
  /^eyemed\s+/i,
  /^mutual\s+of\s+omaha\s+/i,
  /^the\s+standard\s+/i,
];

const PLAN_TYPE_ACRONYMS = ["PPO", "HMO", "EPO", "POS", "HDHP", "HSA", "FSA", "HRA", "ASO", "PDP", "MAPD", "MA"];

export function normalizePlanType(raw: string | null | undefined): string {
  if (raw == null) return "";
  const s = String(raw);
  if (!s.trim()) return "";
  let name = s.trim();
  for (const prefix of CARRIER_NAME_PREFIXES) {
    const stripped = name.replace(prefix, "").trim();
    if (stripped.length > 0 && stripped !== name) {
      name = stripped;
      break;
    }
  }
  // Strip trailing standalone " Network" that carriers append inconsistently
  // e.g. "EyeMed Insight Network" → "EyeMed Insight" to match "EyeMed Insight"
  name = name.replace(/\s+network\s*$/i, "").trim();
  const titleCased = name.toLowerCase().replace(/\b([a-z])/g, c => c.toUpperCase());
  return titleCased.replace(/\b(\w+)\b/g, word => {
    const up = word.toUpperCase();
    return PLAN_TYPE_ACRONYMS.includes(up) ? up : word;
  });
}

/**
 * Fields whose values represent dollar amounts.
 * When the raw value is a pure number (with or without a $ prefix / thousands commas),
 * normalizeFieldValue will rewrite it to a canonical "$N" or "$N,NNN" form so the
 * export spreadsheet never shows bare "10" next to "$10" or "$10.00".
 */
const DOLLAR_FIELD_KEYS = new Set([
  // Vision
  "examCopay", "materialsCopay", "frameAllowance", "contactAllowance",
  // Dental
  "annualDeductibleIndividual", "annualDeductibleFamily", "annualMaximum", "orthodontiaMaximum",
  // Medical copays / deductibles / OOP
  "pcpCopay", "specialistCopay", "urgentCareCopay", "erCopay",
  "rxTier1", "rxTier2", "rxTier3", "rxTier4",
  "deductibleIndivIN", "deductibleFamilyIN", "deductibleIndivOON", "deductibleFamilyOON",
  "oopMaxIndivIN", "oopMaxFamilyIN", "oopMaxIndivOON", "oopMaxFamilyOON",
  // Life
  "lifeMaximum", "adndMaximum", "guaranteedIssue",
  "class1Maximum", "class2Maximum", "class1GI", "class2GI",
  // STD / LTD
  "maximumWeeklyBenefit", "maximumMonthlyBenefit",
  // Voluntary life
  "eeIncrement", "eeGI", "eeMaximum",
  "spouseIncrement", "spouseGI", "spouseMaximum",
  "childIncrement", "childGI",
  // Voluntary accident / hospital
  "hospitalAdmission", "hospitalDaily", "accidentalDeath",
  "dailyBenefit", "admissionBenefit", "icuBenefit", "surgeryBenefit",
]);

/** Format a raw string as a clean dollar amount when it is a pure number (e.g. "10" or "$10.00"). */
function tryFormatDollar(raw: string): string {
  const trimmed = raw.trim();
  // Only convert pure numeric values: optional $ prefix, optional thousands commas, optional 2-decimal fraction
  if (!/^\$?[\d,]+(\.\d{1,2})?$/.test(trimmed)) return trimmed;
  const n = parseFloat(trimmed.replace(/[$,]/g, ""));
  if (isNaN(n)) return trimmed;
  const whole = Math.round(n * 100) === n * 100 && n % 1 === 0;
  const formatted = new Intl.NumberFormat("en-US").format(whole ? Math.round(n) : n);
  return `$${formatted}`;
}

/**
 * Normalize field values that AI parsing may return in inconsistent forms.
 * Applied at display/export time so raw stored values don't need to be rewritten.
 */
export function normalizeFieldValue(key: string, val: string): string {
  if (key === "preventiveCare") {
    const s = val.trim();
    // Strip any " in-network" / " in network" / " (in-network)" suffix, case-insensitive
    const cleaned = s.replace(/\s*[\(\[]?in[\s-]?network[\)\]]?$/i, "").trim();
    // Canonicalize "100% covered" / "100% in-network" → "Covered 100%"
    if (/^100%/i.test(cleaned)) return "Covered 100%";
    return cleaned || val;
  }
  // Normalize dollar-amount fields so "$10", "10", "$10.00" all render as "$10"
  if (DOLLAR_FIELD_KEYS.has(key)) return tryFormatDollar(val);
  return val;
}

export function formatCurrency(n: number | null | undefined): string {
  if (n == null || isNaN(n)) return "—";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
}

export function formatPct(n: number | null | undefined): string {
  if (n == null || isNaN(n)) return "—";
  if (Math.abs(n) <= 1 && n !== 0) return `${(n * 100).toFixed(0)}%`;
  return `${n % 1 === 0 ? n.toFixed(0) : n.toFixed(1)}%`;
}
