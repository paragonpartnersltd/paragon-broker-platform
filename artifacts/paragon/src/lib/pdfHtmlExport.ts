import {
  QuoteAnalysis,
  QuotePlan,
  COVERAGE_TYPES,
  COVERAGE_PLAN_FIELDS,
  COMPOSITE_COVERAGE_TYPES,
  formatCurrency,
  formatPct,
  normalizePlanType,
  normalizeFieldValue,
} from "./quotesApi";

// ── Role metadata ─────────────────────────────────────────────────────────────

const ROLE_ORDER = ["current", "alternative1", "alternative2", "alternative3"];

const ROLE_LABELS: Record<string, { full: string; short: string }> = {
  current:      { full: "Current / Renewal",  short: "Current"  },
  alternative1: { full: "Alternative 1",       short: "Alt 1"    },
  alternative2: { full: "Alternative 2",       short: "Alt 2"    },
  alternative3: { full: "Alternative 3",       short: "Alt 3"    },
};

const COL_TINTS: Record<string, string> = {
  current:      "#fff",
  alternative1: "#fff",
  alternative2: "#fff",
  alternative3: "#fff",
};

const COL_LABEL_COLORS: Record<string, string> = {
  current:      "#5333FC",
  alternative1: "#059669",
  alternative2: "#d97706",
  alternative3: "#dc2626",
};

const CURRENT_CELL_BG = "#fff";

const TIER_LABELS_PDF: Record<string, string> = {
  single:   "Employee Only",
  eeSpouse: "Employee + Spouse",
  eeChild:  "Employee + Child(ren)",
  family:   "Employee + Family",
};

// ── Carrier brand colors ───────────────────────────────────────────────────────

const CARRIER_BRAND_COLORS: [string, string][] = [
  ["unum",            "#0b1c2e"],
  ["guardian",        "#007a5e"],
  ["bcbs",            "#005eb8"],
  ["blue cross",      "#005eb8"],
  ["principal",       "#c8102e"],
  ["equitable",       "#003366"],
  ["mutual of omaha", "#005a8b"],
  ["lincoln",         "#c8102e"],
  ["vsp",             "#005eb8"],
];

function carrierBrandColor(carrier: string): string {
  const low = (carrier ?? "").toLowerCase();
  for (const [key, color] of CARRIER_BRAND_COLORS) {
    if (low.includes(key)) return color;
  }
  return "#0b1c2e";
}

// ── Data helpers ───────────────────────────────────────────────────────────────

function getPlan(plans: QuotePlan[], ct: string, planNum: number, role: string): QuotePlan | undefined {
  return plans.find(p => p.coverageType === ct && (p.planNumber ?? 1) === planNum && p.role === role);
}

function getUsedRoles(plans: QuotePlan[]): string[] {
  const used = new Set(plans.map(p => p.role));
  return ROLE_ORDER.filter(r => used.has(r as any));
}

function getPlanNumbers(plans: QuotePlan[], ct: string): number[] {
  const nums = new Set<number>();
  plans.filter(p => p.coverageType === ct).forEach(p => nums.add(p.planNumber ?? 1));
  const arr = Array.from(nums).sort((a, b) => a - b);
  return arr.length > 0 ? arr : [1];
}

function calcMonthly(plan: QuotePlan | undefined, rateKey: "currentRate" | "renewalRate" | "proposedRate"): number {
  if (!plan) return 0;
  let total = 0;
  for (const t of Object.values((plan.tiers as any) ?? {})) {
    const tier = t as any;
    const rate = parseFloat(String(tier[rateKey])) || 0;
    if (!rate) continue;
    const wbv     = parseFloat(String(tier.weeklyBenefitVolume ?? "")) || 0;
    const lifeVol = parseFloat(String(tier.lifeVolume ?? "")) || 0;
    const ltdPay  = parseFloat(String(tier.monthlyPayroll ?? "")) || 0;
    if (wbv > 0)          total += (wbv / 10) * rate;
    else if (lifeVol > 0) total += (lifeVol / 1000) * rate;
    else if (ltdPay > 0)  total += (ltdPay / 100) * rate;
    else                  total += (parseFloat(String(tier.count)) || 0) * rate;
  }
  return total;
}

/**
 * Compute monthly premium for an alt plan using the current plan's enrollment counts.
 * Mirrors calcPremiums() in QuoteDetail.tsx: iterates the current plan's tiers,
 * looks up the rate from the alt plan, multiplies count × rate.
 */
function calcMonthlyAlt(altPlan: QuotePlan | undefined, currPlan: QuotePlan | undefined): number {
  if (!altPlan) return 0;
  // If the alt plan itself has counts (e.g. imported), use them directly
  const selfTotal = calcMonthly(altPlan, "proposedRate");
  if (selfTotal > 0) return selfTotal;
  // Otherwise fall back to current plan enrollment × alt rates
  if (!currPlan) return 0;
  let total = 0;
  const altTiers  = (altPlan.tiers  as any) ?? {};
  const currTiers = (currPlan.tiers as any) ?? {};
  const allKeys = new Set([...Object.keys(altTiers), ...Object.keys(currTiers)]);
  for (const tierKey of allKeys) {
    const altTier  = altTiers[tierKey]  as any;
    const currTier = currTiers[tierKey] as any;
    const rate = parseFloat(String(altTier?.proposedRate ?? "")) || 0;
    if (!rate) continue;
    const wbv     = parseFloat(String(currTier?.weeklyBenefitVolume ?? altTier?.weeklyBenefitVolume ?? "")) || 0;
    const lifeVol = parseFloat(String(currTier?.lifeVolume ?? altTier?.lifeVolume ?? "")) || 0;
    const ltdPay  = parseFloat(String(currTier?.monthlyPayroll ?? altTier?.monthlyPayroll ?? "")) || 0;
    const count   = parseFloat(String(currTier?.count ?? altTier?.count ?? "")) || 0;
    if (wbv > 0)          total += (wbv / 10) * rate;
    else if (lifeVol > 0) total += (lifeVol / 1000) * rate;
    else if (ltdPay > 0)  total += (ltdPay / 100) * rate;
    else                  total += count * rate;
  }
  return total;
}

function hasTierData(plan: QuotePlan | undefined): boolean {
  if (!plan) return false;
  const tiers = plan.tiers as any;
  return tiers && Object.keys(tiers).length > 0;
}

function hasAnyRate(plan: QuotePlan | undefined, ...rateKeys: string[]): boolean {
  if (!plan) return false;
  const tiers = plan.tiers as any;
  if (!tiers) return false;
  return Object.values(tiers).some((t: any) => rateKeys.some(k => (t?.[k] ?? 0) > 0));
}

function isAgeBanded(plan: QuotePlan | undefined, rateKey: "currentRate" | "renewalRate" | "proposedRate"): boolean {
  return !!plan && calcMonthly(plan, rateKey) === 0 && hasAnyRate(plan, rateKey);
}

function annualCost(plan: QuotePlan | undefined, rateKey: "currentRate" | "renewalRate" | "proposedRate"): { value: string; banded: boolean; num: number } {
  if (!plan) return { value: "—", banded: false, num: 0 };
  const monthly = calcMonthly(plan, rateKey);
  if (monthly > 0) return { value: formatCurrency(monthly * 12), banded: false, num: monthly * 12 };
  if (hasTierData(plan)) return { value: "See Rates", banded: true, num: 0 };
  return { value: "—", banded: false, num: 0 };
}

function fieldVal(plan: QuotePlan | undefined, key: string, type?: string): string {
  if (!plan) return "—";
  const v = (plan.planData as any)?.[key];
  if (v == null || v === "") return "—";
  if (type === "pct") return formatPct(parseFloat(String(v)));
  return normalizeFieldValue(key, String(v));
}

function lifeBenefitVal(plan: QuotePlan | undefined): string {
  if (!plan) return "—";
  const pd = plan.planData as any;
  if (pd?.class1Label || pd?.class1Benefit) {
    const lines: string[] = [];
    for (const c of [
      { label: pd?.class1Label, benefit: pd?.class1Benefit, max: pd?.class1Maximum, gi: pd?.class1GI },
      { label: pd?.class2Label, benefit: pd?.class2Benefit, max: pd?.class2Maximum, gi: pd?.class2GI },
    ]) {
      if (!c.label && !c.benefit) continue;
      const parts = [c.label, c.benefit].filter(Boolean).join(": ");
      const meta = [c.max && `Max: ${c.max}`, c.gi && `GI: ${c.gi}`].filter(Boolean).join(", ");
      lines.push(meta ? `${parts} (${meta})` : parts);
    }
    return lines.join(" | ") || "—";
  }
  const v = pd?.benefit;
  return v != null && v !== "" ? String(v) : "—";
}

function rateVal(plan: QuotePlan | undefined, tierKey: string, rateKey: "currentRate" | "renewalRate" | "proposedRate"): string {
  if (!plan) return "—";
  const t = (plan.tiers as any)?.[tierKey];
  const v = t?.[rateKey];
  if (v == null) return "—";
  const n = parseFloat(String(v));
  return isNaN(n) || n === 0 ? "—" : formatCurrency(n);
}

function volumeVal(plan: QuotePlan | undefined, tierKey: string, ct: string): string {
  if (!plan) return "—";
  const t = (plan.tiers as any)?.[tierKey];
  if (!t) return "—";
  if (ct === "std") {
    const wbv = parseFloat(String(t.weeklyBenefitVolume ?? "")) || 0;
    return wbv > 0 ? formatCurrency(wbv) : "—";
  }
  if (ct === "life" || ct === "vol_life") {
    const lifeVol = parseFloat(String(t.lifeVolume ?? "")) || 0;
    return lifeVol > 0 ? formatCurrency(lifeVol) : "—";
  }
  if (ct === "ltd") {
    const ltdPay = parseFloat(String(t.monthlyPayroll ?? "")) || 0;
    return ltdPay > 0 ? formatCurrency(ltdPay) : "—";
  }
  if (t.count == null) return "—";
  return String(t.count);
}

function fmtDelta(val: number, base: number): { dollar: string; pct: string; cls: string } {
  if (!val || !base) return { dollar: "$0 / No change", pct: "—", cls: "" };
  const pct = (val / base) * 100;
  const sign = val >= 0 ? "+" : "";
  const cls = val < 0 ? "savings-text" : val > 0 ? "increase-text" : "";
  return {
    dollar: `${sign}${val >= 0 ? "" : "-"}${formatCurrency(Math.abs(val))}`,
    pct: `${sign}${pct.toFixed(1)}%`,
    cls,
  };
}

// ── HTML utilities ─────────────────────────────────────────────────────────────

function esc(s: string): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ── Annotation generator ───────────────────────────────────────────────────────

function generateAnnotation(
  planEntries: { ct: string; planNum: number; label: string }[],
  plans: QuotePlan[],
  roles: string[],
  currentIdx: number,
  bestAltRole: string | null,
  totalCurrent12: number,
  totalProposed12: Record<string, number>,
): string {
  const hasAlts = roles.some(r => r !== "current");
  if (!hasAlts || !bestAltRole) {
    if (totalCurrent12 > 0) {
      return `Current in-force premium is ${formatCurrency(totalCurrent12)} annually. Add alternative carrier proposals to generate a savings comparison and identify the best overall value.`;
    }
    return "Add carrier proposals to populate this analysis. The Financial Summary will calculate savings opportunities and identify the best-value option across all coverage lines.";
  }

  const bestTotal = totalProposed12[bestAltRole] ?? 0;
  const altLabel = ROLE_LABELS[bestAltRole]?.full ?? bestAltRole;

  if (!totalCurrent12 || !bestTotal) {
    return `${altLabel} has been identified as the leading alternative. Ensure all coverage lines have rates entered to generate a complete savings comparison.`;
  }

  const savings = totalCurrent12 - bestTotal;
  const savingsPct = Math.abs((savings / totalCurrent12) * 100).toFixed(1);

  let biggestLine = "";
  let biggestSavings = 0;
  for (const { ct, planNum, label } of planEntries) {
    const currentPlan = getPlan(plans, ct, planNum, "current");
    const altPlan = getPlan(plans, ct, planNum, bestAltRole);
    const curr = calcMonthly(currentPlan, "currentRate") * 12 || calcMonthly(currentPlan, "renewalRate") * 12;
    const alt = calcMonthly(altPlan, "proposedRate") * 12;
    if (curr > 0 && alt > 0) {
      const diff = curr - alt;
      if (diff > biggestSavings) { biggestSavings = diff; biggestLine = label; }
    }
  }

  if (savings > 0) {
    let ann = `${altLabel} delivers the strongest overall value at ${formatCurrency(bestTotal)} annually — a ${savingsPct}% reduction vs. current in-force.`;
    if (biggestLine && biggestSavings > 100) {
      ann += ` The ${biggestLine} line represents ${formatCurrency(biggestSavings)} of the total savings opportunity.`;
    }
    return ann;
  } else {
    return `${altLabel} is ${formatCurrency(Math.abs(savings))} (${savingsPct}%) above current in-force pricing. Review the enhanced plan design benefits to determine if the premium difference is justified for your employee population.`;
  }
}

// ── CSS styles ─────────────────────────────────────────────────────────────────

function buildStyles(_numDataCols: number, _hasCurrentRole: boolean, headerBg = "#0b1c2e"): string {
  return `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500&display=swap');
*{box-sizing:border-box;margin:0;padding:0;}
html,body{font-family:'Inter',sans-serif;font-size:11px;color:#1a202c;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
@page{size:11in 8.5in;margin:0.18in 0.25in;}
.page{page-break-after:always;break-after:page;}
.page:last-child{page-break-after:auto;break-after:auto;}
.no-break{break-inside:avoid;page-break-inside:avoid;}

/* Screen preview — show pages as framed cards */
@media screen{
  html{background:#e5e7eb;zoom:0.8;}
  body{max-width:11in;margin:0 auto;background:#e5e7eb;padding:68px 0 24px;}
  .page{background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.15);margin:0 auto 24px;border-radius:3px;overflow:hidden;}
  .print-bar{position:fixed;top:0;left:0;right:0;z-index:999;background:${headerBg};display:flex;align-items:center;justify-content:space-between;padding:0 24px;height:48px;box-shadow:0 2px 8px rgba(0,0,0,.3);}
  .print-bar-title{color:#94afc7;font-size:13px;font-family:'Inter',sans-serif;}
  .print-bar-btns{display:flex;gap:10px;}
  .btn-print{background:#5333FC;color:#fff;border:none;padding:8px 20px;border-radius:5px;font-size:13px;font-weight:500;cursor:pointer;font-family:'Inter',sans-serif;}
  .btn-print:hover{background:#0050cc;}
  .btn-close{background:transparent;color:#94afc7;border:1px solid #2d4a6a;padding:8px 16px;border-radius:5px;font-size:13px;cursor:pointer;font-family:'Inter',sans-serif;}
  .btn-close:hover{color:#fff;border-color:#fff;}
}
/* Force landscape in print */
@media print{
  @page{size:11in 8.5in;margin:0.18in 0.25in;}
  .print-bar{display:none !important;}
}

/* Header */
.ph{background:${headerBg};display:flex;align-items:center;justify-content:space-between;padding:8px 16px;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.ph-left{}
.ph-title{font-family:'Inter',sans-serif;font-size:13px;font-weight:500;color:#fff;}
.ph-meta{font-size:9px;color:#94afc7;margin-top:2px;}
.ph-badge{background:#5333FC;color:#fff;font-size:9px;font-weight:500;text-transform:uppercase;letter-spacing:0.04em;padding:3px 10px;border-radius:4px;-webkit-print-color-adjust:exact;print-color-adjust:exact;}

/* Footer */
.pf{border-top:0.5px solid #e2e8f0;display:flex;justify-content:space-between;padding:4px 14px;font-size:9px;color:#94a3b8;margin-top:2px;}

/* Metric cards */
.mc-row{background:#f7f8fa;border-bottom:0.5px solid #e2e8f0;padding:10px 18px;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.mc{background:#fff;border:0.5px solid #d1dae6;border-radius:5px;padding:8px 10px;}
.mc-lbl{font-size:9px;text-transform:uppercase;letter-spacing:0.06em;color:#94a3b8;}
.mc-val{font-size:16px;font-weight:500;margin-top:3px;line-height:1.1;}
.mc-sub{font-size:9px;margin-top:2px;}
.green{color:#5333FC;} .red{color:#b91c1c;}

/* Main table */
.mt{width:100%;border-collapse:collapse;table-layout:fixed;word-wrap:break-word;overflow-wrap:break-word;}
.mt colgroup col:first-child{width:176px;}
.cell-lbl{color:#4a5568;border-right:0.5px solid #eaecf0;padding:2px 12px;font-size:10px;white-space:normal;word-wrap:break-word;}
.cell-data{text-align:center;padding:2px 7px;font-size:10px;border-right:0.5px solid #e2e8f0;white-space:normal;word-wrap:break-word;}
.cell-data:last-child{border-right:none;}

/* Section tab (navy full-width) */
.sec-tab td{background:${headerBg};color:#fff;font-size:9px;font-weight:500;text-transform:uppercase;letter-spacing:0.06em;padding:4px 14px;-webkit-print-color-adjust:exact;print-color-adjust:exact;}

/* Column header row */
.col-hdr td{background:#f7f8fa;font-size:9px;font-weight:500;text-transform:uppercase;padding:2px 8px;text-align:center;border-bottom:0.5px solid #e2e8f0;border-right:0.5px solid #e2e8f0;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.col-hdr td:last-child{border-right:none;}

/* Data row */
.dr td{border-bottom:0.5px solid #e2e8f0;border-right:0.5px solid #e2e8f0;}
.dr td:last-child{border-right:none;}

/* Section divider */
.sd td{background:#eef2f7;padding:2px 12px;font-size:9px;font-weight:500;text-transform:uppercase;letter-spacing:0.07em;color:#4a5568;border-top:0.5px solid #d1dae6;border-bottom:0.5px solid #d1dae6;-webkit-print-color-adjust:exact;print-color-adjust:exact;}

/* Totals */
.tr-total td{border-top:1.5px solid ${headerBg};background:#f7f8fa;font-size:11px;font-weight:500;padding:2px 8px;text-align:center;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.tr-total td.cell-lbl{font-size:10px;text-align:left;border-right:0.5px solid #e2e8f0;}
.tr-delta td{background:#f7f8fa;font-size:9px;padding:2px 8px;text-align:center;border-bottom:0.5px solid #e2e8f0;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.tr-delta td.cell-lbl{font-size:9px;color:#94a3b8;text-align:left;border-right:0.5px solid #e2e8f0;}

/* Carrier header */
.ch-row td{padding:3px 8px;text-align:center;border-bottom:0.5px solid #e2e8f0;border-right:0.5px solid #e2e8f0;vertical-align:middle;}
.ch-row td:last-child{border-right:none;}
.logo-box{height:20px;display:flex;align-items:center;justify-content:center;margin-bottom:2px;}
.logo-box img{max-height:20px;max-width:100px;width:auto;object-fit:contain;}
.carrier-name{font-size:11px;font-weight:500;height:20px;display:flex;align-items:center;justify-content:center;}
.plan-badge{font-size:9px;color:#94a3b8;background:#f1f5f9;padding:1px 5px;border-radius:3px;display:inline-block;margin-bottom:2px;}

/* Premium summary */
.psec-hdr td{background:${headerBg};color:#fff;font-size:9px;text-transform:uppercase;letter-spacing:0.06em;font-weight:500;padding:3px 14px;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.psec-row td,.psec-delta td,.psec-delta-hdr td{border-bottom:0.5px solid #f0f0f0;border-right:0.5px solid #e2e8f0;padding:2px 6px;font-size:10px;text-align:center;color:#1a202c;background:#fff;white-space:nowrap;overflow:visible;text-overflow:clip;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.psec-row td:last-child,.psec-delta td:last-child,.psec-delta-hdr td:last-child{border-right:none;}
.psec-row td.cell-lbl,.psec-delta td.cell-lbl,.psec-delta-hdr td.cell-lbl{text-align:left;color:#4a5568;}
.psec-delta-hdr td{border-top:1.5px solid ${headerBg};}
.psec-row td.cell-lbl,.psec-delta td.cell-lbl,.psec-delta-hdr td.cell-lbl{white-space:normal;}
.psec-row td:not(.cell-lbl),.psec-delta td:not(.cell-lbl),.psec-delta-hdr td:not(.cell-lbl){min-width:88px;}
.psec-sub{display:block;font-size:9px;color:#94a3b8;margin-top:1px;}

/* Utilities */
.sv{color:#5333FC;font-weight:500;}
.inc{color:#b91c1c;font-weight:500;}
.muted{color:#94a3b8;}
.age-banded{color:#94a3b8;font-size:10px;font-style:italic;}
.miss{color:#c0c0c0;}

/* Annotation */
.ann{background:#fffbea;border-left:3px solid #d97706;border-radius:0 4px 4px 0;padding:6px 12px;margin:6px 18px;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
.ann-label{display:block;font-size:9px;font-weight:500;text-transform:uppercase;letter-spacing:0.06em;color:#b45309;margin-bottom:2px;}
.ann-body{font-size:10px;color:#92400e;}
`;
}

// ── Header & Footer ───────────────────────────────────────────────────────────

interface AgencyBrandInfo {
  logoDataUrl?: string | null;
  brandPrimary?: string | null;
  brandSecondary?: string | null;
  name?: string | null;
}

function buildHeader(analysis: QuoteAnalysis & { plans: QuotePlan[] }, badge: string, agency?: AgencyBrandInfo | null): string {
  const groupName = analysis.groupName ?? "Benefit Analysis";
  const metaParts: string[] = [];
  if (analysis.effectiveDate) metaParts.push(`Effective ${analysis.effectiveDate}`);
  const brokerParts: string[] = [];
  if (analysis.brokerName) brokerParts.push(analysis.brokerName);
  if (analysis.brokerageName) brokerParts.push(analysis.brokerageName);
  if (brokerParts.length) metaParts.push(brokerParts.join(" / "));
  if (analysis.analystName) metaParts.push(`Prepared by ${analysis.analystName}`);
  const logoHtml = agency?.logoDataUrl
    ? `<img src="${agency.logoDataUrl}" alt="${esc(agency.name ?? "Agency")}" style="height:28px;max-width:140px;object-fit:contain;filter:brightness(0) invert(1);">`
    : "";
  return `<div class="ph">
    <div class="ph-left">
      <div class="ph-title">${esc(groupName)} — Plan Analysis</div>
      ${metaParts.length ? `<div class="ph-meta">${esc(metaParts.join(" · "))}</div>` : ""}
    </div>
    <div style="display:flex;align-items:center;gap:14px;">
      ${logoHtml}
      <div class="ph-badge">${esc(badge)}</div>
    </div>
  </div>`;
}

function fileLabelPart(value: string): string {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[\/\\:*?"<>|]+/g, "-");
}

function buildFooter(pageNum: number, totalPages: number): string {
  return `<div class="pf">
    <span>Paragon Partners &nbsp;·&nbsp; 8501 N Scottsdale Rd, Suite 200, Scottsdale AZ &nbsp;·&nbsp; paragonpartners.cc</span>
    <span>Page ${pageNum} of ${totalPages} &nbsp;·&nbsp; Confidential</span>
  </div>`;
}

// ── Column helper ─────────────────────────────────────────────────────────────

function colgroup(roles: string[]): string {
  const count = roles.length;
  if (count === 2) {
    return `<colgroup><col style="width:180px"><col style="width:230px"><col style="width:230px"></colgroup>`;
  }
  if (count === 3) {
    return `<colgroup><col style="width:180px"><col style="width:172px"><col style="width:172px"><col style="width:172px"></colgroup>`;
  }
  return `<colgroup><col style="width:176px">${roles.map(() => "<col>").join("")}</colgroup>`;
}

function isBestCol(role: string, bestRole: string | null): boolean {
  return !!bestRole && role === bestRole && role !== "current";
}

function cellBg(role: string, _bestRole: string | null): string {
  return `background:#fff`;
}

// ── Page 1: Financial Summary ─────────────────────────────────────────────────

interface SummaryData {
  totalCurrent12: number;
  totalRenewal12: number;
  totalProposed12: Record<string, number>;
  bestAltRole: string | null;
  planRows: { label: string; current12: number; renewal12: number; proposed12: Record<string, number>; hasBanded: Record<string, boolean> }[];
}

function computeSummary(
  analysis: QuoteAnalysis & { plans: QuotePlan[] },
  roles: string[],
  planEntries: { ct: string; planNum: number; label: string }[],
): SummaryData {
  let totalCurrent12 = 0;
  let totalRenewal12 = 0;
  const totalProposed12: Record<string, number> = {};
  const altRoles = roles.filter(r => r !== "current");
  for (const r of altRoles) totalProposed12[r] = 0;

  const planRows = planEntries.map(({ ct, planNum, label }) => {
    const currentPlan = getPlan(analysis.plans, ct, planNum, "current");
    const curr12 = calcMonthly(currentPlan, "currentRate") * 12;
    const ren12  = calcMonthly(currentPlan, "renewalRate") * 12;
    totalCurrent12 += curr12;
    totalRenewal12 += ren12 > 0 ? ren12 : curr12;

    const proposed12: Record<string, number> = {};
    const hasBanded: Record<string, boolean> = {};
    hasBanded["current"] = !!currentPlan && curr12 === 0 && ren12 === 0 && hasAnyRate(currentPlan, "currentRate", "renewalRate");
    for (const role of altRoles) {
      const altPlan = getPlan(analysis.plans, ct, planNum, role);
      const p12 = calcMonthlyAlt(altPlan, currentPlan) * 12;
      proposed12[role] = p12;
      hasBanded[role] = !!altPlan && p12 === 0 && hasAnyRate(altPlan, "proposedRate");
      if (!hasBanded[role]) totalProposed12[role] = (totalProposed12[role] ?? 0) + p12;
    }
    return { label, current12: curr12, renewal12: ren12, proposed12, hasBanded };
  });

  // Best alt = lowest total proposed (among alts with actual data)
  let bestAltRole: string | null = null;
  let bestTotal = Infinity;
  for (const r of altRoles) {
    const t = totalProposed12[r];
    if (t > 0 && t < bestTotal) { bestTotal = t; bestAltRole = r; }
  }

  return { totalCurrent12, totalRenewal12, totalProposed12, bestAltRole, planRows };
}

function buildMetricCards(
  sd: SummaryData,
  roles: string[],
): string {
  const { totalCurrent12, totalRenewal12, totalProposed12, bestAltRole } = sd;
  const hasAlts = roles.some(r => r !== "current");
  const baseline = totalRenewal12 > 0 ? totalRenewal12 : totalCurrent12;

  const bestTotal = bestAltRole ? (totalProposed12[bestAltRole] ?? 0) : 0;
  const savings = bestTotal > 0 ? baseline - bestTotal : 0;
  const savingsPct = baseline > 0 && savings !== 0 ? `${savings >= 0 ? "" : "+"}${((-savings / baseline) * 100).toFixed(1)}% vs current` : "";
  const bestAltLabel = bestAltRole ? (ROLE_LABELS[bestAltRole]?.full ?? bestAltRole) : "—";

  const renewalDiff = totalRenewal12 > 0 ? totalRenewal12 - totalCurrent12 : 0;
  const renewalDiffPct = totalCurrent12 > 0 && renewalDiff !== 0 ? `${renewalDiff >= 0 ? "+" : ""}${((renewalDiff / totalCurrent12) * 100).toFixed(1)}%` : "";

  return `<div class="mc-row">
    <div class="mc">
      <div class="mc-lbl">Current annual</div>
      <div class="mc-val">${totalCurrent12 > 0 ? formatCurrency(totalCurrent12) : "—"}</div>
      ${totalRenewal12 > 0 && totalRenewal12 !== totalCurrent12 ? `<div class="mc-sub muted">Renewal: ${formatCurrency(totalRenewal12)}</div>` : ""}
    </div>
    <div class="mc">
      <div class="mc-lbl">Best alternative</div>
      <div class="mc-val green">${hasAlts && bestTotal > 0 ? formatCurrency(bestTotal) : "—"}</div>
      ${hasAlts && bestAltRole ? `<div class="mc-sub green">${esc(bestAltLabel)}</div>` : ""}
    </div>
    <div class="mc">
      <div class="mc-lbl">Potential savings</div>
      <div class="mc-val ${savings > 0 ? "green" : savings < 0 ? "red" : ""}">${hasAlts && savings !== 0 ? (savings >= 0 ? "" : "+") + formatCurrency(Math.abs(savings)) : "—"}</div>
      ${savingsPct ? `<div class="mc-sub ${savings > 0 ? "green" : "red"}">${esc(savingsPct)}</div>` : ""}
    </div>
    <div class="mc">
      <div class="mc-lbl">Renewal vs. current</div>
      <div class="mc-val ${renewalDiff > 0 ? "red" : renewalDiff < 0 ? "green" : ""}">${renewalDiff !== 0 ? (renewalDiff >= 0 ? "+" : "") + formatCurrency(renewalDiff) : "$0 / No change"}</div>
      ${renewalDiffPct ? `<div class="mc-sub ${renewalDiff > 0 ? "red" : "green"}">${esc(renewalDiffPct)}</div>` : ""}
    </div>
  </div>`;
}

function buildSummaryTable(
  sd: SummaryData,
  roles: string[],
): string {
  const { totalCurrent12, totalRenewal12, totalProposed12, bestAltRole, planRows } = sd;
  const altRoles = roles.filter(r => r !== "current");
  const hasCurrent = roles.includes("current");
  const numData = roles.length;
  const baseline = totalRenewal12 > 0 ? totalRenewal12 : totalCurrent12;

  let html = `<table class="mt">${colgroup(roles)}`;

  // Section tab
  html += `<tr class="sec-tab"><td colspan="${1 + numData}">Annual Premium by Coverage Line</td></tr>`;

  // Column headers
  html += `<tr class="col-hdr"><td class="cell-lbl"></td>`;
  for (const role of roles) {
    const color = COL_LABEL_COLORS[role] ?? "#333";
    html += `<td style="background:#f7f8fa;color:${color}">`;
    html += esc(ROLE_LABELS[role]?.short ?? role);
    html += `</td>`;
  }
  html += `</tr>`;

  // Data rows
  for (const row of planRows) {
    html += `<tr class="dr">`;
    html += `<td class="cell-lbl">${esc(row.label)}</td>`;
    for (const role of roles) {
      const bg = cellBg(role, bestAltRole);
      if (role === "current") {
        const c = row.current12;
        const r = row.renewal12;
        let display: string;
        if (c === 0 && r === 0) display = row.hasBanded["current"] ? `<span class="age-banded">See Rates</span>` : `<span class="miss">—</span>`;
        else if (r > 0 && c > 0 && r !== c) display = `${formatCurrency(c)} → ${formatCurrency(r)}`;
        else display = formatCurrency(r || c);
        html += `<td class="cell-data" style="${bg}">${display}</td>`;
      } else {
        const p = row.proposed12[role] ?? 0;
        const banded = row.hasBanded[role];
        let display: string;
        if (banded) display = `<span class="age-banded">See Rates</span>`;
        else if (p > 0) {
          const diff = p - (row.renewal12 > 0 ? row.renewal12 : row.current12);
          const diffHtml = diff !== 0 && (row.renewal12 > 0 || row.current12 > 0) ? ` <span class="${diff < 0 ? "sv" : "inc"}">${diff < 0 ? "-" : "+"}${formatCurrency(Math.abs(diff))}</span>` : "";
          display = formatCurrency(p) + diffHtml;
        } else display = `<span class="miss">—</span>`;
        html += `<td class="cell-data" style="${bg}">${display}</td>`;
      }
    }
    html += `</tr>`;
  }

  // Totals row
  html += `<tr class="tr-total">`;
  html += `<td class="cell-lbl">Total annual</td>`;
  for (const role of roles) {
    const bg = cellBg(role, bestAltRole);
    if (role === "current") {
      const display = !totalCurrent12 && !totalRenewal12 ? "—"
        : totalRenewal12 > 0 && totalCurrent12 > 0 && totalRenewal12 !== totalCurrent12
          ? `${formatCurrency(totalCurrent12)} → ${formatCurrency(totalRenewal12)}`
          : formatCurrency(totalRenewal12 || totalCurrent12);
      html += `<td class="cell-data" style="${bg}">${display}</td>`;
    } else {
      const t = totalProposed12[role] ?? 0;
      html += `<td class="cell-data" style="${bg}">${t > 0 ? formatCurrency(t) : "<span class='miss'>—</span>"}</td>`;
    }
  }
  html += `</tr>`;

  // Delta rows
  const deltaRows: { label: string; fn: (role: string) => string }[] = [
    {
      label: "vs. Current",
      fn: (role) => {
        if (role === "current") {
          if (!totalRenewal12 || !totalCurrent12 || totalRenewal12 === totalCurrent12) return "$0 / No change";
          const d = fmtDelta(totalRenewal12 - totalCurrent12, totalCurrent12);
          return `<span class="${d.cls}">${d.dollar} (${d.pct})</span>`;
        }
        const t = totalProposed12[role] ?? 0;
        if (!t || !baseline) return "<span class='miss'>—</span>";
        const d = fmtDelta(t - baseline, baseline);
        return `<span class="${d.cls}">${d.dollar} (${d.pct})</span>`;
      },
    },
  ];

  for (const { label, fn } of deltaRows) {
    html += `<tr class="tr-delta">`;
    html += `<td class="cell-lbl">${esc(label)}</td>`;
    for (const role of roles) {
      const bg = cellBg(role, bestAltRole);
      html += `<td class="cell-data" style="${bg};font-size:11px">${fn(role)}</td>`;
    }
    html += `</tr>`;
  }

  html += `</table>`;
  return html;
}

// ── Coverage line page ─────────────────────────────────────────────────────────

function buildCarrierHeaderRow(
  plans: (QuotePlan | undefined)[],
  roles: string[],
  bestAltRole: string | null,
  logoMap: Map<string, string>,
): string {
  let html = `<tr class="ch-row"><td style="border-right:0.5px solid #e2e8f0;"></td>`;
  for (let i = 0; i < roles.length; i++) {
    const role = roles[i];
    const plan = plans[i];
    const labelColor = COL_LABEL_COLORS[role] ?? "#333";

    const carrier = plan?.carrier ?? "";
    const logoSrc = carrier ? logoMap.get(carrier) : null;
    const logoHtml = logoSrc
      ? `<img src="${esc(logoSrc)}" alt="${esc(carrier)}">`
      : carrier
        ? `<span class="carrier-name" style="color:${carrierBrandColor(carrier)}">${esc(carrier)}</span>`
        : "";

    html += `<td style="background:#fff">`;
    html += `<div class="logo-box">${logoHtml}</div>`;
    html += `<div style="font-size:9px;font-weight:500;text-transform:uppercase;color:${labelColor};margin-top:3px">${esc(ROLE_LABELS[role]?.short ?? role)}</div>`;
    html += `</td>`;
  }
  html += `</tr>`;
  return html;
}

function buildFieldRow(
  label: string,
  plans: (QuotePlan | undefined)[],
  roles: string[],
  bestAltRole: string | null,
  getValue: (plan: QuotePlan | undefined, i: number) => string,
): string {
  let html = `<tr class="dr"><td class="cell-lbl">${esc(label)}</td>`;
  for (let i = 0; i < roles.length; i++) {
    const role = roles[i];
    const bg = cellBg(role, bestAltRole);
    const raw = getValue(plans[i], i);
    const display = raw === "—" || raw === "" ? `<span class="miss">—</span>` : raw;
    html += `<td class="cell-data" style="${bg}">${display}</td>`;
  }
  html += `</tr>`;
  return html;
}

function buildPremiumSummaryBlock(
  plans: (QuotePlan | undefined)[],
  roles: string[],
  bestAltRole: string | null,
  ct: string,
): string {
  const numCols = 1 + roles.length;
  let html = `<tr class="psec-hdr"><td colspan="${numCols}">Premium Summary</td></tr>`;

  // Pre-compute monthly and annual values for all roles
  const currIdx = roles.indexOf("current");
  const currPlan = currIdx >= 0 ? plans[currIdx] : undefined;

  const currentMonthly = calcMonthly(currPlan, "currentRate");
  const renewalMonthly = calcMonthly(currPlan, "renewalRate");
  const currentAnnual = currentMonthly * 12;
  const renewalAnnual = renewalMonthly * 12;

  const proposedMonthlyByRole: Record<string, number> = {};
  const proposedAnnualByRole: Record<string, number> = {};
  for (let i = 0; i < roles.length; i++) {
    const role = roles[i];
    if (role !== "current") {
      const m = calcMonthlyAlt(plans[i], currPlan);
      proposedMonthlyByRole[role] = m;
      proposedAnnualByRole[role] = m * 12;
    }
  }

  // Baseline for "vs Current" deltas: renewal if exists, else current
  const baselineAnnual = renewalAnnual > 0 ? renewalAnnual : currentAnnual;
  const baselineMonthly = renewalMonthly > 0 ? renewalMonthly : currentMonthly;

  function fmtMiss() { return `<span class="miss">—</span>`; }
  function fmtDeltaCell(prop: number, base: number, bg: string, rowClass: string): string {
    if (base <= 0) return `<td class="${rowClass}" style="${bg}">${fmtMiss()}</td>`;
    const diff = prop - base;
    const absPct = Math.abs((diff / base) * 100);
    if (absPct < 0.5) return `<td class="${rowClass}" style="${bg}"><span class="muted">$0 / No change</span></td>`;
    const cls = diff < 0 ? "sv" : "inc";
    const sign = diff >= 0 ? "+" : "";
    return `<td class="${rowClass}" style="${bg}"><span class="${cls}">${sign}${formatCurrency(diff)}</span></td>`;
  }
  function fmtPctCell(prop: number, base: number, bg: string, rowClass: string): string {
    if (base <= 0) return `<td class="${rowClass}" style="${bg}">${fmtMiss()}</td>`;
    const diff = prop - base;
    const pct = (diff / base) * 100;
    if (Math.abs(pct) < 0.05) return `<td class="${rowClass}" style="${bg}"><span class="muted">0.0%</span></td>`;
    const cls = diff < 0 ? "sv" : "inc";
    const sign = diff >= 0 ? "+" : "";
    return `<td class="${rowClass}" style="${bg}"><span class="${cls}">${sign}${pct.toFixed(1)}%</span></td>`;
  }

  // Row 1: Current Annual Cost
  html += `<tr class="psec-row"><td class="cell-lbl">Current Annual Cost</td>`;
  for (let i = 0; i < roles.length; i++) {
    const role = roles[i];
    const bg = cellBg(role, bestAltRole);
    html += role === "current"
      ? `<td style="${bg}">${currentAnnual > 0 ? formatCurrency(currentAnnual) : fmtMiss()}</td>`
      : `<td style="${bg}">${fmtMiss()}</td>`;
  }
  html += `</tr>`;

  // Show current vs renewal change directly on the current column
  html += `<tr class="psec-delta"><td class="cell-lbl">Current vs Renewal</td>`;
  for (let i = 0; i < roles.length; i++) {
    const role = roles[i];
    const bg = cellBg(role, bestAltRole);
    if (role === "current") {
      html += renewalAnnual > 0
        ? fmtDeltaCell(renewalAnnual, currentAnnual, bg, "psec-delta")
        : `<td class="psec-delta" style="${bg}">${fmtMiss()}</td>`;
    } else {
      html += `<td class="psec-delta" style="${bg}">${fmtMiss()}</td>`;
    }
  }
  html += `</tr>`;

  html += `<tr class="psec-delta"><td class="cell-lbl">Current vs Renewal %</td>`;
  for (let i = 0; i < roles.length; i++) {
    const role = roles[i];
    const bg = cellBg(role, bestAltRole);
    if (role === "current") {
      html += renewalAnnual > 0
        ? fmtPctCell(renewalAnnual, currentAnnual, bg, "psec-delta")
        : `<td class="psec-delta" style="${bg}">${fmtMiss()}</td>`;
    } else {
      html += `<td class="psec-delta" style="${bg}">${fmtMiss()}</td>`;
    }
  }
  html += `</tr>`;

  // Row 2: Renewal Annual Cost
  const hasRenewal = renewalAnnual > 0 && renewalAnnual !== currentAnnual;
  html += `<tr class="psec-row"><td class="cell-lbl">Renewal Annual Cost</td>`;
  for (let i = 0; i < roles.length; i++) {
    const role = roles[i];
    const bg = cellBg(role, bestAltRole);
    html += role === "current" && hasRenewal
      ? `<td style="${bg}">${formatCurrency(renewalAnnual)}</td>`
      : `<td style="${bg}">${fmtMiss()}</td>`;
  }
  html += `</tr>`;

  const currentBaseline = currentAnnual > 0 ? currentAnnual : renewalAnnual;

  // Row 3: Proposed Annual Cost (alt cols only)
  html += `<tr class="psec-row"><td class="cell-lbl">Proposed Annual Cost</td>`;
  for (let i = 0; i < roles.length; i++) {
    const role = roles[i];
    const bg = cellBg(role, bestAltRole);
    if (role === "current") {
      html += `<td style="${bg}">${fmtMiss()}</td>`;
    } else {
      const a = proposedAnnualByRole[role] ?? 0;
      const m = proposedMonthlyByRole[role] ?? 0;
      const banded = !!plans[i] && m === 0 && hasAnyRate(plans[i], "proposedRate");
      if (banded) {
        html += `<td style="${bg}"><span class="age-banded">See Rates</span></td>`;
      } else if (a > 0) {
        html += `<td style="${bg}">${formatCurrency(a)}</td>`;
      } else {
        html += `<td style="${bg}">${fmtMiss()}</td>`;
      }
    }
  }
  html += `</tr>`;

  // Delta rows — $ first, then %
  html += `<tr class="psec-delta-hdr"><td class="cell-lbl">$ Change from Current</td>`;
  for (let i = 0; i < roles.length; i++) {
    const role = roles[i];
    const bg = cellBg(role, bestAltRole);
    if (role === "current") {
      html += `<td class="psec-delta-hdr" style="${bg}">${fmtMiss()}</td>`;
    } else {
      html += fmtDeltaCell(proposedAnnualByRole[role] ?? 0, currentBaseline, bg, "psec-delta-hdr");
    }
  }
  html += `</tr>`;

  html += `<tr class="psec-delta"><td class="cell-lbl">% Change from Current</td>`;
  for (let i = 0; i < roles.length; i++) {
    const role = roles[i];
    const bg = cellBg(role, bestAltRole);
    if (role === "current") {
      html += `<td class="psec-delta" style="${bg}">${fmtMiss()}</td>`;
    } else {
      html += fmtPctCell(proposedAnnualByRole[role] ?? 0, currentBaseline, bg, "psec-delta");
    }
  }
  html += `</tr>`;

  // Renewal delta rows
  if (hasRenewal) {
    html += `<tr class="psec-delta"><td class="cell-lbl">$ Change from Renewal</td>`;
    for (let i = 0; i < roles.length; i++) {
      const role = roles[i];
      const bg = cellBg(role, bestAltRole);
      if (role === "current") {
        html += `<td class="psec-delta" style="${bg}">${fmtMiss()}</td>`;
      } else {
        html += fmtDeltaCell(proposedAnnualByRole[role] ?? 0, renewalAnnual, bg, "psec-delta");
      }
    }
    html += `</tr>`;

    html += `<tr class="psec-delta"><td class="cell-lbl">% Change from Renewal</td>`;
    for (let i = 0; i < roles.length; i++) {
      const role = roles[i];
      const bg = cellBg(role, bestAltRole);
      if (role === "current") {
        html += `<td class="psec-delta" style="${bg}">${fmtMiss()}</td>`;
      } else {
        html += fmtPctCell(proposedAnnualByRole[role] ?? 0, renewalAnnual, bg, "psec-delta");
      }
    }
    html += `</tr>`;
  }

  void baselineMonthly; // reserved for future monthly delta rows

  return html;
}

function buildCoveragePage(
  analysis: QuoteAnalysis & { plans: QuotePlan[] },
  ct: string,
  planNum: number,
  label: string,
  roles: string[],
  logoMap: Map<string, string>,
  pageNum: number,
  totalPages: number,
  bestAltRole: string | null,
  agency?: AgencyBrandInfo | null,
): string {
  const ctLabel = COVERAGE_TYPES.find(c => c.value === ct)?.label ?? label;
  const planList = roles.map(r => getPlan(analysis.plans, ct, planNum, r));
  const numData = roles.length;
  const excludedKeys = ["rateGuarantee","class1Label","class1Benefit","class1Maximum","class1GI","class2Label","class2Benefit","class2Maximum","class2GI"];
  if (ct === "medical") excludedKeys.push("fundingType");
  const fields = (COVERAGE_PLAN_FIELDS[ct] ?? []).filter(f => !excludedKeys.includes(f.key));

  // ── PAGE A: Carrier Info + Plan Design ─────────────────────────────────────
  let html = `<div class="page">`;
  html += buildHeader(analysis, ctLabel.toUpperCase(), agency);
  html += `<table class="mt">${colgroup(roles)}`;
  html += buildCarrierHeaderRow(planList, roles, bestAltRole, logoMap);

  html += `<tr class="sd"><td colspan="${1 + numData}">Carrier Info</td></tr>`;
  html += buildFieldRow("Carrier", planList, roles, bestAltRole, (p) => p?.carrier ?? "—");
  html += buildFieldRow("Plan Type", planList, roles, bestAltRole, (p) => normalizePlanType(p?.planType) || "—");
  const anyPlanName = planList.some(p => p && fieldVal(p, "planName") !== "—");
  if (anyPlanName) html += buildFieldRow("Plan Name", planList, roles, bestAltRole, (p) => fieldVal(p, "planName"));
  const networkTypes = ["medical", "dental", "vision"];
  if (networkTypes.includes(ct)) {
    html += buildFieldRow("Network", planList, roles, bestAltRole, (p) => fieldVal(p, "network"));
  }
  if (ct !== "medical") {
    html += buildFieldRow("Rate Guarantee", planList, roles, bestAltRole, (p) => p?.rateGuarantee ?? "—");
  }
  if (ct === "medical") {
    html += buildFieldRow("Funding Type", planList, roles, bestAltRole, (p) => fieldVal(p, "fundingType"));
  }

  if (fields.length > 0) {
    html += `<tr class="sd"><td colspan="${1 + numData}">Plan Design</td></tr>`;
    for (const f of fields) {
      const val = (p: QuotePlan | undefined) => {
        if (ct === "life" && f.key === "benefit") return lifeBenefitVal(p);
        return fieldVal(p, f.key, f.type);
      };
      html += buildFieldRow(f.label, planList, roles, bestAltRole, val);
    }
  }

  html += `</table>`;
  html += buildFooter(pageNum, totalPages);
  html += `</div>`;

  // ── PAGE B: Enrollment & Rates + Premium Summary ────────────────────────────
  html += `<div class="page">`;
  html += buildHeader(analysis, ctLabel.toUpperCase(), agency);
  html += `<table class="mt">${colgroup(roles)}`;
  html += buildCarrierHeaderRow(planList, roles, bestAltRole, logoMap);

  html += `<tr class="sd"><td colspan="${1 + numData}">Enrollment &amp; Rates</td></tr>`;

  const isComposite = COMPOSITE_COVERAGE_TYPES.has(ct);
  const tierEntries = isComposite
    ? [["single", ct === "std" ? "Wkly Benefit Volume" : ct === "life" || ct === "vol_life" ? "Benefit Volume" : ct === "ltd" ? "Monthly Payroll" : "Enrolled Lives"] as [string, string]]
    : Object.entries(TIER_LABELS_PDF);

  const anyRenewal = planList.some((p, i) => roles[i] === "current" && tierEntries.some(([tk]) => rateVal(p, tk, "renewalRate") !== "—"));

  for (const [tierKey, tierLabel] of tierEntries) {
    const currPlanIdx = roles.indexOf("current");
    const enrollSource = currPlanIdx >= 0 ? planList[currPlanIdx] : planList.find(p => !!p);
    const enrollCount = volumeVal(enrollSource, tierKey, ct);
    const fullLabel = (TIER_LABELS_PDF as Record<string, string>)[tierKey] ?? tierLabel;
    const tierDisplayLabel = isComposite
      ? tierLabel
      : enrollCount !== "—" ? `${fullLabel} (${enrollCount})` : fullLabel;

    html += `<tr class="dr"><td class="cell-lbl">${esc(tierDisplayLabel)}</td>`;
    for (let i = 0; i < roles.length; i++) {
      const role = roles[i];
      const bg = cellBg(role, bestAltRole);
      if (role === "current") {
        const currR = rateVal(planList[i], tierKey, "currentRate");
        const renR = anyRenewal ? rateVal(planList[i], tierKey, "renewalRate") : null;
        if (anyRenewal && renR && renR !== "—") {
          html += `<td class="cell-data" style="${bg};padding:0">
            <div style="display:flex;align-items:center;height:100%">
              <span style="flex:1;text-align:center;padding:4px 4px">${currR === "—" ? `<span class="miss">—</span>` : esc(currR)}</span>
              <span style="width:1px;align-self:stretch;background:#d1dae6"></span>
              <span style="flex:1;text-align:center;padding:4px 4px">${esc(renR)}</span>
            </div>
          </td>`;
        } else {
          html += `<td class="cell-data" style="${bg}">${currR === "—" ? `<span class="miss">—</span>` : esc(currR)}</td>`;
        }
      } else {
        const propR = rateVal(planList[i], tierKey, "proposedRate");
        html += `<td class="cell-data" style="${bg}">${propR === "—" ? `<span class="miss">—</span>` : esc(propR)}</td>`;
      }
    }
    html += `</tr>`;
  }

  html += buildPremiumSummaryBlock(planList, roles, bestAltRole, ct);

  html += `</table>`;
  html += buildFooter(pageNum + 1, totalPages);
  html += `</div>`;

  return html;
}

// ── Main HTML builder ─────────────────────────────────────────────────────────

function buildHtml(
  analysis: QuoteAnalysis & { plans: QuotePlan[] },
  logoMap: Map<string, string>,
  agency?: AgencyBrandInfo | null,
): string {
  const coverageTypes = analysis.coverageTypes ?? [];
  const allRoles = getUsedRoles(analysis.plans).slice(0, 4); // cap at current + 3 alts
  // Suppress empty roles: remove roles where no plan exists across any coverage type
  const roles = allRoles.filter(role =>
    coverageTypes.some(ct => {
      const nums = getPlanNumbers(analysis.plans, ct);
      return nums.some(n => !!getPlan(analysis.plans, ct, n, role));
    })
  );

  const planEntries: { ct: string; planNum: number; label: string }[] = [];
  for (const ct of coverageTypes) {
    const ctLabel = COVERAGE_TYPES.find(c => c.value === ct)?.label ?? ct;
    const nums = getPlanNumbers(analysis.plans, ct);
    for (const n of nums) {
      planEntries.push({ ct, planNum: n, label: nums.length > 1 ? `${ctLabel} Plan ${n}` : ctLabel });
    }
  }

  const sd = computeSummary(analysis, roles, planEntries);
  // Each coverage entry now generates 2 pages (design + rates/premium)
  const totalPages = 1 + planEntries.length * 2;

  let body = "";

  // Page 1: Financial Summary
  body += `<div class="page">`;
  body += buildHeader(analysis, "Financial Summary", agency);
  body += buildMetricCards(sd, roles);
  body += buildSummaryTable(sd, roles);
  const annotation = generateAnnotation(planEntries, analysis.plans, roles, roles.indexOf("current"), sd.bestAltRole, sd.totalCurrent12, sd.totalProposed12);
  body += `<div class="ann"><span class="ann-label">AI Insight</span><span class="ann-body">${esc(annotation)}</span></div>`;
  body += buildFooter(1, totalPages);
  body += `</div>`;

  // Pages 2-N: coverage lines (2 pages each: design page + rates/premium page)
  planEntries.forEach(({ ct, planNum, label }, idx) => {
    const designPageNum = 2 + idx * 2;
    body += buildCoveragePage(analysis, ct, planNum, label, roles, logoMap, designPageNum, totalPages, sd.bestAltRole, agency);
  });

  const styles = buildStyles(roles.length, roles.includes("current"), agency?.brandPrimary ?? undefined);
  const groupName = analysis.groupName ?? "Plan Analysis";
  const effDate = analysis.effectiveDate ?? "Effective Date";
  const docName = "Plan Analysis";
  const fileLabel = `${fileLabelPart(groupName)} - ${fileLabelPart(effDate)} - ${docName}`;
  const title = esc(fileLabel);
  const printBar = `<div class="print-bar"><span class="print-bar-title">${title} — Print Preview</span><div class="print-bar-btns"><button class="btn-print" onclick="window.print()">Print / Save as PDF</button><button class="btn-close" onclick="window.close()">✕ Close</button></div></div>`;
  const autoprint = `<script>document.title=${JSON.stringify(fileLabel + " — Paragon")};function _fitPages(){var pages=document.querySelectorAll('.page');var avail=(8.5-0.36)*96;pages.forEach(function(p){p.style.transform='';p.style.height='';var h=p.scrollHeight;if(h>avail+4){var s=avail/h;p.style.transformOrigin='top left';p.style.transform='scale('+s.toFixed(5)+')';p.style.height=Math.round(h*s)+'px';p.style.overflow='hidden';}});}window.addEventListener('load',function(){_fitPages();setTimeout(function(){window.print();},0);});window.addEventListener('afterprint',function(){window.close();});<\/script>`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${title} — Paragon</title><style>${styles}</style></head><body>${printBar}${body}${autoprint}</body></html>`;
}

// ── Entry point ───────────────────────────────────────────────────────────────

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise(res => {
    const reader = new FileReader();
    reader.onload = () => res(reader.result as string);
    reader.onerror = () => res("");
    reader.readAsDataURL(blob);
  });
}

export async function generateAndPrintPdf(
  analysis: QuoteAnalysis & { plans: QuotePlan[] },
  getLogoUrl?: (carrier: string) => string | null,
  agency?: AgencyBrandInfo | null,
): Promise<void> {
  // Pre-fetch logos as data URLs for reliable inline rendering
  const logoMap = new Map<string, string>();
  const carriers = [...new Set(analysis.plans.map(p => p.carrier).filter(Boolean) as string[])];
  await Promise.all(carriers.map(async (carrier) => {
    const url = getLogoUrl?.(carrier);
    if (!url) return;
    if (url.startsWith("data:")) { logoMap.set(carrier, url); return; }
    try {
      const resp = await fetch(url);
      if (!resp.ok) return;
      const dataUrl = await blobToDataUrl(await resp.blob());
      if (dataUrl) logoMap.set(carrier, dataUrl);
    } catch { /* no logo */ }
  }));

  const html = buildHtml(analysis, logoMap, agency);

  const win = window.open("", "_blank");
  if (!win) {
    alert("Please allow pop-ups to export the PDF.");
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
}
