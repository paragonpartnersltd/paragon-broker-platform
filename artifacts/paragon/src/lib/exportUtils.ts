import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import { generateAndPrintPdf } from "./pdfHtmlExport";
import { QuoteAnalysis, QuotePlan, COVERAGE_TYPES, COVERAGE_PLAN_FIELDS, TIER_LABELS, COMPOSITE_COVERAGE_TYPES, formatCurrency, formatPct, normalizePlanType, normalizeFieldValue } from "./quotesApi";

const TIER_LABELS_FULL: Record<string, string> = {
  single:   "Employee Only",
  eeSpouse: "Employee + Spouse",
  eeChild:  "Employee + Child(ren)",
  family:   "Employee + Family",
};

function volumeValXL(plan: QuotePlan | undefined, tierKey: string, ct: string): string {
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

const ROLE_META: Record<string, { label: string; short: string }> = {
  current:      { label: "Current / Renewal", short: "Current"  },
  alternative1: { label: "Alternative 1",     short: "Alt 1"    },
  alternative2: { label: "Alternative 2",     short: "Alt 2"    },
  alternative3: { label: "Alternative 3",     short: "Alt 3"    },
  alternative4: { label: "Alternative 4",     short: "Alt 4"    },
  alternative5: { label: "Alternative 5",     short: "Alt 5"    },
};

const ROLE_ORDER = ["current", "alternative1", "alternative2", "alternative3", "alternative4", "alternative5"];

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

function getPlan(plans: QuotePlan[], ct: string, planNum: number, role: string): QuotePlan | undefined {
  return plans.find(p => p.coverageType === ct && (p.planNumber ?? 1) === planNum && p.role === role);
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
  const c1Label = pd?.class1Label;
  const c1Benefit = pd?.class1Benefit;
  if (c1Label || c1Benefit) {
    const lines: string[] = [];
    const classes = [
      { label: pd?.class1Label, benefit: pd?.class1Benefit, max: pd?.class1Maximum, gi: pd?.class1GI },
      { label: pd?.class2Label, benefit: pd?.class2Benefit, max: pd?.class2Maximum, gi: pd?.class2GI },
    ];
    for (const c of classes) {
      if (!c.label && !c.benefit) continue;
      const parts: string[] = [];
      if (c.label) parts.push(c.label);
      if (c.benefit) parts.push(c.benefit);
      const meta: string[] = [];
      if (c.max) meta.push(`Max: ${c.max}`);
      if (c.gi) meta.push(`GI: ${c.gi}`);
      if (meta.length) parts.push(`(${meta.join(", ")})`);
      lines.push(parts.join(": "));
    }
    return lines.length ? lines.join(" | ") : "—";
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

function rateNum(plan: QuotePlan | undefined, tierKey: string, rateKey: "currentRate" | "renewalRate" | "proposedRate"): number {
  if (!plan) return 0;
  const t = (plan.tiers as any)?.[tierKey];
  const v = t?.[rateKey];
  if (v == null) return 0;
  return parseFloat(String(v)) || 0;
}

function countVal(plan: QuotePlan | undefined, tierKey: string): string {
  if (!plan) return "0";
  const t = (plan.tiers as any)?.[tierKey];
  if (t?.count == null) return "0";
  return String(t.count);
}

function countNum(plan: QuotePlan | undefined, tierKey: string): number {
  if (!plan) return 0;
  const t = (plan.tiers as any)?.[tierKey];
  return parseInt(String(t?.count ?? "0"), 10) || 0;
}

// countPlan: when provided, its tier counts are used instead of plan's own counts.
// This ensures alternative plans are always priced against actual in-force enrollment.
function calcMonthly(
  plan: QuotePlan | undefined,
  rateKey: "currentRate" | "renewalRate" | "proposedRate",
  countPlan?: QuotePlan | undefined,
): number {
  if (!plan) return 0;
  const countTiers = (countPlan?.tiers ?? plan.tiers) as Record<string, any>;
  let total = 0;
  for (const [tierKey, t] of Object.entries(plan.tiers as Record<string, any>)) {
    const tier = t as any;
    const rate = parseFloat(String(tier[rateKey])) || 0;
    if (!rate) continue;
    const wbv     = parseFloat(String(tier.weeklyBenefitVolume ?? "")) || 0;
    const lifeVol = parseFloat(String(tier.lifeVolume ?? "")) || 0;
    const ltdPay  = parseFloat(String(tier.monthlyPayroll ?? "")) || 0;
    if (wbv > 0)     { total += (wbv / 10) * rate; }
    else if (lifeVol > 0) { total += (lifeVol / 1000) * rate; }
    else if (ltdPay > 0)  { total += (ltdPay / 100) * rate; }
    else {
      const count = parseFloat(String(countTiers[tierKey]?.count ?? "")) || 0;
      total += count * rate;
    }
  }
  return total;
}

// For alternative/proposed plan columns: prefer proposedRate, fall back to currentRate.
// The AI parser historically stored proposed-only rates in currentRate when a document
// showed only one set of rates. This fallback ensures those plans still render correctly.
// countPlan: use its enrollment counts instead of the alternative plan's own counts.
function calcMonthlyAlt(plan: QuotePlan | undefined, countPlan?: QuotePlan | undefined): number {
  const fromProposed = calcMonthly(plan, "proposedRate", countPlan);
  if (fromProposed > 0) return fromProposed;
  return calcMonthly(plan, "currentRate", countPlan);
}

function rateNumAlt(plan: QuotePlan | undefined, tierKey: string): number {
  const fromProposed = rateNum(plan, tierKey, "proposedRate");
  if (fromProposed > 0) return fromProposed;
  return rateNum(plan, tierKey, "currentRate");
}

function hasAnyAltRate(plan: QuotePlan | undefined): boolean {
  if (!plan) return false;
  return Object.values(plan.tiers as any).some(
    (t: any) => (t?.proposedRate ?? 0) > 0 || (t?.currentRate ?? 0) > 0
  );
}

const PROVIDER_SEARCH_ENTRIES: [string, string][] = [
  ["unitedhealthcare",  "https://find-a-doctor.uhc.com/"],
  ["uhc",               "https://find-a-doctor.uhc.com/"],
  ["united health",     "https://find-a-doctor.uhc.com/"],
  ["aetna",             "https://www.aetna.com/individuals-families/find-a-doctor.html"],
  ["cigna",             "https://hcpdirectory.cigna.com/"],
  ["humana",            "https://www.humana.com/find-care/"],
  ["anthem",            "https://www.anthem.com/find-care/"],
  ["blue cross",        "https://www.bcbs.com/find-care"],
  ["bcbs",              "https://www.bcbs.com/find-care"],
  ["kaiser",            "https://healthy.kaiserpermanente.org/choose-a-doctor"],
  ["delta dental",      "https://www.deltadental.com/us/en/member/find-a-dentist.html"],
  ["guardian",          "https://www.guardiananytime.com/gafd/wps/portal/findadoctor"],
  ["metlife",           "https://www.metlife.com/dental-insurance/find-a-dentist/"],
  ["sunlife",           "https://www.sunlife.com/en/find-a-provider/"],
  ["sun life",          "https://www.sunlife.com/en/find-a-provider/"],
  ["lincoln",           "https://www.lincolnfinancial.com/find-a-provider"],
  ["unum",              "https://www.unum.com/find-a-provider"],
  ["principal",         "https://www.principal.com/find-a-provider"],
  ["vsp",               "https://www.vsp.com/find-eye-doctor.html"],
  ["eyemed",            "https://eyemedlocator.eyemed.com/"],
  ["mutual of omaha",   "https://www.mutualofomaha.com/find-care"],
  ["standard",          "https://www.standard.com/find-a-provider"],
];

function getProviderSearchUrl(carrier: string | null | undefined): string | null {
  if (!carrier) return null;
  const lower = carrier.toLowerCase();
  for (const [key, url] of PROVIDER_SEARCH_ENTRIES) {
    if (lower.includes(key)) return url;
  }
  return null;
}

const CARRIER_PREFIXES: RegExp[] = [
  /^united\s*health\s*care\s+/i,
  /^unitedhealthcare\s+/i,
  /^aetna\s+/i,
  /^cigna\s+/i,
  /^humana\s+/i,
  /^kaiser\s*permanente\s+/i,
  /^anthem\s*(blue\s*cross\s*)?(blue\s*shield\s*)?/i,
  /^blue\s*cross\s*blue\s*shield(\s+of\s+\w+(\s+\w+)*)?\s+/i,
  /^bcbsm?\s+/i,
];

function normalizeNetwork(raw: string): string {
  if (!raw || raw === "—" || raw === "-") return raw;
  let name = raw.trim();
  for (const prefix of CARRIER_PREFIXES) {
    const stripped = name.replace(prefix, "").trim();
    if (stripped.length > 0 && stripped !== name) {
      name = stripped;
      break;
    }
  }
  return name.toLowerCase().replace(/\b([a-z])/g, c => c.toUpperCase());
}

async function loadDataUrlDims(dataUrl: string): Promise<{ w: number; h: number }> {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve({ w: 0, h: 0 });
    img.src = dataUrl;
  });
}

async function fetchLogoData(url: string): Promise<{ dataUrl: string; nw: number; nh: number } | null> {
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const dataUrl = await new Promise<string>(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => resolve("");
      reader.readAsDataURL(blob);
    });
    if (!dataUrl) return null;
    const { nw, nh } = await new Promise<{ nw: number; nh: number }>(resolve => {
      const img = new Image();
      img.onload = () => resolve({ nw: img.naturalWidth, nh: img.naturalHeight });
      img.onerror = () => resolve({ nw: 0, nh: 0 });
      img.src = dataUrl;
    });
    return { dataUrl, nw, nh };
  } catch {
    return null;
  }
}

function parseDataUrl(dataUrl: string): { base64: string; ext: "png" | "jpeg" } | null {
  const m = dataUrl.match(/^data:image\/(png|jpe?g);base64,(.+)$/s);
  if (!m) return null;
  const ext = m[1].startsWith("jp") ? "jpeg" : "png";
  return { base64: m[2], ext: ext as "png" | "jpeg" };
}

const XL_NAVY   = "FF0B1C2E";
const XL_META   = "FF94AFC7";
const XL_SECT_BG = "FFEEF2F7";
const XL_SECT_TX = "FF4A5568";
const XL_BORDER = "FFE2E8F0";
const XL_LABEL_TX = "FF4A5568";
const XL_MUTED  = "FF94A3B8";
const XL_SAVE   = "FF0A6E3A";
const XL_INCR   = "FFB91C1C";
const XL_BEST   = "FF059669";
const XL_WHITE  = "FFFFFFFF";
const XL_ALT_ROW = "FFF9FAFB";

const ROLE_HEADER_TINTS: Record<string, string> = {
  current:      "FFDBEAFE",
  alternative1: "FFDCFCE7",
  alternative2: "FFFEF9C3",
  alternative3: "FFFEE2E2",
  alternative4: "FFDBEAFE",
  alternative5: "FFDCFCE7",
};

const ROLE_DATA_TINTS: Record<string, string> = {
  current:      "FFEFF6FF",
  alternative1: "FFF0FDF4",
  alternative2: "FFFFFEF5",
  alternative3: "FFFFF5F5",
  alternative4: "FFEFF6FF",
  alternative5: "FFF0FDF4",
};

type XLBorder = ExcelJS.Border;
const thinBorder: XLBorder = { style: "thin", color: { argb: XL_BORDER } };
const defaultBorders: Partial<ExcelJS.Borders> = {
  top: thinBorder, bottom: thinBorder,
};
const bestLeftBorder: XLBorder = { style: "medium", color: { argb: XL_BEST } };

function formatLongDate(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  // Use UTC getters so YYYY-MM-DD strings don't shift by a day in negative timezones
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function applyHeaderRows(ws: ExcelJS.Worksheet, analysis: QuoteAnalysis, totalCols: number, sheetTitle?: string) {
  const headerTitle = sheetTitle
    ? `${analysis.groupName} — ${sheetTitle}`
    : `${analysis.groupName} — Plan Analysis`;
  const brokerLine = [analysis.brokerName, analysis.brokerageName].filter(Boolean).join(", ");
  const metaParts = [
    analysis.effectiveDate ? `Effective: ${formatLongDate(analysis.effectiveDate)}` : null,
    brokerLine ? `Broker: ${brokerLine}` : null,
    analysis.analystName ? `Prepared by: ${analysis.analystName}` : null,
  ].filter(Boolean).join("   ·   ");

  const r1 = ws.addRow([headerTitle]);
  r1.height = 36;
  ws.mergeCells(r1.number, 1, r1.number, totalCols);
  const c1 = r1.getCell(1);
  c1.font = { name: "Aptos", size: 17, bold: true, color: { argb: XL_WHITE } };
  c1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: XL_NAVY } };
  c1.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  const r2 = ws.addRow([metaParts]);
  r2.height = 22;
  ws.mergeCells(r2.number, 1, r2.number, totalCols);
  const c2 = r2.getCell(1);
  c2.font = { name: "Aptos", size: 10, color: { argb: XL_META } };
  c2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: XL_NAVY } };
  c2.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
}

function addSectionDivider(ws: ExcelJS.Worksheet, label: string, totalCols: number) {
  const r = ws.addRow([label.toUpperCase()]);
  r.height = 28;
  ws.mergeCells(r.number, 1, r.number, totalCols);
  const c = r.getCell(1);
  c.font = { name: "Aptos", size: 12, bold: true, color: { argb: XL_WHITE } };
  c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A2744" } };
  c.alignment = { vertical: "middle", indent: 1 };
  c.border = { top: thinBorder, bottom: thinBorder };
}

function addFooterRow(ws: ExcelJS.Worksheet, analysis: QuoteAnalysis, totalCols: number) {
  const brokerName = analysis.brokerageName || analysis.brokerName || "Paragon OS";
  const dateStr = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const footerText = `${brokerName}   ·   Confidential   ·   Generated: ${dateStr}`;
  const r = ws.addRow([footerText]);
  r.height = 18;
  ws.mergeCells(r.number, 1, r.number, totalCols);
  const c = r.getCell(1);
  c.font = { name: "Aptos", size: 9, italic: true, color: { argb: XL_MUTED } };
  c.alignment = { vertical: "middle", indent: 1 };
  c.border = { top: thinBorder };
}

function styleDataRow(
  row: ExcelJS.Row,
  roles: string[],
  bestIdx: number,
  isOdd: boolean,
  opts?: { deltaValues?: (string | null)[]; isBold?: boolean; topBorder?: boolean; emphasis?: boolean }
) {
  row.height = opts?.emphasis ? 26 : 24;
  const labelCell = row.getCell(1);
  labelCell.font = { name: "Aptos", size: 11, bold: opts?.isBold || opts?.emphasis, color: { argb: XL_LABEL_TX } };
  labelCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: opts?.emphasis ? "FFEEF2F7" : (isOdd ? XL_ALT_ROW : XL_WHITE) } };
  labelCell.border = { ...defaultBorders };
  labelCell.alignment = { vertical: "middle", indent: 1 };

  for (let i = 0; i < roles.length; i++) {
    const cell = row.getCell(i + 2);
    const role = roles[i];
    const isBest = i === bestIdx;
    const isCurrent = role === "current";
    const fillColor = opts?.emphasis ? "FFEEF2F7" : (isOdd ? XL_ALT_ROW : XL_WHITE);

    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fillColor } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };

    let fontColor = "FF1A202C";
    let isNullData = false;
    if (opts?.deltaValues) {
      const dv = opts.deltaValues[i];
      if (dv && (dv.startsWith("-") || dv.startsWith("-$"))) fontColor = XL_SAVE;
      else if (dv && (dv.startsWith("+") && dv !== "+$0" && dv !== "+0.0%")) fontColor = XL_INCR;
      else if (dv === "No change" || dv === "—") { fontColor = XL_MUTED; isNullData = true; }
    } else if (cell.value === "—") {
      fontColor = XL_MUTED; isNullData = true;
    }
    cell.font = { name: "Aptos", size: 11, bold: opts?.isBold || opts?.emphasis, italic: isNullData, color: { argb: fontColor } };

    const borders: Partial<ExcelJS.Borders> = { ...defaultBorders };
    if (opts?.topBorder) borders.top = { style: "medium", color: { argb: XL_NAVY } };
    cell.border = borders;
  }
}

function findBestValueIdx(plans: (QuotePlan | undefined)[], roles: string[], currentPlan?: QuotePlan | undefined): number {
  let bestIdx = -1;
  let bestTotal = Infinity;
  for (let i = 0; i < roles.length; i++) {
    if (roles[i] === "current") continue;
    const plan = plans[i];
    if (!plan) continue;
    const annual = calcMonthlyAlt(plan, currentPlan) * 12;
    if (annual > 0 && annual < bestTotal) {
      bestTotal = annual;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function fmtDelta$(diff: number): string {
  if (Math.abs(diff) < 0.5) return "No change";
  const sign = diff >= 0 ? "+" : "-";
  return `${sign}${formatCurrency(Math.abs(diff))}`;
}

function fmtDeltaPct(diff: number, base: number): string {
  if (!base || Math.abs(diff) < 0.5) return "No change";
  const pct = (diff / base) * 100;
  const sign = diff >= 0 ? "+" : "-";
  return `${sign}${Math.abs(pct).toFixed(1)}%`;
}

function addCoverSheet(
  wb: ExcelJS.Workbook,
  analysis: QuoteAnalysis & { plans: QuotePlan[] },
  sortedCoverageTypes: string[],
  planEntries: { ct: string; planNum: number; label: string }[],
) {
  const COVER_COLS = 4;
  const ws = wb.addWorksheet("Cover", { views: [{ showGridLines: false }] });
  ws.columns = [
    { width: 14 },
    { width: 30 },
    { width: 42 },
    { width: 14 },
  ];
  ws.pageSetup = {
    orientation: "portrait",
    fitToPage: false,
    margins: { left: 0.4, right: 0.4, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
  };

  const solidFill = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
  const mergeRow = (rowNum: number, c1: number, c2: number) => ws.mergeCells(rowNum, c1, rowNum, c2);

  const currentPlans = analysis.plans.filter(p => p.role === "current");
  const currentCarrier = currentPlans[0]?.carrier ?? "—";
  let eligibleCount = "—";
  if (currentPlans[0]?.tiers) {
    const total = Object.values(currentPlans[0].tiers as Record<string, any>)
      .reduce((sum: number, t: any) => sum + (Number(t?.count) || 0), 0);
    if (total > 0) eligibleCount = String(total);
  }
  const lineLabels = sortedCoverageTypes.map(ct => COVERAGE_TYPES.find(c => c.value === ct)?.label ?? ct);
  const linesStr = lineLabels.join(", ");
  const ctSubtitle = lineLabels.length === 1 ? `${lineLabels[0]} Plan Analysis` : "Renewal Analysis";
  const effStr = analysis.effectiveDate ? `  ·  Effective ${formatLongDate(analysis.effectiveDate)}` : "";
  const subtitle = `${ctSubtitle}${effStr}`;
  const brokerName = analysis.brokerName ?? "";
  const agencyName = analysis.brokerageName ?? "";
  const today = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

  // ── HEADER BLOCK (navy) ──
  // Row 1: Group name large
  const r2 = ws.addRow([analysis.groupName]);
  r2.height = 52;
  mergeRow(r2.number, 1, COVER_COLS);
  r2.getCell(1).fill = solidFill(XL_NAVY);
  r2.getCell(1).font = { name: "Aptos", size: 28, bold: true, color: { argb: XL_WHITE } };
  r2.getCell(1).alignment = { vertical: "middle", indent: 1 };

  // Row 3: subtitle
  const r3 = ws.addRow([subtitle]);
  r3.height = 26;
  mergeRow(r3.number, 1, COVER_COLS);
  r3.getCell(1).fill = solidFill(XL_NAVY);
  r3.getCell(1).font = { name: "Aptos", size: 11, color: { argb: XL_META } };
  r3.getCell(1).alignment = { vertical: "middle", indent: 1 };

  // Row 4: navy bottom padding
  const r4 = ws.addRow([""]);
  r4.height = 14;
  mergeRow(r4.number, 1, COVER_COLS);
  r4.getCell(1).fill = solidFill(XL_NAVY);

  // ── WHITE SPACER ──
  ws.addRow([""]).height = 16;

  // ── PREPARED FOR / PREPARED BY ──
  const rPrepLbl = ws.addRow(["PREPARED FOR", "", "PREPARED BY", ""]);
  rPrepLbl.height = 16;
  mergeRow(rPrepLbl.number, 1, 2);
  mergeRow(rPrepLbl.number, 3, 4);
  const prepLblFont: Partial<ExcelJS.Font> = { name: "Aptos", size: 8, bold: true, color: { argb: XL_MUTED } };
  rPrepLbl.getCell(1).font = prepLblFont;
  rPrepLbl.getCell(1).alignment = { vertical: "bottom", indent: 1 };
  rPrepLbl.getCell(3).font = prepLblFont;
  rPrepLbl.getCell(3).alignment = { vertical: "bottom", indent: 1 };

  const rPrepNames = ws.addRow([analysis.groupName, "", brokerName || "—", ""]);
  rPrepNames.height = 32;
  mergeRow(rPrepNames.number, 1, 2);
  mergeRow(rPrepNames.number, 3, 4);
  const prepNameFont: Partial<ExcelJS.Font> = { name: "Aptos", size: 15, bold: true, color: { argb: XL_NAVY } };
  rPrepNames.getCell(1).font = prepNameFont;
  rPrepNames.getCell(1).alignment = { vertical: "middle", indent: 1 };
  rPrepNames.getCell(3).font = prepNameFont;
  rPrepNames.getCell(3).alignment = { vertical: "middle", indent: 1 };

  if (agencyName) {
    const rAgency = ws.addRow(["", "", agencyName, ""]);
    rAgency.height = 20;
    mergeRow(rAgency.number, 1, 2);
    mergeRow(rAgency.number, 3, 4);
    rAgency.getCell(3).font = { name: "Aptos", size: 10, color: { argb: "FF374151" } };
    rAgency.getCell(3).alignment = { vertical: "middle", indent: 1 };
  }

  // ── SPACER ──
  ws.addRow([""]).height = 18;

  // ── KEY FACTS ──
  const rKfHdr = ws.addRow(["KEY FACTS"]);
  rKfHdr.height = 28;
  mergeRow(rKfHdr.number, 1, COVER_COLS);
  rKfHdr.getCell(1).fill = solidFill("FF1A2744");
  rKfHdr.getCell(1).font = { name: "Aptos", size: 12, bold: true, color: { argb: XL_WHITE } };
  rKfHdr.getCell(1).alignment = { vertical: "middle", horizontal: "center" };

  const rKfSub = ws.addRow(["EFFECTIVE DATE", "CURRENT CARRIER", "ELIGIBLE EMPLOYEES", "LINES INCLUDED"]);
  rKfSub.height = 20;
  for (let c = 1; c <= 4; c++) {
    const cell = rKfSub.getCell(c);
    cell.font = { name: "Aptos", size: 8, bold: true, color: { argb: XL_MUTED } };
    cell.fill = solidFill("FFF8FAFC");
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = { bottom: { style: "thin", color: { argb: XL_BORDER } } };
  }

  const effDateDisplay = analysis.effectiveDate ? (formatLongDate(analysis.effectiveDate) ?? "—") : "—";
  const rKfData = ws.addRow([effDateDisplay, currentCarrier, eligibleCount, linesStr]);
  rKfData.height = 36;
  for (let c = 1; c <= 4; c++) {
    const cell = rKfData.getCell(c);
    cell.font = { name: "Aptos", size: 13, bold: true, color: { argb: XL_NAVY } };
    cell.fill = solidFill(XL_WHITE);
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = { bottom: { style: "thin", color: { argb: XL_BORDER } } };
  }

  // ── SPACER ──
  ws.addRow([""]).height = 14;

  // ── WHAT'S INSIDE ──
  const rWiHdr = ws.addRow(["WHAT'S INSIDE"]);
  rWiHdr.height = 28;
  mergeRow(rWiHdr.number, 1, COVER_COLS);
  rWiHdr.getCell(1).fill = solidFill("FF1A2744");
  rWiHdr.getCell(1).font = { name: "Aptos", size: 12, bold: true, color: { argb: XL_WHITE } };
  rWiHdr.getCell(1).alignment = { vertical: "middle", horizontal: "center" };

  const CT_DESCS: Record<string, string> = {
    medical:      "Plan design, enrollment, and rates — Current, Renewal, and alternatives",
    dental:       "Plan design, enrollment, and rates",
    vision:       "Plan design, enrollment, and rates",
    life:         "Benefit design, volume, and rates",
    vol_life:     "Voluntary life benefit design and rates",
    std:          "Short-term disability benefit design and rates",
    ltd:          "Long-term disability benefit design and rates",
    vol_ci:       "Voluntary critical illness benefit design and rates",
    vol_accident: "Voluntary accident benefit design and rates",
    vol_hospital: "Voluntary hospital indemnity benefit design and rates",
  };

  const sheetEntries: { num: string; name: string; desc: string }[] = [];
  let sheetNum = 1;
  if (planEntries.length >= 2) {
    sheetEntries.push({
      num: String(sheetNum++).padStart(2, "0"),
      name: "Summary",
      desc: "Side-by-side annual premium across all coverage lines and scenarios",
    });
  }
  for (const { ct, label } of planEntries) {
    sheetEntries.push({
      num: String(sheetNum++).padStart(2, "0"),
      name: label,
      desc: CT_DESCS[ct] ?? "Plan design, enrollment, and rates",
    });
  }

  const XL_VIOLET = "FF5333FC";
  let wiOdd = false;
  for (const { num, name, desc } of sheetEntries) {
    wiOdd = !wiOdd;
    const r = ws.addRow([num, name, desc, ""]);
    r.height = 28;
    mergeRow(r.number, 3, 4);
    const fillArgb = wiOdd ? XL_ALT_ROW : XL_WHITE;
    const rowBorder: Partial<ExcelJS.Borders> = { bottom: { style: "thin", color: { argb: XL_BORDER } } };

    const numCell = r.getCell(1);
    numCell.font = { name: "Aptos", size: 13, bold: true, color: { argb: XL_VIOLET } };
    numCell.fill = solidFill(fillArgb);
    numCell.alignment = { vertical: "middle", horizontal: "center" };
    numCell.border = rowBorder;

    const nameCell = r.getCell(2);
    nameCell.font = { name: "Aptos", size: 11, bold: true, color: { argb: XL_NAVY } };
    nameCell.fill = solidFill(fillArgb);
    nameCell.alignment = { vertical: "middle", indent: 1 };
    nameCell.border = rowBorder;

    const descCell = r.getCell(3);
    descCell.font = { name: "Aptos", size: 10, color: { argb: "FF4B5563" } };
    descCell.fill = solidFill(fillArgb);
    descCell.alignment = { vertical: "middle", indent: 1, wrapText: true };
    descCell.border = rowBorder;
  }

  // ── FOOTER ──
  const footerBroker = agencyName || brokerName || "Paragon";
  const footerText = `${footerBroker}   ·   Confidential   ·   Generated: ${today}`;
  const rFooter = ws.addRow([footerText]);
  rFooter.height = 22;
  mergeRow(rFooter.number, 1, COVER_COLS);
  rFooter.getCell(1).font = { name: "Aptos", size: 9, italic: true, color: { argb: XL_MUTED } };
  rFooter.getCell(1).alignment = { vertical: "middle", horizontal: "center" };
  rFooter.getCell(1).border = { top: { style: "thin", color: { argb: XL_BORDER } } };
}

export async function exportToExcel(
  analysis: QuoteAnalysis & { plans: QuotePlan[] },
  getLogoUrl?: (carrier: string) => string | null,
) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Paragon";
  const coverageTypes = analysis.coverageTypes ?? [];
  const roles = getUsedRoles(analysis.plans);
  const totalCols = 1 + roles.length;

  const CT_ORDER = ["medical","dental","vision","life","vol_life","std","ltd","vol_ci","vol_accident","vol_hospital"];
  // Also pull any coverage types present in the plans but missing from the analysis
  // coverageTypes list (can happen if the API update call failed silently after parsing)
  const planCts = [...new Set(analysis.plans.map(p => p.coverageType))];
  const allCts = [...new Set([...coverageTypes, ...planCts])];
  const sortedCoverageTypes = [...allCts].sort(
    (a, b) => {
      const ai = CT_ORDER.indexOf(a); const bi = CT_ORDER.indexOf(b);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    }
  );

  const planEntries: { ct: string; planNum: number; label: string; headerTitle: string }[] = [];
  for (const ct of sortedCoverageTypes) {
    const ctLabel = COVERAGE_TYPES.find(c => c.value === ct)?.label ?? ct;
    const nums = getPlanNumbers(analysis.plans, ct);
    for (const planNum of nums) {
      const plansForSlot = roles.map(r => getPlan(analysis.plans, ct, planNum, r));
      let label: string;
      let headerTitle: string;
      if (ct === "dental") {
        // Name the tab after the plan type when it's DHMO; otherwise use generic numbering
        const isDhmo = plansForSlot.some(p => /dhmo/i.test(String(p?.planType ?? "")));
        label      = isDhmo ? "DHMO" : (nums.length > 1 ? `Dental Plan ${planNum}` : "Dental");
        headerTitle = isDhmo ? "Dental DHMO" : label;
      } else if (ct === "life") {
        label       = "Basic Life AD&D";
        headerTitle = "Group Basic Life and AD&D";
      } else if (ct === "vol_life") {
        label       = "Voluntary Life";
        headerTitle = "Voluntary Life and AD&D";
      } else {
        label       = nums.length > 1 ? `${ctLabel} Plan ${planNum}` : ctLabel;
        headerTitle = label;
      }
      planEntries.push({ ct, planNum, label, headerTitle });
    }
  }

  const currentIdx = roles.indexOf("current");

  // ── Cover Sheet (always first) ──
  addCoverSheet(wb, analysis, sortedCoverageTypes, planEntries);

  // ── Summary Sheet (only when 2+ coverage lines) ──
  if (planEntries.length >= 2) {
  // Mirror the per-sheet dispCols pattern: "current" role → two equal-width sub-columns
  // (Current | Renewal), each 16 wide, matching the alt-column width of 32.
  type SumDispCol = { kind: "current" | "renewal" | "alt"; roleIdx: number; role: string };
  const sumDispCols: SumDispCol[] = [];
  for (let i = 0; i < roles.length; i++) {
    if (roles[i] === "current") {
      sumDispCols.push({ kind: "current", roleIdx: i, role: "current" });
      sumDispCols.push({ kind: "renewal", roleIdx: i, role: "current" });
    } else {
      sumDispCols.push({ kind: "alt", roleIdx: i, role: roles[i] });
    }
  }
  const sumTotalCols = 1 + sumDispCols.length;

  const sumWs = wb.addWorksheet("Summary", { views: [{ showGridLines: false }] });
  sumWs.columns = [
    { width: 38 },
    ...sumDispCols.map(dc => ({ width: dc.kind === "current" || dc.kind === "renewal" ? 16 : 32 })),
  ];
  sumWs.pageSetup = { orientation: "landscape", fitToPage: false, printTitlesRow: "1:2", margins: { left: 0.4, right: 0.4, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 } };
  applyHeaderRows(sumWs, analysis, sumTotalCols, "Financial Summary");

  // ── Accumulate totals ──
  let totalCurrent12 = 0;
  let totalRenewal12 = 0;
  const totalProposed12: number[] = roles.map(() => 0);
  for (const { ct, planNum } of planEntries) {
    const plans = roles.map(r => getPlan(analysis.plans, ct, planNum, r));
    const p0 = currentIdx >= 0 ? plans[currentIdx] : plans[0];
    const curr12 = calcMonthly(p0, "currentRate") * 12;
    const ren12 = calcMonthly(p0, "renewalRate") * 12;
    totalCurrent12 += curr12;
    totalRenewal12 += ren12 > 0 ? ren12 : curr12;
    plans.forEach((p, i) => {
      if (i !== currentIdx) totalProposed12[i] += calcMonthlyAlt(p, p0) * 12;
    });
  }

  // Best alt (lowest annual cost vs current)
  let sumBestRoleIdx = -1, sumBestRoleVal = Infinity;
  for (let i = 0; i < roles.length; i++) {
    if (i === currentIdx) continue;
    if (totalProposed12[i] > 0 && totalProposed12[i] < sumBestRoleVal) {
      sumBestRoleVal = totalProposed12[i];
      sumBestRoleIdx = i;
    }
  }
  const sumBestDispIdx = sumBestRoleIdx >= 0
    ? sumDispCols.findIndex(c => c.kind === "alt" && c.roleIdx === sumBestRoleIdx)
    : -1;

  // ── Per-row helpers ──
  const SUM_CURRENCY_FMT = '"$"#,##0.00';
  const applySumFmt = (row: ExcelJS.Row) => {
    for (let i = 0; i < sumDispCols.length; i++) {
      const cell = row.getCell(i + 2);
      if (typeof cell.value === "number") cell.numFmt = SUM_CURRENCY_FMT;
    }
  };

  const styleSumRow = (
    row: ExcelJS.Row,
    isOdd: boolean,
    opts?: { deltaVals?: (string | null | undefined)[]; isBold?: boolean; emphasis?: boolean }
  ) => {
    row.height = opts?.emphasis ? 26 : 24;
    const lc = row.getCell(1);
    lc.font = { name: "Aptos", size: 11, bold: opts?.isBold || opts?.emphasis, color: { argb: XL_LABEL_TX } };
    lc.fill = { type: "pattern", pattern: "solid", fgColor: { argb: opts?.emphasis ? "FFEEF2F7" : (isOdd ? XL_ALT_ROW : XL_WHITE) } };
    lc.border = { ...defaultBorders };
    lc.alignment = { vertical: "middle", indent: 1 };
    for (let i = 0; i < sumDispCols.length; i++) {
      const cell = row.getCell(i + 2);
      const isBest = i === sumBestDispIdx;
      const fillColor = opts?.emphasis ? "FFEEF2F7" : (isOdd ? XL_ALT_ROW : XL_WHITE);
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fillColor } };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      let fontColor = "FF1A202C";
      let isNull = false;
      if (opts?.deltaVals) {
        const dv = opts.deltaVals[i];
        if (dv && (dv.startsWith("-") || dv.startsWith("-$"))) fontColor = XL_SAVE;
        else if (dv && dv.startsWith("+") && dv !== "+$0" && dv !== "+0.0%") fontColor = XL_INCR;
        else if (dv === "No change" || dv === "—") { fontColor = XL_MUTED; isNull = true; }
      } else if (cell.value === "—") { fontColor = XL_MUTED; isNull = true; }
      cell.font = { name: "Aptos", size: 11, bold: opts?.isBold || opts?.emphasis, italic: isNull, color: { argb: fontColor } };
      const b: Partial<ExcelJS.Borders> = { ...defaultBorders };
      if (isBest) b.left = bestLeftBorder;
      cell.border = b;
    }
  };

  // ── Section header: Annual Premium by Coverage Line ──
  addSectionDivider(sumWs, "Annual Premium by Coverage Line", sumTotalCols);

  // ── Column header row ──
  const colHdrRow = sumWs.addRow(["Coverage Line", ...sumDispCols.map((dc, i) => {
    if (dc.kind === "current") return "Current";
    if (dc.kind === "renewal") return "Renewal";
    const base = ROLE_META[dc.role]?.label ?? dc.role;
    return i === sumBestDispIdx ? `${base}  \u2605 Rec.` : base;
  })]);
  colHdrRow.height = 24;
  colHdrRow.getCell(1).font = { name: "Aptos", size: 11, bold: true, color: { argb: XL_LABEL_TX } };
  colHdrRow.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: XL_SECT_BG } };
  colHdrRow.getCell(1).alignment = { vertical: "middle", indent: 1 };
  colHdrRow.getCell(1).border = defaultBorders;
  for (let i = 0; i < sumDispCols.length; i++) {
    const cell = colHdrRow.getCell(i + 2);
    cell.font = { name: "Aptos", size: 11, bold: true, color: { argb: i === sumBestDispIdx ? "FF065F46" : "FF1A202C" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFAFAFA" } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = { ...defaultBorders };
  }

  // ── Coverage line data rows ──
  let rowOdd = false;
  for (const { ct, planNum, label } of planEntries) {
    const plans = roles.map(r => getPlan(analysis.plans, ct, planNum, r));
    const p0 = currentIdx >= 0 ? plans[currentIdx] : plans[0];
    const curr12 = calcMonthly(p0, "currentRate") * 12;
    const ren12  = calcMonthly(p0, "renewalRate") * 12;
    const vals: (string | number)[] = sumDispCols.map(dc => {
      if (dc.kind === "current") return curr12 > 0 ? curr12 : "—";
      if (dc.kind === "renewal") {
        const r = ren12 > 0 ? ren12 : curr12;
        return r > 0 ? r : "—";
      }
      const prop12 = calcMonthlyAlt(plans[dc.roleIdx], p0) * 12;
      if (prop12 > 0) return prop12;
      return hasAnyAltRate(plans[dc.roleIdx]) ? "See Rates" : "—";
    });
    const row = sumWs.addRow([label, ...vals]);
    applySumFmt(row);
    styleSumRow(row, rowOdd);
    rowOdd = !rowOdd;
  }

  // ── Total Annual Premium ──
  addSectionDivider(sumWs, "Total Annual Premium", sumTotalCols);
  const totVals: (string | number)[] = sumDispCols.map(dc => {
    if (dc.kind === "current") return totalCurrent12 > 0 ? totalCurrent12 : "—";
    if (dc.kind === "renewal") {
      const r = totalRenewal12 > 0 ? totalRenewal12 : totalCurrent12;
      return r > 0 ? r : "—";
    }
    return totalProposed12[dc.roleIdx] > 0 ? totalProposed12[dc.roleIdx] : "—";
  });
  const totRow = sumWs.addRow(["Annual Total", ...totVals]);
  applySumFmt(totRow);
  styleSumRow(totRow, false, { isBold: true });

  // ── % vs Current ──
  const pctCurVals = sumDispCols.map(dc => {
    if (dc.kind === "current") return "—";
    if (dc.kind === "renewal") return totalCurrent12 ? fmtDeltaPct(totalRenewal12 - totalCurrent12, totalCurrent12) : "—";
    return totalProposed12[dc.roleIdx] && totalCurrent12
      ? fmtDeltaPct(totalProposed12[dc.roleIdx] - totalCurrent12, totalCurrent12) : "—";
  });
  const r_pctCur = sumWs.addRow(["% vs Current", ...pctCurVals]);
  styleSumRow(r_pctCur, true, { deltaVals: pctCurVals, isBold: true, emphasis: true });

  // ── $ vs Current ──
  const dolCurVals = sumDispCols.map(dc => {
    if (dc.kind === "current") return "—";
    if (dc.kind === "renewal") return totalCurrent12 ? fmtDelta$(totalRenewal12 - totalCurrent12) : "—";
    return totalProposed12[dc.roleIdx] && totalCurrent12
      ? fmtDelta$(totalProposed12[dc.roleIdx] - totalCurrent12) : "—";
  });
  const r_dolCur = sumWs.addRow(["$ vs Current", ...dolCurVals]);
  styleSumRow(r_dolCur, false, { deltaVals: dolCurVals, isBold: true, emphasis: true });

  // ── % vs Renewal (always shown for structural consistency) ──
  const sumRenBaseline = totalRenewal12 > 0 ? totalRenewal12 : totalCurrent12;
  const pctRenVals = sumDispCols.map(dc => {
    if (dc.kind === "current" || dc.kind === "renewal") return "—";
    return totalProposed12[dc.roleIdx] && sumRenBaseline
      ? fmtDeltaPct(totalProposed12[dc.roleIdx] - sumRenBaseline, sumRenBaseline) : "—";
  });
  const r_pctRen = sumWs.addRow(["% vs Renewal", ...pctRenVals]);
  styleSumRow(r_pctRen, true, { deltaVals: pctRenVals, isBold: true });

  // ── $ vs Renewal ──
  const dolRenVals = sumDispCols.map(dc => {
    if (dc.kind === "current" || dc.kind === "renewal") return "—";
    return totalProposed12[dc.roleIdx] && sumRenBaseline
      ? fmtDelta$(totalProposed12[dc.roleIdx] - sumRenBaseline) : "—";
  });
  const r_dolRen = sumWs.addRow(["$ vs Renewal", ...dolRenVals]);
  styleSumRow(r_dolRen, false, { deltaVals: dolRenVals, isBold: true });

  addFooterRow(sumWs, analysis, sumTotalCols);
  } // end if planEntries.length >= 2

  // ── Coverage Line Sheets ──
  type DispKind = "current" | "renewal" | "alt";
  interface DispCol { kind: DispKind; roleIdx: number; role: string }

  for (const { ct, planNum, label, headerTitle } of planEntries) {
    const fields = (COVERAGE_PLAN_FIELDS[ct] ?? []).filter(
      f => !["rateGuarantee","class1Label","class1Benefit","class1Maximum","class1GI","class2Label","class2Benefit","class2Maximum","class2GI"].includes(f.key)
    );
    const plans = roles.map(r => getPlan(analysis.plans, ct, planNum, r));

    // Build display columns: "current" role → two cols (Current Rate + Renewal Rate), alts → one col each
    const dispCols: DispCol[] = [];
    for (let i = 0; i < roles.length; i++) {
      if (roles[i] === "current") {
        dispCols.push({ kind: "current", roleIdx: i, role: "current" });
        dispCols.push({ kind: "renewal", roleIdx: i, role: "current" });
      } else {
        dispCols.push({ kind: "alt", roleIdx: i, role: roles[i] });
      }
    }
    const sheetTotalCols = 1 + dispCols.length;

    // Best alt index mapped to dispCols
    const bestRoleIdx = findBestValueIdx(plans, roles, currentIdx >= 0 ? plans[currentIdx] : plans[0]);
    const bestAltDispIdx = bestRoleIdx >= 0 ? dispCols.findIndex(c => c.kind === "alt" && c.roleIdx === bestRoleIdx) : -1;

    const sheetName = label.slice(0, 31);
    const ws = wb.addWorksheet(sheetName);
    // Col A: row labels (38); current/renewal sub-cols 16 each (combined 32 = same as one alt col); alts 32
    ws.columns = [
      { width: 38 },
      ...dispCols.map(dc => ({ width: dc.kind === "current" || dc.kind === "renewal" ? 16 : 32 })),
    ];
    ws.pageSetup = { orientation: "landscape", fitToPage: false, printTitlesRow: "1:2", margins: { left: 0.4, right: 0.4, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 } };

    applyHeaderRows(ws, analysis, sheetTotalCols, headerTitle);

    // ── Logo row (white, tall) ──
    const LOGO_ROW_H_PT = 54;
    const logoRow = ws.addRow(["", ...dispCols.map(() => "")]);
    logoRow.height = LOGO_ROW_H_PT;
    logoRow.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: XL_WHITE } };
    logoRow.getCell(1).border = defaultBorders;
    const logoRowIdx0 = logoRow.number - 1; // 0-based for EMU anchoring

    // Merge the two current columns (current + renewal) for a single logo cell
    const currDispIdx = dispCols.findIndex(c => c.kind === "current");
    if (currDispIdx >= 0) {
      ws.mergeCells(logoRow.number, currDispIdx + 2, logoRow.number, currDispIdx + 3);
    }

    // Style remaining non-renewal cells and embed logos
    for (let i = 0; i < dispCols.length; i++) {
      const dc = dispCols[i];
      if (dc.kind === "renewal") continue; // merged with current, skip
      const cell = logoRow.getCell(i + 2);
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: XL_WHITE } };
      cell.alignment = { horizontal: "center", vertical: "middle" };
      cell.border = { ...defaultBorders };

      const carrier = plans[dc.roleIdx]?.carrier;
      if (carrier && getLogoUrl) {
        const rawUrl = getLogoUrl(carrier);
        if (rawUrl) {
          const parsed = parseDataUrl(rawUrl);
          if (parsed) {
            try {
              // Cell pixel dimensions: merged current (15.75+15.75) = 31.5 chars, alt = 31.5 chars (col width 16 → ~15.75 chars effective)
              const cellWPx = Math.round(31.5 * 7);
              const cellHPx = Math.round(LOGO_ROW_H_PT * 96 / 72);

              const boxW = Math.round(cellWPx * 0.68);
              const boxH = Math.round(cellHPx * 0.68);
              const { scale: imgScale, nw, nh } = await new Promise<{ scale: number; nw: number; nh: number }>(res => {
                const img = new Image();
                img.onload = () => {
                  const scale = Math.min(boxW / img.naturalWidth, boxH / img.naturalHeight, 1);
                  res({ scale, nw: img.naturalWidth, nh: img.naturalHeight });
                };
                img.onerror = () => res({ scale: 1, nw: boxW, nh: boxH });
                img.src = rawUrl;
              });
              const dispW = Math.round(nw * imgScale);
              const dispH = Math.round(nh * imgScale);

              // Center offsets in EMUs (1 pixel = 9525 EMUs)
              const hOffEmu = Math.max(0, Math.round((cellWPx - dispW) / 2)) * 9525;
              const vOffEmu = Math.max(0, Math.round((cellHPx - dispH) / 2)) * 9525;

              const imgId = wb.addImage({ base64: parsed.base64, extension: parsed.ext });
              const nativeCol = i + 1; // 0-based column index
              ws.addImage(imgId, {
                tl: { nativeCol, nativeColOff: hOffEmu, nativeRow: logoRowIdx0, nativeRowOff: vOffEmu },
                ext: { width: dispW, height: dispH },
                editAs: "oneCell",
              } as any);
              cell.font = { name: "Aptos", size: 1, color: { argb: XL_WHITE } };
            } catch {
              cell.font = { name: "Aptos", size: 10, bold: true, color: { argb: "FF1A202C" } };
            }
          } else {
            cell.font = { name: "Aptos", size: 10, bold: true, color: { argb: "FF1A202C" } };
          }
        } else {
          cell.font = { name: "Aptos", size: 10, bold: true, color: { argb: "FF1A202C" } };
        }
      } else {
        cell.font = { name: "Aptos", size: 10, bold: true, color: { argb: "FF1A202C" } };
      }
    }

    // ── Carrier sub-label row (logos row already above; this row labels each column unit) ──
    const roleRow = ws.addRow(["", ...dispCols.map((dc, i) => {
      if (dc.kind === "current") return "Current";
      if (dc.kind === "renewal") return "Renewal";
      const base = ROLE_META[dc.role]?.label ?? dc.role;
      return i === bestAltDispIdx ? `${base}  \u2605 Rec.` : base;
    })]);
    roleRow.height = 24;
    const roleRowA = roleRow.getCell(1);
    roleRowA.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFAFAFA" } };
    roleRowA.border = defaultBorders;
    for (let i = 0; i < dispCols.length; i++) {
      const dc = dispCols[i];
      const cell = roleRow.getCell(i + 2);
      cell.font = { name: "Aptos", size: 11, bold: true, color: { argb: i === bestAltDispIdx ? "FF065F46" : "FF1A202C" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFAFAFA" } };
      cell.alignment = { horizontal: "center", vertical: "middle" };
      cell.border = { ...defaultBorders };
    }

    // ── CARRIER INFO full-width section header band ──
    addSectionDivider(ws, "Carrier Info", sheetTotalCols);

    // ── Per-row styler using dispCols ──
    const styleRow = (
      row: ExcelJS.Row,
      isOdd: boolean,
      opts?: { deltaVals?: (string | null)[]; isBold?: boolean; topBorder?: boolean; emphasis?: boolean },
    ) => {
      // Auto-grow row height for wrapped multi-line content (~14 px per line for 11pt)
      let maxLines = 1;
      for (let i = 0; i < dispCols.length; i++) {
        const v = row.getCell(i + 2).value;
        if (typeof v === "string") {
          const colW = dispCols[i].kind === "current" || dispCols[i].kind === "renewal" ? 16 : 32;
          const approxChars = Math.floor(colW * 1.15); // chars that fit per line
          const explicit = v.split("\n").length;
          const wrapped = Math.max(...v.split("\n").map(s => Math.ceil(s.length / approxChars)));
          maxLines = Math.max(maxLines, explicit, wrapped);
        }
      }
      row.height = Math.max(opts?.emphasis ? 26 : 24, 14 + (maxLines - 1) * 13);
      const lc = row.getCell(1);
      lc.font = { name: "Aptos", size: 11, bold: opts?.isBold || opts?.emphasis, color: { argb: XL_LABEL_TX } };
      lc.fill = { type: "pattern", pattern: "solid", fgColor: { argb: opts?.emphasis ? "FFEEF2F7" : (isOdd ? XL_ALT_ROW : XL_WHITE) } };
      lc.border = { ...defaultBorders };
      lc.alignment = { vertical: "middle", indent: 1, wrapText: true };
      for (let i = 0; i < dispCols.length; i++) {
        const cell = row.getCell(i + 2);
        const isBest = i === bestAltDispIdx;
        const dc = dispCols[i];
        const isCurrentCol = dc.kind === "current" || dc.kind === "renewal";
        const fillC = opts?.emphasis ? "FFEEF2F7" : (isOdd ? XL_ALT_ROW : XL_WHITE);
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fillC } };
        cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
        let fc = "FF1A202C";
        let isNullCell = false;
        if (opts?.deltaVals) {
          const dv = opts.deltaVals[i];
          if (dv?.startsWith("-")) fc = XL_SAVE;
          else if (dv && dv.startsWith("+") && dv !== "+$0" && dv !== "+0.0%") fc = XL_INCR;
          else if (dv === "No change" || dv === "—") { fc = XL_MUTED; isNullCell = true; }
        } else if (cell.value === "—") {
          fc = XL_MUTED; isNullCell = true;
        }
        cell.font = { name: "Aptos", size: 11, bold: opts?.isBold || opts?.emphasis, italic: isNullCell, color: { argb: fc } };
        const b: Partial<ExcelJS.Borders> = { ...defaultBorders };
        if (opts?.topBorder) b.top = { style: "medium", color: { argb: XL_NAVY } };
        cell.border = b;
      }
    };

    // ── CARRIER INFO ──
    // Helper: find the renewal dispCol index (if present) so we can merge current+renewal
    const renDispIdx = dispCols.findIndex(c => c.kind === "renewal");

    let odd = false;
    const addInfoRow = (lbl: string, getVal: (p: QuotePlan | undefined, kind: DispKind) => string) => {
      const vals = dispCols.map(dc => {
        if (dc.kind === "renewal") return "";
        return getVal(plans[dc.roleIdx], dc.kind);
      });
      const row = ws.addRow([lbl, ...vals]);
      // Merge current+renewal cells so the value spans the full column width
      if (currDispIdx >= 0 && renDispIdx >= 0) {
        ws.mergeCells(row.number, currDispIdx + 2, row.number, renDispIdx + 2);
      }
      styleRow(row, odd);
      odd = !odd;
    };

    addInfoRow("Carrier", (p) => p?.carrier ?? "—");
    addInfoRow("Plan Name", (p) => fieldVal(p, "planName"));
    addInfoRow("Plan Type", (p) => normalizePlanType(p?.planType) || "—");
    if (["medical", "dental", "vision"].includes(ct)) {
      addInfoRow("Network", (p) => normalizeNetwork(fieldVal(p, "network")));
    }
    if (ct !== "medical") {
      addInfoRow("Rate Guarantee", (p) => p?.rateGuarantee ?? "—");
    }
    if (ct === "medical") {
      addInfoRow("Funding Type", (p) => fieldVal(p, "fundingType"));
    }

    // Freeze all rows through carrier info so they stay fixed while benefits scroll
    ws.views = [{ showGridLines: false }];

    // ── PLAN DESIGN ──
    addSectionDivider(ws, "Plan Design", sheetTotalCols);
    odd = false;

    // Detect multi-class life (any plan has class1Label or class1Benefit populated)
    const isMultiClass = ct === "life" &&
      plans.some(p => { const pd = (p?.planData as any); return !!(pd?.class1Label || pd?.class1Benefit); });

    if (isMultiClass) {
      // Plan-wide fields only — skip per-class keys that will be rendered inside class blocks
      const perClassKeys = new Set(["benefit", "lifeMaximum", "guaranteedIssue"]);
      for (const f of fields) {
        if (perClassKeys.has(f.key)) continue;
        addInfoRow(f.label, (p) => fieldVal(p, f.key, f.type));
      }

      // Render one block per class
      const classBlocks = [
        { n: 1, labelKey: "class1Label", benefitKey: "class1Benefit", maxKey: "class1Maximum", giKey: "class1GI" },
        { n: 2, labelKey: "class2Label", benefitKey: "class2Benefit", maxKey: "class2Maximum", giKey: "class2GI" },
      ];
      for (const { n, labelKey, benefitKey, maxKey, giKey } of classBlocks) {
        const hasClass = plans.some(p => {
          const pd = (p?.planData as any);
          return !!(pd?.[labelKey] || pd?.[benefitKey]);
        });
        if (!hasClass) continue;

        // Use the first non-null label across all plans as the representative class name
        const classLabel = plans.map(p => (p?.planData as any)?.[labelKey]).find(v => v) ?? `Class ${n}`;

        // Class sub-header row — light gray band, full width
        const classHdrRow = ws.addRow([`Class ${n}: ${classLabel}`, ...dispCols.map(() => "")]);
        classHdrRow.height = 24;
        const classHdrA = classHdrRow.getCell(1);
        classHdrA.font = { name: "Aptos", size: 11, bold: true, color: { argb: "FF374151" } };
        classHdrA.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F4F6" } };
        classHdrA.alignment = { vertical: "middle", indent: 1 };
        classHdrA.border = defaultBorders;
        for (let ci = 0; ci < dispCols.length; ci++) {
          const cell = classHdrRow.getCell(ci + 2);
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F4F6" } };
          cell.border = { ...defaultBorders };
        }

        // Benefit Amount — always render if any plan has a value
        addInfoRow("  Benefit Amount", (p) => fieldVal(p, benefitKey));
        // Maximum — only if at least one plan has data
        if (plans.some(p => !!(p?.planData as any)?.[maxKey])) {
          addInfoRow("  Maximum", (p) => fieldVal(p, maxKey));
        }
        // Guaranteed Issue — only if at least one plan has data
        if (plans.some(p => !!(p?.planData as any)?.[giKey])) {
          addInfoRow("  Guaranteed Issue", (p) => fieldVal(p, giKey));
        }
      }
    } else {
      const ORTHO_KEYS = new Set(["orthodontiaCoinsurance", "orthodontiaMaximum"]);
      for (const f of fields) {
        addInfoRow(f.label, (p) => {
          if (ct === "life" && f.key === "benefit") return lifeBenefitVal(p);
          const v = fieldVal(p, f.key, f.type);
          return ORTHO_KEYS.has(f.key) && v === "—" ? "n/a" : v;
        });
      }
    }

    // ── ENROLLMENT & RATES ──
    addSectionDivider(ws, "Enrollment & Rates", sheetTotalCols);
    const isComposite = COMPOSITE_COVERAGE_TYPES.has(ct);

    odd = false;
    if (isComposite) {
      // Composite coverage types (life, std, ltd, vol_life): show one Benefit Volume row with the
      // actual dollar volume per column, then a separate Rate row — matching broker spreadsheet format.
      const srcPlan = plans[currentIdx >= 0 ? currentIdx : 0];
      const tierKey = "single";
      const tierLabel = ct === "std" ? "Wkly Benefit Volume"
        : (ct === "life" || ct === "vol_life") ? "Benefit Volume"
        : ct === "ltd" ? "Monthly Payroll"
        : "Enrolled Lives";

      // Show enrolled count in parentheses from the source (current) plan
      const srcTier = (srcPlan?.tiers as any)?.[tierKey];
      const liveCount = parseInt(String(srcTier?.count ?? "")) || 0;
      const volumeLabel = liveCount > 0 ? `${tierLabel} (${liveCount})` : tierLabel;

      // Volume dollar amount per column (renewal uses same group volume as current)
      const getVol = (p: QuotePlan | undefined): number => {
        const t = (p?.tiers as any)?.[tierKey];
        if (ct === "life" || ct === "vol_life") return parseFloat(String(t?.lifeVolume ?? "")) || 0;
        if (ct === "std") return parseFloat(String(t?.weeklyBenefitVolume ?? "")) || 0;
        if (ct === "ltd") return parseFloat(String(t?.monthlyPayroll ?? "")) || 0;
        return parseFloat(String(t?.count ?? "")) || 0;
      };
      const srcForVol = plans[currentIdx >= 0 ? currentIdx : 0];
      const volVals = dispCols.map(dc => {
        const p = dc.kind === "renewal" ? srcForVol : plans[dc.roleIdx];
        const v = getVol(p);
        return v > 0 ? v : "—";
      });
      const volRow = ws.addRow([volumeLabel, ...volVals]);
      for (let ci = 0; ci < dispCols.length; ci++) {
        const cell = volRow.getCell(ci + 2);
        if (typeof cell.value === "number") cell.numFmt = '"$"#,##0.00';
      }
      styleRow(volRow, odd);
      odd = !odd;

      // Rate row — reads from tiers.single so it always shows even when planData fields are blank
      const rateLabel = (ct === "life" || ct === "vol_life") ? "Rate (per $1,000)"
        : ct === "std" ? "Rate (per $10 Benefit)"
        : ct === "ltd" ? "Rate (per $100 Payroll)"
        : "Rate";
      const rateVals = dispCols.map(dc => {
        const p = plans[dc.roleIdx];
        if (dc.kind === "current") return rateNum(p, tierKey, "currentRate");
        if (dc.kind === "renewal") return rateNum(p, tierKey, "renewalRate");
        return rateNumAlt(p, tierKey);
      });
      const rateRow = ws.addRow([rateLabel, ...rateVals.map(n => n > 0 ? n : "—")]);
      for (let ci = 0; ci < dispCols.length; ci++) {
        const cell = rateRow.getCell(ci + 2);
        if (typeof cell.value === "number") cell.numFmt = '"$"#,##0.000000';
      }
      styleRow(rateRow, odd);
      odd = !odd;
    } else {
      // Non-composite: one row per tier with rate values and enrollment count in label
      for (const [tierKey, tierLabel] of Object.entries(TIER_LABELS_FULL)) {
        const srcPlan = plans[currentIdx >= 0 ? currentIdx : 0];
        const enrollCount = volumeValXL(srcPlan, tierKey, ct);
        const tierDisplayLabel = enrollCount !== "—" ? `${tierLabel} (${enrollCount})` : tierLabel;

        // Write actual numbers (not formatted strings) so Excel won't flag "Number Stored as Text"
        const rateNums = dispCols.map(dc => {
          const p = plans[dc.roleIdx];
          if (dc.kind === "current") return rateNum(p, tierKey, "currentRate");
          if (dc.kind === "renewal") return rateNum(p, tierKey, "renewalRate");
          return rateNumAlt(p, tierKey);
        });
        const row = ws.addRow([tierDisplayLabel, ...rateNums.map(n => n > 0 ? n : "—")]);
        for (let ci = 0; ci < dispCols.length; ci++) {
          const cell = row.getCell(ci + 2);
          if (typeof cell.value === "number") cell.numFmt = '"$"#,##0.00';
        }
        styleRow(row, odd);
        odd = !odd;
      }
    }

    // ── PREMIUM SUMMARY ──
    const p0 = plans[currentIdx >= 0 ? currentIdx : 0];
    const currMonthly = calcMonthly(p0, "currentRate");
    const renMonthly  = calcMonthly(p0, "renewalRate");
    const current12   = currMonthly * 12;
    const renewal12   = renMonthly > 0 ? renMonthly * 12 : current12;

    const psecHdrRow = ws.addRow(["PREMIUM SUMMARY", ...dispCols.map(() => "")]);
    psecHdrRow.height = 28;
    ws.mergeCells(psecHdrRow.number, 1, psecHdrRow.number, sheetTotalCols);
    const psecCell = psecHdrRow.getCell(1);
    psecCell.font = { name: "Aptos", size: 12, bold: true, color: { argb: XL_WHITE } };
    psecCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A2744" } };
    psecCell.alignment = { vertical: "middle", indent: 1 };

    odd = false;
    const CURRENCY_FMT = '"$"#,##0.00';
    const addPremVals = (lbl: string, vals: (string | number)[], opts?: { deltaVals?: (string | null)[]; isBold?: boolean; topBorder?: boolean; emphasis?: boolean }) => {
      const row = ws.addRow([lbl, ...vals]);
      for (let ci = 0; ci < dispCols.length; ci++) {
        const cell = row.getCell(ci + 2);
        if (typeof cell.value === "number") cell.numFmt = CURRENCY_FMT;
      }
      styleRow(row, odd, opts);
      odd = !odd;
    };

    addPremVals("Monthly Premium", dispCols.map(dc => {
      if (dc.kind === "current") return currMonthly > 0 ? currMonthly : "—";
      if (dc.kind === "renewal") return renMonthly  > 0 ? renMonthly  : "—";
      const m = calcMonthlyAlt(plans[dc.roleIdx], p0);
      return m > 0 ? m : "—";
    }));

    addPremVals("Annual Premium", dispCols.map(dc => {
      if (dc.kind === "current") return current12 > 0 ? current12 : "—";
      if (dc.kind === "renewal") return renewal12 > 0 ? renewal12 : "—";
      const m = calcMonthlyAlt(plans[dc.roleIdx], p0) * 12;
      return m > 0 ? m : "—";
    }));

    const pctCurVals = dispCols.map(dc => {
      if (dc.kind === "current") return "—";
      if (dc.kind === "renewal") return current12 ? fmtDeltaPct(renewal12 - current12, current12) : "—";
      const prop = calcMonthlyAlt(plans[dc.roleIdx], p0) * 12;
      return prop && current12 ? fmtDeltaPct(prop - current12, current12) : "—";
    });
    addPremVals("% vs Current", pctCurVals, { deltaVals: pctCurVals, isBold: true, emphasis: true });

    const dolCurVals = dispCols.map(dc => {
      if (dc.kind === "current") return "—";
      if (dc.kind === "renewal") return current12 ? fmtDelta$(renewal12 - current12) : "—";
      const prop = calcMonthlyAlt(plans[dc.roleIdx], p0) * 12;
      return prop && current12 ? fmtDelta$(prop - current12) : "—";
    });
    addPremVals("$ vs Current", dolCurVals, { deltaVals: dolCurVals, isBold: true, emphasis: true });

    // Always show renewal delta rows so every sheet has the same premium summary structure.
    // When renewal === current (carrier held flat), the alt deltas vs renewal are still useful.
    const renBaseline12 = renewal12 > 0 ? renewal12 : current12;
    const pctRenVals = dispCols.map(dc => {
      if (dc.kind === "current" || dc.kind === "renewal") return "—";
      const prop = calcMonthlyAlt(plans[dc.roleIdx], p0) * 12;
      return prop && renBaseline12 ? fmtDeltaPct(prop - renBaseline12, renBaseline12) : "—";
    });
    addPremVals("% vs Renewal", pctRenVals, { deltaVals: pctRenVals, isBold: true });

    const dolRenVals = dispCols.map(dc => {
      if (dc.kind === "current" || dc.kind === "renewal") return "—";
      const prop = calcMonthlyAlt(plans[dc.roleIdx], p0) * 12;
      return prop && renBaseline12 ? fmtDelta$(prop - renBaseline12) : "—";
    });
    addPremVals("$ vs Renewal", dolRenVals, { deltaVals: dolRenVals, isBold: true });

    addFooterRow(ws, analysis, sheetTotalCols);
  }

  const fileName = `${analysis.title.replace(/[^a-z0-9]/gi, "_")}_${analysis.groupName.replace(/[^a-z0-9]/gi, "_")}.xlsx`;
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  saveAs(blob, fileName);
}

// ── PDF Export ───────────────────────────────────────────────────────────────

// Full tier names used in the PDF (distinct from the abbreviated UI labels)
const TIER_LABELS_PDF: Record<string, string> = {
  single:   "Employee Only",
  eeSpouse: "Employee + Spouse",
  eeChild:  "Employee + Child(ren)",
  family:   "Employee + Family",
};

const PAGE_W = 792;
const MARGIN = 28;
const USABLE_W = PAGE_W - MARGIN * 2;
const COL_LABEL = 152;

const DARK:     [number, number, number] = [17, 24, 78];
const ACCENT:   [number, number, number] = [30, 86, 200];
const SECT:     [number, number, number] = [40, 56, 106];
const LABEL_BG: [number, number, number] = [248, 250, 252];

const ROLE_COLORS: Record<string, { bg: [number, number, number]; text: [number, number, number] }> = {
  current:      { bg: [219, 234, 254], text: [29, 78, 216]   },
  alternative1: { bg: [209, 250, 229], text: [4, 120, 87]    },
  alternative2: { bg: [237, 233, 254], text: [109, 40, 217]  },
  alternative3: { bg: [254, 243, 199], text: [146, 64, 14]   },
  alternative4: { bg: [255, 228, 230], text: [159, 18, 57]   },
  alternative5: { bg: [224, 242, 254], text: [3, 105, 161]   },
};

function drawHeader(doc: any, analysis: QuoteAnalysis, label: string) {
  doc.setFillColor(...DARK);
  doc.rect(0, 0, PAGE_W, 28, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  const brokerParts = [analysis.brokerName, analysis.brokerageName].filter(Boolean);
  const brokerSuffix = brokerParts.length ? `   |   ${brokerParts.join(" / ")}` : "";
  doc.text(`${analysis.groupName}   |   ${analysis.title}   |   Eff. ${analysis.effectiveDate ?? "-"}${brokerSuffix}`, MARGIN, 18);

  doc.setFillColor(...ACCENT);
  doc.rect(0, 28, PAGE_W, 17, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text(label.toUpperCase(), MARGIN, 40);
}

interface AgencyBrandInfo {
  logoDataUrl?: string | null;
  brandPrimary?: string | null;
  name?: string | null;
}

export async function exportToPDF(
  analysis: QuoteAnalysis & { plans: QuotePlan[] },
  getLogoUrl?: (carrier: string) => string | null,
  agency?: AgencyBrandInfo | null,
): Promise<void> {
  return generateAndPrintPdf(analysis, getLogoUrl, agency);
}

// ── Legacy jsPDF implementation (retired — kept for reference only) ────────────
// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function _legacyExportToPDF(
  analysis: QuoteAnalysis & { plans: QuotePlan[] },
  getLogoUrl?: (carrier: string) => string | null,
) {
  const { default: jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "letter" });
  const coverageTypes = analysis.coverageTypes ?? [];
  const roles = getUsedRoles(analysis.plans);

  // Include coverage types present in plans but missing from analysis.coverageTypes
  const planCtsPdf = [...new Set(analysis.plans.map(p => p.coverageType))];
  const allCtsPdf = [...new Set([...coverageTypes, ...planCtsPdf])];
  const CT_ORDER_PDF = ["medical","dental","vision","life","vol_life","std","ltd","vol_ci","vol_accident","vol_hospital"];
  const sortedCtsPdf = [...allCtsPdf].sort((a, b) => {
    const ai = CT_ORDER_PDF.indexOf(a); const bi = CT_ORDER_PDF.indexOf(b);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });

  const planEntries: { ct: string; planNum: number; label: string }[] = [];
  for (const ct of sortedCtsPdf) {
    const ctLabel = COVERAGE_TYPES.find(c => c.value === ct)?.label ?? ct;
    const nums = getPlanNumbers(analysis.plans, ct);
    for (const planNum of nums) {
      const label = nums.length > 1 ? `${ctLabel} Plan ${planNum}` : ctLabel;
      planEntries.push({ ct, planNum, label });
    }
  }

  // Cap data columns at 200pt so 2-plan layouts don't sprawl across the full page
  const MAX_DATA_COL = 200;
  const dataColW = Math.min(Math.floor((USABLE_W - COL_LABEL) / roles.length), MAX_DATA_COL);
  const lastDataColW = dataColW;
  const tableW = COL_LABEL + dataColW * roles.length;

  // ── Page 1: Financial Cost Analysis Summary ────────────────────────────────
  if (planEntries.length > 0) {
    drawHeader(doc, analysis, "Financial Cost Analysis");

    const GREEN: [number, number, number] = [1, 107, 255];
    const RED:   [number, number, number] = [220, 38, 38];

    const currentIdx = roles.indexOf("current");
    let totalCurrent12 = 0;
    let totalRenewal12 = 0;
    const totalProposed12: number[] = roles.map(() => 0);

    const sumSectionIndices = new Set<number>();
    const sumBody: any[][] = [];
    const addSumSection = (t: string) => { sumSectionIndices.add(sumBody.length); sumBody.push([t, ...roles.map(() => "")]); };
    const addSumRow = (...cols: any[]) => sumBody.push(cols);

    addSumSection("ANNUAL PREMIUM BY LINE");

    for (const { ct, planNum, label } of planEntries) {
      const plans = roles.map(r => getPlan(analysis.plans, ct, planNum, r));
      const currentPlan = currentIdx >= 0 ? plans[currentIdx] : plans[0];
      const curr12 = calcMonthly(currentPlan, "currentRate") * 12;
      const ren12  = calcMonthly(currentPlan, "renewalRate") * 12;
      totalCurrent12 += curr12;
      totalRenewal12 += ren12 > 0 ? ren12 : curr12;
      plans.forEach((p, i) => {
        if (i !== currentIdx) totalProposed12[i] += calcMonthlyAlt(p, currentPlan) * 12;
      });

      addSumRow(
        label,
        ...plans.map((p, i) => {
          if (i === currentIdx) {
            const c = calcMonthly(p, "currentRate") * 12;
            const r = calcMonthly(p, "renewalRate") * 12;
            if (c > 0 || r > 0) {
              return r > 0 && c > 0 && r !== c ? `${formatCurrency(c)} → ${formatCurrency(r)}` : formatCurrency(r || c);
            }
            const hasAnyRate = p && Object.values(p.tiers as any).some((t: any) => (t?.currentRate ?? 0) > 0 || (t?.renewalRate ?? 0) > 0);
            return hasAnyRate
              ? { content: "See Rates", styles: { fontStyle: "italic" as const, textColor: [120, 120, 140] as [number, number, number] } }
              : "—";
          }
          const prop12 = calcMonthlyAlt(p, currentPlan) * 12;
          if (prop12 > 0) return formatCurrency(prop12);
          return hasAnyAltRate(p)
            ? { content: "See Rates", styles: { fontStyle: "italic" as const, textColor: [120, 120, 140] as [number, number, number] } }
            : "—";
        }),
      );
    }

    // ── Totals section ──
    addSumSection("TOTAL ANNUAL PREMIUM");
    addSumRow(
      "Annual Total",
      ...roles.map((_, i) => {
        if (i === currentIdx) {
          if (!totalCurrent12 && !totalRenewal12) return "—";
          return totalRenewal12 > 0 && totalCurrent12 > 0 && totalRenewal12 !== totalCurrent12
            ? `${formatCurrency(totalCurrent12)} → ${formatCurrency(totalRenewal12)}`
            : formatCurrency(totalRenewal12 || totalCurrent12);
        }
        const t = totalProposed12[i];
        return t > 0 ? formatCurrency(t) : "—";
      }),
    );

    const baselineCurrent = totalRenewal12 > 0 ? totalRenewal12 : totalCurrent12;

    const fmtDiff = (diff: number, base: number, fmt: "pct" | "dollar"): { content: string; styles: object } => {
      if (!diff || !base) return { content: "—", styles: {} };
      const color = diff > 0 ? RED : GREEN;
      const sign = diff > 0 ? "+" : "";
      const text = fmt === "pct"
        ? `${sign}${((diff / base) * 100).toFixed(1)}%`
        : `${sign}${diff >= 0 ? "" : "-"}${formatCurrency(Math.abs(diff))}`;
      return { content: text, styles: { textColor: color, halign: "center" as const } };
    };

    // Current column shows renewal vs current diff; alts show proposed vs current
    addSumRow("% vs Current (In-Force)",
      ...roles.map((_, i) => {
        if (i === currentIdx) return fmtDiff(totalRenewal12 - totalCurrent12, totalCurrent12, "pct");
        return fmtDiff(totalProposed12[i] - totalCurrent12, totalCurrent12, "pct");
      }),
    );
    addSumRow("$ vs Current (In-Force)",
      ...roles.map((_, i) => {
        if (i === currentIdx) return fmtDiff(totalRenewal12 - totalCurrent12, totalCurrent12, "dollar");
        return fmtDiff(totalProposed12[i] - totalCurrent12, totalCurrent12, "dollar");
      }),
    );
    addSumRow("% vs Renewal",
      ...roles.map((_, i) => {
        if (i === currentIdx) return { content: "—", styles: {} };
        if (!baselineCurrent) return { content: "—", styles: {} };
        return fmtDiff(totalProposed12[i] - baselineCurrent, baselineCurrent, "pct");
      }),
    );
    addSumRow("$ vs Renewal",
      ...roles.map((_, i) => {
        if (i === currentIdx) return { content: "—", styles: {} };
        if (!baselineCurrent) return { content: "—", styles: {} };
        return fmtDiff(totalProposed12[i] - baselineCurrent, baselineCurrent, "dollar");
      }),
    );

    const sumColStyles: Record<number, object> = {
      0: { cellWidth: COL_LABEL, fontStyle: "bold", fillColor: LABEL_BG },
    };
    roles.forEach((_, i) => {
      sumColStyles[i + 1] = { cellWidth: i < roles.length - 1 ? dataColW : lastDataColW, halign: "center" };
    });

    autoTable(doc, {
      startY: 51,
      tableWidth: tableW,
      head: [[
        { content: "Coverage Line", styles: { fillColor: [255, 255, 255] as [number, number, number], textColor: [25, 25, 35] as [number, number, number], fontStyle: "bold" as const, cellWidth: COL_LABEL } },
        ...roles.map((r, i) => ({
          content: ROLE_META[r]?.label ?? r,
          styles: {
            halign: "center" as const,
            fillColor: [255, 255, 255] as [number, number, number],
            textColor: [25, 25, 35] as [number, number, number],
            cellWidth: i < roles.length - 1 ? dataColW : lastDataColW,
          },
        })),
      ]],
      body: sumBody,
      theme: "grid",
      styles: {
        fontSize: roles.length > 4 ? 6.6 : 7.4,
        cellPadding: { top: 2.5, bottom: 2.5, left: 5, right: 5 },
        overflow: "linebreak",
        lineColor: [215, 220, 228],
        lineWidth: 0.3,
        textColor: [25, 25, 35],
      },
      headStyles: {
        fontStyle: "bold",
        fontSize: roles.length > 4 ? 7 : 8,
        fillColor: [255, 255, 255] as [number, number, number],
        textColor: [25, 25, 35] as [number, number, number],
        cellPadding: { top: 4, bottom: 4, left: 5, right: 5 },
        minCellHeight: 18,
      },
      columnStyles: sumColStyles,
      willDrawCell: (data) => {
        if (data.section === "body" && sumSectionIndices.has(data.row.index)) {
          doc.setFillColor(...SECT);
          doc.rect(data.cell.x, data.cell.y, data.cell.width, data.cell.height, "F");
          doc.setTextColor(255, 255, 255);
          doc.setFont("helvetica", "bold");
          doc.setFontSize(7);
        }
        if (data.section === "head" && data.column.index > 0) {
          const role = roles[data.column.index - 1];
          const c = ROLE_COLORS[role] ?? ROLE_COLORS.alternative1;
          const { x, y, width: cw, height: ch } = data.cell;
          const stripeH = 10;
          doc.setFillColor(...(c.bg as [number, number, number]));
          doc.rect(x, y + ch - stripeH, cw, stripeH, "F");
          doc.setFontSize(7);
          doc.setFont("helvetica", "bold");
          doc.setTextColor(...(c.text as [number, number, number]));
          doc.text(ROLE_META[role]?.label ?? role, x + cw / 2, y + ch - stripeH / 2, { align: "center", baseline: "middle" });
          (data.cell as any).text = [];
        }
      },
      margin: { left: MARGIN, right: MARGIN, top: 51, bottom: 22 },
      didDrawPage: (data) => {
        if (data.pageNumber > 1) drawHeader(doc, analysis, "Financial Cost Analysis");
        doc.setFontSize(6.5);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(160, 160, 160);
        doc.text(`Page ${data.pageNumber}`, PAGE_W - MARGIN, 607, { align: "right" });
      },
    });
  }

  for (let entryIdx = 0; entryIdx < planEntries.length; entryIdx++) {
    const { ct, planNum, label } = planEntries[entryIdx];
    if (entryIdx > 0) doc.addPage();

    const fields = COVERAGE_PLAN_FIELDS[ct] ?? [];
    const plans = roles.map(r => getPlan(analysis.plans, ct, planNum, r));

    // Load carrier logos for this plan entry (one per role column)
    type LogoData = { dataUrl: string; w: number; h: number };
    const logoMap = new Map<string, LogoData>();
    if (getLogoUrl) {
      await Promise.all(roles.map(async role => {
        const carrier = getPlan(analysis.plans, ct, planNum, role)?.carrier;
        if (!carrier) return;
        const dataUrl = getLogoUrl(carrier);
        if (!dataUrl) return;
        const dims = await loadDataUrlDims(dataUrl);
        if (dims.w > 0 && dims.h > 0) logoMap.set(role, { dataUrl, ...dims });
      }));
    }
    const hasLogos = logoMap.size > 0;

    drawHeader(doc, analysis, label);

    const sectionIndices = new Set<number>();
    const body: any[][] = [];

    // Structured data for rate rows: bodyRowIndex → per-plan cell data (drawn via didDrawCell)
    const rateRowSet = new Set<number>();
    type RateCell = { count: number; curr: string; ren: string; prop: string; hasCurr: boolean; hasRen: boolean; hasProp: boolean };
    const rateDataMap = new Map<number, RateCell[]>();

    const addSection = (title: string) => {
      sectionIndices.add(body.length);
      body.push([title, ...roles.map(() => "")]);
    };
    const addRow = (...cols: any[]) => body.push(cols);

    // Carrier info
    addSection("CARRIER INFO");
    addRow("Carrier",   ...plans.map(p => p?.carrier ?? "—"));
    addRow("Plan Type", ...plans.map(p => normalizePlanType(p?.planType) || "—"));
    const anyPlanNamePdf = plans.some(p => p && fieldVal(p, "planName") !== "—");
    if (anyPlanNamePdf) addRow("Plan Name", ...plans.map(p => p ? fieldVal(p, "planName") : "—"));
    addRow("Network",   ...plans.map(p => normalizeNetwork(fieldVal(p, "network"))));
    const providerSearchRowIdx = body.length;
    addRow("Provider Search", ...plans.map(p => getProviderSearchUrl(p?.carrier) ? "Click Here" : "—"));
    if (ct !== "medical") addRow("Rate Guarantee", ...plans.map(p => p?.rateGuarantee ?? "—"));

    // Plan design
    const classKeys = new Set(["class1Label","class1Benefit","class1Maximum","class1GI","class2Label","class2Benefit","class2Maximum","class2GI"]);
    const designFields = fields.filter(f => f.key !== "rateGuarantee" && !classKeys.has(f.key));
    const ORTHO_KEYS_PDF = new Set(["orthodontiaCoinsurance", "orthodontiaMaximum"]);
    if (designFields.length > 0) {
      addSection("PLAN DESIGN");
      for (const f of designFields) {
        if (ct === "life" && f.key === "benefit") {
          addRow("Benefit Structure", ...plans.map(p => lifeBenefitVal(p)));
        } else {
          addRow(f.label, ...plans.map(p => {
            const v = fieldVal(p, f.key, f.type);
            return ORTHO_KEYS_PDF.has(f.key) && v === "—" ? "n/a" : v;
          }));
        }
      }
    }

    // Enrollment & rates — structured data stored separately, rendered via didDrawCell
    addSection("ENROLLMENT & RATES");
    const currentPlanIdx = roles.indexOf("current");
    const currentPlanForCount = currentPlanIdx >= 0 ? plans[currentPlanIdx] : plans[0];
    const isComposite = COMPOSITE_COVERAGE_TYPES.has(ct);
    const isStdPlan = ct === "std";
    const tierEntries = isComposite
      ? [["single", isStdPlan ? "Wkly Benefit Vol." : "Enrolled Lives"] as [string, string]]
      : Object.entries(TIER_LABELS_PDF);
    for (const [key, tierLabel] of tierEntries) {
      const rowIdx = body.length;
      rateRowSet.add(rowIdx);
      const cellData: RateCell[] = plans.map(p => {
        const count = parseInt(countVal(p, key)) || 0;
        const curr  = rateVal(p, key, "currentRate");
        const ren   = rateVal(p, key, "renewalRate");
        const prop  = rateVal(p, key, "proposedRate");
        return { count, curr, ren, prop,
          hasCurr: curr !== "\u2014",
          hasRen:  ren  !== "\u2014",
          hasProp: prop !== "\u2014" };
      });
      rateDataMap.set(rowIdx, cellData);
      // For composite coverage types: show volume/payroll amount; for others: show enrollment count
      let labelWithCount: string;
      const ct = (plans[0] as any)?.coverageType ?? "";
      if (ct === "std") {
        const wbv = parseFloat(String((currentPlanForCount?.tiers as any)?.[key]?.weeklyBenefitVolume ?? "")) || 0;
        labelWithCount = wbv > 0 ? `${tierLabel} ($${wbv.toLocaleString()})` : tierLabel;
      } else if (ct === "life") {
        const lifeVol = parseFloat(String((currentPlanForCount?.tiers as any)?.[key]?.lifeVolume ?? "")) || 0;
        labelWithCount = lifeVol > 0 ? `${tierLabel} ($${lifeVol.toLocaleString()})` : tierLabel;
      } else if (ct === "ltd") {
        const ltdPay = parseFloat(String((currentPlanForCount?.tiers as any)?.[key]?.monthlyPayroll ?? "")) || 0;
        labelWithCount = ltdPay > 0 ? `${tierLabel} ($${ltdPay.toLocaleString()}/mo)` : tierLabel;
      } else {
        const enrollCount = parseInt(countVal(currentPlanForCount, key)) || 0;
        labelWithCount = enrollCount > 0 ? `${tierLabel} (${enrollCount})` : tierLabel;
      }
      body.push([
        { content: labelWithCount, styles: { minCellHeight: 14, valign: "middle" } },
        ...plans.map(() => ({ content: " ", styles: { minCellHeight: 14 } })),
      ]);
    }

    // Premium summary
    const currentPlan = plans.find((_, i) => roles[i] === "current") ?? plans[0];
    const currMc  = calcMonthly(currentPlan, "currentRate");
    const currMr  = calcMonthly(currentPlan, "renewalRate");
    const current12 = currMc * 12;
    const renewal12 = currMr > 0 ? currMr * 12 : 0;

    const GREEN: [number, number, number] = [1, 107, 255];
    const RED:   [number, number, number] = [220, 38, 38];

    const centerCell = (v: string, textColor?: [number, number, number]) => ({
      content: v,
      styles: {
        halign: "center" as const,
        ...(textColor ? { textColor } : {}),
      },
    });

    // Build one centerCell per plan column (current + alts), in roles order
    const cellsFor = (fn: (p: typeof plans[0], isCurrentRole: boolean) => string) =>
      plans.map((p, i) => centerCell(fn(p, roles[i] === "current")));

    // Unified "% change" format: "+5.2%" or "-3.1%"
    const fmtPctChange = (diff: number, base: number): string => {
      if (!base) return "\u2014";
      const pct  = (diff / base) * 100;
      const sign = diff >= 0 ? "+" : "-";
      return `${sign}${Math.abs(pct).toFixed(1)}%`;
    };

    addSection("PREMIUM SUMMARY");

    // Row 1 — Current Annual Cost (current plan only)
    addRow(
      "Current Annual Cost",
      ...cellsFor((_, isCurrent) =>
        isCurrent && current12 > 0 ? formatCurrency(current12) : "\u2014"
      ),
    );

    // Row 2 — Renewal Annual Cost (current plan only)
    addRow(
      "Renewal Annual Cost",
      ...cellsFor((_, isCurrent) =>
        isCurrent && renewal12 > 0 ? formatCurrency(renewal12) : "\u2014"
      ),
    );

    // Row 3 — Proposed Annual Cost (alternatives only)
    addRow(
      "Proposed Annual Cost",
      ...cellsFor((p, isCurrent) => {
        if (isCurrent) return "\u2014";
        const m = calcMonthlyAlt(p, currentPlan) * 12;
        return m > 0 ? formatCurrency(m) : "\u2014";
      }),
    );

    // Shared helper for both change rows
    const baseline12 = renewal12 > 0 ? renewal12 : current12; // compare alts against renewal (or current if no renewal)
    const buildChangeCell = (diff: number, proposed12: number, isCurrent: boolean, format: "dollar" | "pct") => {
      const color = isCurrent
        ? (diff > 0 ? RED : diff < 0 ? GREEN : undefined)
        : (proposed12 > baseline12 ? RED : proposed12 < baseline12 ? GREEN : undefined);
      const sign = diff >= 0 ? "+" : "-";
      const text = format === "dollar"
        ? `${sign}${formatCurrency(Math.abs(diff))}`
        : fmtPctChange(diff, current12);
      return centerCell(text, color);
    };

    const buildChangeCells = (format: "dollar" | "pct") =>
      plans.map((p, i) => {
        const isCurrent = roles[i] === "current";
        if (isCurrent) {
          if (!renewal12 || !current12) return centerCell("\u2014");
          return buildChangeCell(renewal12 - current12, renewal12, true, format);
        }
        const proposed12 = calcMonthlyAlt(p, currentPlan) * 12;
        if (!proposed12 || !current12) return centerCell("\u2014");
        return buildChangeCell(proposed12 - current12, proposed12, false, format);
      });

    // Row 4a — $ Change from Current
    addRow("$ Change from Current", ...buildChangeCells("dollar"));

    // Row 4b — % Change from Current
    addRow("% Change from Current", ...buildChangeCells("pct"));

    // Rows 5a/5b — vs Renewal (only shown when renewal data exists)
    if (renewal12 > 0) {
      const buildRenewalChangeCells = (format: "dollar" | "pct") =>
        plans.map((p, i) => {
          const isCurrent = roles[i] === "current";
          if (isCurrent) return centerCell("\u2014");
          const proposed12 = calcMonthlyAlt(p, currentPlan) * 12;
          if (!proposed12) return centerCell("\u2014");
          const diff = proposed12 - renewal12;
          const color = diff > 0 ? RED : diff < 0 ? GREEN : undefined;
          const sign = diff >= 0 ? "+" : "-";
          const text = format === "dollar"
            ? `${sign}${formatCurrency(Math.abs(diff))}`
            : fmtPctChange(diff, renewal12);
          return centerCell(text, color);
        });
      addRow("$ Change from Renewal", ...buildRenewalChangeCells("dollar"));
      addRow("% Change from Renewal", ...buildRenewalChangeCells("pct"));
    }

    const columnStyles: Record<number, object> = {
      0: { cellWidth: COL_LABEL, fontStyle: "bold", fillColor: LABEL_BG },
    };
    roles.forEach((_, i) => {
      columnStyles[i + 1] = { cellWidth: i < roles.length - 1 ? dataColW : lastDataColW };
    });

    autoTable(doc, {
      startY: 51,
      tableWidth: tableW,
      head: [[
        { content: "", styles: { fillColor: [255, 255, 255] as [number, number, number], cellWidth: COL_LABEL } },
        ...roles.map((r, i) => ({
          content: ROLE_META[r]?.label ?? r,
          styles: {
            halign: "center" as const,
            fillColor: [255, 255, 255] as [number, number, number],
            textColor: [25, 25, 35] as [number, number, number],
            cellWidth: i < roles.length - 1 ? dataColW : lastDataColW,
          },
        })),
      ]],
      body,
      theme: "grid",
      styles: {
        fontSize: roles.length > 4 ? 6.4 : 7.2,
        cellPadding: { top: 2, bottom: 2, left: 4, right: 4 },
        overflow: "linebreak",
        lineColor: [215, 220, 228],
        lineWidth: 0.3,
        textColor: [25, 25, 35],
        minCellHeight: 0,
      },
      headStyles: {
        fontStyle: "bold",
        fontSize: roles.length > 4 ? 6.8 : 7.8,
        fillColor: [255, 255, 255] as [number, number, number],
        textColor: [25, 25, 35] as [number, number, number],
        cellPadding: { top: 4, bottom: 4, left: 4, right: 4 },
        minCellHeight: hasLogos ? 42 : 20,
      },
      columnStyles,
      willDrawCell: (data) => {
        // Section header rows — dark blue background, white bold text
        if (data.section === "body" && sectionIndices.has(data.row.index)) {
          doc.setFillColor(...SECT);
          doc.rect(data.cell.x, data.cell.y, data.cell.width, data.cell.height, "F");
          doc.setTextColor(255, 255, 255);
          doc.setFont("helvetica", "bold");
          doc.setFontSize(6.8);
        }
        // Provider Search row — blue "Click Here" text
        if (data.section === "body" && data.row.index === providerSearchRowIdx && data.column.index > 0) {
          const url = getProviderSearchUrl(plans[data.column.index - 1]?.carrier);
          if (url) doc.setTextColor(30, 86, 200);
        }
        // Rate data columns — suppress auto-text; custom two-line drawing happens in didDrawCell
        if (data.section === "body" && rateRowSet.has(data.row.index) && data.column.index > 0) {
          (data.cell as any).text = [];
        }
        // Header plan columns — always suppress text (we draw logo + stripe manually)
        if (data.section === "head" && data.column.index > 0) {
          (data.cell as any).text = [];
        }
      },
      didDrawCell: (data) => {
        // Provider Search row — underline + clickable link annotation on "Click Here" cells
        if (data.section === "body" && data.row.index === providerSearchRowIdx && data.column.index > 0) {
          const url = getProviderSearchUrl(plans[data.column.index - 1]?.carrier);
          if (url) {
            const { x, y, width: cw, height: ch } = data.cell;
            // Thin underline beneath the "Click Here" text
            doc.setDrawColor(30, 86, 200);
            doc.setLineWidth(0.4);
            doc.line(x + 4, y + ch - 2.5, x + cw - 4, y + ch - 2.5);
            // Clickable link area over the whole cell
            doc.link(x, y, cw, ch, { url });
          }
        }
        // Erase the border around the white top-left header corner cell
        if (data.section === "head" && data.column.index === 0) {
          const { x, y, width: cw, height: ch } = data.cell;
          doc.setDrawColor(255, 255, 255);
          doc.setLineWidth(0.6);
          doc.rect(x, y, cw, ch, "S");
        }
        // Header plan columns — white logo area + colored role stripe at bottom
        if (data.section === "head" && data.column.index > 0) {
          const role = roles[data.column.index - 1];
          const logo = logoMap.get(role);
          const c = ROLE_COLORS[role] ?? ROLE_COLORS.alternative1;
          const { x, y, width: cw, height: ch } = data.cell;
          const roleLabel = ROLE_META[role]?.label ?? role;
          const headFs = roles.length > 4 ? 6.8 : 7.8;
          const stripeH = 13; // colored band at the bottom

          // Draw colored role stripe at bottom
          doc.setFillColor(...(c.bg as [number, number, number]));
          doc.rect(x, y + ch - stripeH, cw, stripeH, "F");

          // Role label centered inside the stripe
          doc.setFontSize(headFs);
          doc.setFont("helvetica", "bold");
          doc.setTextColor(...(c.text as [number, number, number]));
          doc.text(roleLabel, x + cw / 2, y + ch - stripeH / 2, { align: "center", baseline: "middle" });

          // Draw carrier logo in the white area above the stripe
          if (logo) {
            const logoAreaH = ch - stripeH - 6;
            const maxW = cw - 12;
            const scale = Math.min(logoAreaH / logo.h, maxW / logo.w) * 0.80;
            const lw = logo.w * scale;
            const lh = logo.h * scale;
            const lx = x + (cw - lw) / 2;
            const ly = y + (logoAreaH - lh) / 2 + 3;
            doc.addImage(logo.dataUrl, "PNG", lx, ly, lw, lh);
          }
        }
        if (data.section === "body" && rateRowSet.has(data.row.index) && data.column.index > 0) {
          const cellData = rateDataMap.get(data.row.index);
          if (!cellData) return;
          const cd = cellData[data.column.index - 1];
          const { x, y, width: cw, height: ch } = data.cell;
          const fs = roles.length > 4 ? 6.4 : 7.2;
          const isCurrentCol = roles[data.column.index - 1] === "current";
          const showSplit = isCurrentCol && cd.hasCurr && cd.hasRen;

          // ── Rates: vertically centered in full cell ───────────────────────
          const midCellY = y + ch / 2;

          if (showSplit) {
            // Split layout: Current (left half) | Renewal (right half)
            const midX = x + cw / 2;
            doc.setDrawColor(215, 220, 228);
            doc.setLineWidth(0.4);
            doc.line(midX, y + 3, midX, y + ch - 3);

            // Rate values centered in each half — no sub-labels
            doc.setFontSize(fs);
            doc.setFont("helvetica", "normal");
            doc.setTextColor(25, 25, 35);
            doc.text(cd.curr, x + cw * 0.25, midCellY, { align: "center", baseline: "middle" });
            doc.text(cd.ren,  x + cw * 0.75, midCellY, { align: "center", baseline: "middle" });
          } else {
            // Single rate centered
            const rate = isCurrentCol
              ? (cd.hasCurr ? cd.curr : "\u2014")
              : (cd.hasProp ? cd.prop : "\u2014");
            const isEmpty = !cd.hasCurr && !cd.hasProp && cd.count === 0;
            doc.setFontSize(fs);
            doc.setFont("helvetica", "normal");
            doc.setTextColor(...(isEmpty ? [165, 168, 178] : [25, 25, 35]) as [number, number, number]);
            doc.text(rate, x + cw / 2, midCellY, { align: "center", baseline: "middle" });
          }
        }
      },
      margin: { left: MARGIN, right: MARGIN, top: 51, bottom: 22 },
      didDrawPage: (data) => {
        if (data.pageNumber > 1) drawHeader(doc, analysis, label);
        doc.setFontSize(6.5);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(160, 160, 160);
        doc.text(`Page ${data.pageNumber}`, PAGE_W - MARGIN, 607, { align: "right" });
      },
    });
  }

  const fileName = `${analysis.title.replace(/[^a-z0-9]/gi, "_")}_${analysis.groupName.replace(/[^a-z0-9]/gi, "_")}.pdf`;
  doc.save(fileName);
}
