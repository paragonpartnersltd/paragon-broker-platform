import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { BenefitGuide, SelectedPlanRef } from "./benefitGuidesApi";
import type { QuotePlan } from "./quotesApi";

// ── Design tokens (matches reference PDF) ─────────────────────────────────────
const NAVY_DEFAULT: [number, number, number] = [17, 24, 78];
let _navyOverride: [number, number, number] | null = null;
let _agencyLogoOverride: string | null = null;
function NAVY(): [number, number, number] { return _navyOverride ?? NAVY_DEFAULT; }
const NAVY_SUB:   [number, number, number] = [155, 170, 210];
const COL_HDR:    [number, number, number] = [229, 236, 252];
const SECT_ROW:   [number, number, number] = [241, 244, 252];
const ROW_ALT:    [number, number, number] = [248, 250, 252];
const BORDER:     [number, number, number] = [210, 216, 228];
const TEXT_DARK:  [number, number, number] = [20, 28, 55];
const TEXT_MID:   [number, number, number] = [95, 105, 125];
const WHITE:      [number, number, number] = [255, 255, 255];

const PW = 612;
const PH = 792;
const ML = 44;
const MR = 44;
const CW = PW - ML - MR;  // 524pt usable width
const HDR_H = 40;
const CT = HDR_H + 12;    // content top Y
const FOOT_Y = PH - 24;

// ── Utilities ─────────────────────────────────────────────────────────────────
function v(val: unknown): string {
  if (val == null || val === "") return "—";
  return String(val);
}

function planShortName(ref: SelectedPlanRef, idx: number, plan?: QuotePlan): string {
  let name = ref.planLabel || "";
  name = name.replace(/^(Medical|Dental|Vision|Health|Life|STD|LTD|Short Term Disability|Long Term Disability|Accident|Critical Illness|Hospital)\s+(Insurance\s*)?[–\-—]\s*/i, "").trim();
  if (!name && plan?.carrier) name = plan.carrier;
  if (!name) name = `Plan ${String.fromCharCode(65 + idx)}`;
  return name.length > 18 ? name.slice(0, 16) + "…" : name;
}

// ── Page elements ─────────────────────────────────────────────────────────────
function pageHeader(doc: jsPDF, title: string, subtitle: string): void {
  doc.setFillColor(...NAVY());
  doc.rect(0, 0, PW, HDR_H, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(...WHITE);
  doc.text(title, ML, 17);
  if (subtitle) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...NAVY_SUB);
    doc.text(subtitle, ML, 32);
  }
  // Agency logo in top-right of header
  if (_agencyLogoOverride) {
    try {
      const logoH = 22, logoW = 90;
      const fmt = _agencyLogoOverride.startsWith("data:image/png") ? "PNG" : "JPEG";
      doc.addImage(_agencyLogoOverride, fmt, PW - MR - logoW, (HDR_H - logoH) / 2, logoW, logoH, undefined, "FAST");
    } catch { /* skip if image fails */ }
  }
}

function pageFooter(doc: jsPDF, pageNum: number, guide: BenefitGuide): void {
  const left = `Employee Benefits Guide${guide.planYear ? ` | Plan Year ${guide.planYear}` : ""}`;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...TEXT_MID);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.4);
  doc.line(ML, FOOT_Y - 8, PW - MR, FOOT_Y - 8);
  doc.text(left, ML, FOOT_Y);
  doc.text(`Page ${pageNum}`, PW - MR, FOOT_Y, { align: "right" });
}

// ── Cover page ────────────────────────────────────────────────────────────────
function coverPage(doc: jsPDF, guide: BenefitGuide): void {
  doc.setFillColor(...NAVY());
  doc.rect(0, 0, PW, PH, "F");

  doc.setFillColor(27, 38, 100);
  doc.rect(0, PH * 0.36, PW, PH * 0.34, "F");

  let logoBottomY = 120;
  if (guide.companyLogoDataUrl) {
    try {
      const mW = 160, mH = 64;
      const img = new Image();
      img.src = guide.companyLogoDataUrl;
      const aw = img.naturalWidth || mW, ah = img.naturalHeight || mH;
      const ratio = Math.min(mW / aw, mH / ah);
      const w = aw * ratio, h = ah * ratio;
      const lx = PW / 2 - w / 2, ly = 58;
      doc.setFillColor(255, 255, 255, 0.9);
      doc.roundedRect(lx - 12, ly - 8, w + 24, h + 16, 4, 4, "F");
      doc.addImage(guide.companyLogoDataUrl, "PNG", lx, ly, w, h);
      logoBottomY = ly + h + 22;
    } catch { logoBottomY = 120; }
  }

  const titleY = Math.max(logoBottomY + 14, 160);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(140, 165, 220);
  const openLine = guide.effectiveDate
    ? `Open Enrollment  |  Plan Year ${guide.planYear || ""}`
    : `Employee Benefits Guide`;
  doc.text(openLine, PW / 2, titleY, { align: "center" });

  if (guide.planYear) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(68);
    doc.setTextColor(255, 255, 255);
    doc.text(guide.planYear, PW / 2, titleY + 72, { align: "center" });
  }

  const empY = titleY + (guide.planYear ? 100 : 20);
  if (guide.employerName) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.setTextColor(255, 255, 255);
    doc.text(guide.employerName, PW / 2, empY, { align: "center" });
  }

  if (guide.effectiveDate) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(160, 185, 235);
    doc.text(`Effective: ${guide.effectiveDate}`, PW / 2, empY + 16, { align: "center" });
  }

  const brokerParts = [guide.brokerName, guide.brokerageName].filter(Boolean);
  const presY = empY + 50;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(140, 165, 220);
  doc.text(
    `Presented by ${brokerParts.join(" — ") || "Your Benefits Administrator"}`,
    PW / 2, presY, { align: "center" }
  );

  if (guide.brokerEmail || guide.brokerPhone) {
    doc.setFontSize(8);
    doc.setTextColor(110, 140, 200);
    doc.text([guide.brokerEmail, guide.brokerPhone].filter(Boolean).join("   •   "), PW / 2, presY + 14, { align: "center" });
  }

  doc.setFontSize(8);
  doc.setTextColor(100, 130, 190);
  doc.text("Questions? Contact your HR department or benefits administrator.", PW / 2, PH - 54, { align: "center" });

  doc.setFontSize(7.5);
  doc.setTextColor(80, 110, 175);
  doc.text("This document is a summary only. Refer to your certificate of coverage for complete plan details.", PW / 2, PH - 38, { align: "center" });
}

// ── Coverage ordering, labels, and descriptions ───────────────────────────────
const CT_ORDER = ["medical","dental","vision","life","std","ltd","vol_life","vol_ci","vol_accident","vol_hospital","other"];

const CT_LABELS: Record<string, string> = {
  medical: "Medical Insurance", dental: "Dental Insurance", vision: "Vision Insurance",
  life: "Basic Life & AD&D", std: "Short Term Disability", ltd: "Long Term Disability",
  vol_life: "Supplemental Life Insurance", vol_ci: "Critical Illness Insurance",
  vol_accident: "Accident Insurance", vol_hospital: "Hospital Indemnity Insurance",
  other: "Other Benefits",
};

function coverageDescription(ct: string, plans: QuotePlan[]): string {
  const carrier = plans[0]?.carrier || "";
  const planType = plans[0]?.planType || "";
  const n = plans.length;
  const descs: Record<string, string> = {
    medical: `${n > 1 ? `${n} plan options` : planType ? `${planType} coverage` : "Coverage"} for physician visits, hospital stays, surgeries, preventive care, and prescription drugs. Employee contributions vary by plan tier and coverage level.`,
    dental: "PPO dental coverage with in- and out-of-network benefits. Preventive services are covered at no cost in-network. Basic and major services subject to deductible and annual maximum benefit.",
    vision: "Annual eye exam, lens, and frame benefits with in-network copays and out-of-network reimbursement allowances. Contact lens allowance available in lieu of glasses.",
    life: "Employer-provided life insurance and accidental death & dismemberment (AD&D) coverage. Benefits are paid to your named beneficiary in the event of death or qualifying accidental loss.",
    std: "Replaces a percentage of your weekly earnings if you are unable to work due to a covered illness or injury. Benefits begin after a short elimination period and continue for the maximum benefit duration.",
    ltd: "Replaces a percentage of your monthly earnings after an elimination period if you are disabled due to a covered illness or injury. Benefits continue to Social Security Normal Retirement Age.",
    vol_life: "Voluntary term life coverage in increments for employees, spouse, and children. Includes matching Accidental Death & Dismemberment. Guaranteed issue available without medical underwriting.",
    vol_ci: "Lump-sum cash benefit paid directly to you upon first diagnosis of a covered critical illness, including cancer, heart attack, stroke, and major organ failure. No pre-existing condition exclusion.",
    vol_accident: "Pays scheduled cash benefits directly to you for covered accidental injuries including fractures, dislocations, burns, and emergency treatment. Includes an annual wellness benefit.",
    vol_hospital: "Cash benefits paid directly to you for hospital admissions, daily confinement, ICU stays, and qualifying outpatient services. Coverage supplements your medical plan.",
    other: "Additional employer-sponsored benefit coverage. Review the plan details section for a full summary of covered services, limitations, and exclusions.",
  };
  return (descs[ct] || "Refer to the plan details section for a full summary of benefits.").replace("{carrier}", carrier).replace("{planType}", planType);
}

// ── PlanGroup ─────────────────────────────────────────────────────────────────
interface PlanGroup { ct: string; refs: SelectedPlanRef[]; plans: QuotePlan[]; }

function buildGroups(guide: BenefitGuide, planDataMap: Map<string, QuotePlan>): PlanGroup[] {
  const map = new Map<string, PlanGroup>();
  for (const ref of guide.selectedPlans || []) {
    const key = `${ref.quoteAnalysisId}-${ref.coverageType}-${ref.planNumber}`;
    const plan = planDataMap.get(key);
    if (!plan) continue;
    if (!map.has(ref.coverageType)) map.set(ref.coverageType, { ct: ref.coverageType, refs: [], plans: [] });
    const g = map.get(ref.coverageType)!;
    g.refs.push(ref);
    g.plans.push(plan);
  }
  return Array.from(map.values()).sort((a, b) => {
    const ai = CT_ORDER.indexOf(a.ct), bi = CT_ORDER.indexOf(b.ct);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
  });
}

// ── Benefits at a Glance ──────────────────────────────────────────────────────
function glancePage(doc: jsPDF, guide: BenefitGuide, groups: PlanGroup[], pn: number): number {
  pageHeader(doc, "Your Benefits at a Glance", "A summary of the coverage available to you this plan year");
  let y = CT + 8;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...TEXT_DARK);
  const intro = "During open enrollment you may elect, change, or waive coverage for any of the plans listed below. Review each section of this guide for full plan details, carrier contacts, and your paycheck deduction amounts.";
  const introLines = doc.splitTextToSize(intro, CW) as string[];
  doc.text(introLines, ML, y);
  y += introLines.length * 11 + 10;

  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.4);
  doc.line(ML, y, PW - MR, y);
  y += 12;

  const colW = (CW - 14) / 2;

  for (let i = 0; i < groups.length; i += 2) {
    const left = groups[i];
    const right = groups[i + 1] || null;
    const ldesc = doc.splitTextToSize(coverageDescription(left.ct, left.plans), colW - 14) as string[];
    const rdesc = right ? doc.splitTextToSize(coverageDescription(right.ct, right.plans), colW - 14) as string[] : [];
    const cellH = Math.max(54 + ldesc.length * 10, right ? 54 + rdesc.length * 10 : 0);

    if (y + cellH > FOOT_Y - 30) {
      pageFooter(doc, pn, guide);
      doc.addPage();
      pn++;
      pageHeader(doc, "Your Benefits at a Glance", "A summary of the coverage available to you this plan year");
      y = CT + 14;
    }

    renderGlanceCell(doc, ML, y, colW, cellH, left, ldesc);
    if (right) renderGlanceCell(doc, ML + colW + 14, y, colW, cellH, right, rdesc);
    y += cellH + 10;
  }

  if (y < FOOT_Y - 36) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(7.5);
    doc.setTextColor(...TEXT_MID);
    const disc = "Enrollment elections made during open enrollment are effective on the plan renewal date and remain in force for the full plan year unless a qualifying life event occurs. See the \"Important Items to Remember\" section for eligibility rules and mid-year change guidelines.";
    const discLines = doc.splitTextToSize(disc, CW) as string[];
    doc.text(discLines, ML, y + 8);
  }

  pageFooter(doc, pn, guide);
  return pn;
}

function renderGlanceCell(doc: jsPDF, x: number, y: number, w: number, h: number, g: PlanGroup, descLines: string[]): void {
  const carrier = g.plans[0]?.carrier || "";
  const planType = g.plans[0]?.planType || "";
  const carrierDisplay = carrier + (planType ? ` — ${planType}` : "");

  doc.setFillColor(...WHITE);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.4);
  doc.rect(x, y, w, h, "FD");

  doc.setFillColor(...NAVY());
  doc.rect(x, y, w, 18, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...WHITE);
  doc.text(CT_LABELS[g.ct] || g.ct, x + 8, y + 12);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...TEXT_DARK);
  doc.text(carrierDisplay, x + 8, y + 28);

  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.line(x + 8, y + 32, x + w - 8, y + 32);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...TEXT_MID);
  doc.text(descLines, x + 8, y + 42);
}

// ── Terms & Definitions ───────────────────────────────────────────────────────
const TERMS = [
  { term: "HMO — Health Maintenance Organization", def: "A network type requiring you to stay in-network for covered benefits. Out-of-network services are generally not covered. Referrals may be required for specialists." },
  { term: "PPO — Preferred Provider Organization", def: "A plan type that gives you access to both in-network and out-of-network providers. Out-of-network care is covered at a higher cost. No referrals are required to see specialists." },
  { term: "Deductible", def: "The amount you pay before the carrier shares costs. Applies to major services like surgery, MRI, and CT scans. Copay-based services (like PCP visits) typically do not apply toward the deductible." },
  { term: "Embedded Deductible", def: "With dependents enrolled, no single member can be required to meet more than the individual deductible, even though a family deductible applies collectively." },
  { term: "Deductible Period", def: "The 12-month window in which expenses accumulate toward your deductible. Resets each cycle — which may not match the calendar year or your plan year." },
  { term: "Coinsurance", def: "After meeting your deductible, you and the carrier share costs at a set percentage until you reach your out-of-pocket maximum. For example, 20% coinsurance means you pay 20% and the carrier pays 80%." },
  { term: "Out-of-Pocket Maximum", def: "The most you will pay for covered services in a deductible period. Once reached, the carrier covers 100% of covered in-network expenses for the remainder of the period." },
  { term: "Copay", def: "A fixed dollar amount paid at the time of service — for PCP visits, specialists, urgent care, ER, or pharmacy. Copays do not typically apply toward the deductible." },
  { term: "Negotiated Rate", def: "The discounted rate an in-network provider accepts as full payment from the carrier. You cannot be billed for amounts above this rate when using in-network providers." },
  { term: "Explanation of Benefits (EOB)", def: "A statement from your carrier showing how a claim was processed. Shows the billed charge, network discount, negotiated rate, and your responsibility. An EOB is not a bill." },
  { term: "Premium", def: "The amount deducted from each paycheck for your insurance coverage. Paid regardless of whether you use medical services. Separate from deductibles, copays, and coinsurance." },
  { term: "HSA — Health Savings Account", def: "A tax-advantaged savings account available to members enrolled in a qualifying High Deductible Health Plan (HDHP). Funds roll over year to year and are yours to keep." },
  { term: "Creditable Coverage", def: "Coverage considered at least as good as Medicare's standard benefit. If your employer's coverage is creditable, you may delay Medicare Part D enrollment without a late-enrollment penalty." },
];

function termsPage(doc: jsPDF, guide: BenefitGuide, pn: number): number {
  pageHeader(doc, "Insurance Terms & Definitions", "Key concepts to help you understand your coverage");
  let y = CT + 12;

  for (const { term, def } of TERMS) {
    const defLines = doc.splitTextToSize(def, CW) as string[];
    const blockH = 13 + defLines.length * 10 + 12;
    if (y + blockH > FOOT_Y - 20) {
      pageFooter(doc, pn++, guide);
      doc.addPage();
      pageHeader(doc, "Insurance Terms & Definitions", "Key concepts to help you understand your coverage");
      y = CT + 12;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...TEXT_DARK);
    doc.text(term, ML, y);
    y += 13;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...TEXT_MID);
    doc.text(defLines, ML, y);
    y += defLines.length * 10 + 6;
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.3);
    doc.line(ML, y, PW - MR, y);
    y += 10;
  }
  pageFooter(doc, pn, guide);
  return pn;
}

// ── Important Items ───────────────────────────────────────────────────────────
function importantItemsPage(doc: jsPDF, guide: BenefitGuide, pn: number): number {
  pageHeader(doc, "Important Items to Remember", "Eligibility, enrollment windows, and key rules");
  let y = CT + 12;

  const items = [
    { title: "New Hire Waiting Period", body: guide.waitingPeriod || "Coverage begins the day after 30 days of continuous full-time employment." },
    { title: "Termination of Benefits", body: guide.terminationRule || "Benefits end at the end of the month in which employment terminates." },
    { title: "Eligible Employees", body: guide.eligibleHours || "Full-time employees averaging 30+ hours per week are eligible for company-sponsored benefits." },
    { title: "Dependent Children", body: "Children under age 26 may be enrolled. Coverage ends at the end of the month in which they turn 26." },
    { title: "Open Enrollment", body: guide.openEnrollmentInfo || "Coverage changes may be made during the annual open enrollment window, which opens 30 days before your plan renewal date. All changes are effective on the renewal date." },
    { title: "Qualifying Life Events", body: "Marriage, birth, adoption, divorce, loss of coverage, or Medicare eligibility allow mid-year changes. Submit paperwork within 30 days of the event. For newborns, submit without SSN and provide once available." },
    { title: "COBRA", body: "Upon termination, you may continue Medical, Dental, and Vision coverage for up to 18 months. You are responsible for 102% of the full premium — your employer does not contribute." },
    { title: "Stay In-Network", body: "Always verify provider network status before service. For hospital procedures, confirm that all treating providers — anesthesiologists, radiologists, assistants — are also in-network." },
  ];

  for (const item of items) {
    const bodyLines = doc.splitTextToSize(item.body, CW) as string[];
    const blockH = 14 + bodyLines.length * 10 + 10;
    if (y + blockH > FOOT_Y - 20) {
      pageFooter(doc, pn++, guide);
      doc.addPage();
      pageHeader(doc, "Important Items to Remember", "Eligibility, enrollment windows, and key rules");
      y = CT + 12;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...TEXT_DARK);
    doc.text(item.title, ML, y);
    y += 14;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...TEXT_MID);
    doc.text(bodyLines, ML, y);
    y += bodyLines.length * 10 + 6;
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.3);
    doc.line(ML, y, PW - MR, y);
    y += 10;
  }
  pageFooter(doc, pn, guide);
  return pn;
}

// ── Contribution table helper ─────────────────────────────────────────────────
function contributionTable(doc: jsPDF, plans: QuotePlan[], refs: SelectedPlanRef[], guide: BenefitGuide, startY: number): void {
  const TIER_LABELS: Record<string, string> = { single: "Employee Only", eeSpouse: "Employee + Spouse", eeChild: "Employee + Child(ren)", family: "Employee + Family" };
  const TIER_ORDER = ["single", "eeSpouse", "eeChild", "family"];
  const usedTiers = TIER_ORDER.filter(tk => plans.some(p => (p.tiers as any)?.[tk]));
  if (usedTiers.length === 0) return;

  const N = plans.length;
  const labelW = N === 1 ? CW * 0.6 : CW * 0.36;
  const planColW = (CW - labelW) / N;

  const head = [
    [
      { content: "Coverage Tier", styles: { fillColor: COL_HDR, fontStyle: "bold" as const, fontSize: 7.5, textColor: TEXT_DARK } },
      ...plans.map((p, i) => ({
        content: N === 1 ? "Monthly Contribution" : planShortName(refs[i], i, p),
        styles: { fillColor: COL_HDR, fontStyle: "bold" as const, fontSize: 7.5, textColor: TEXT_DARK, halign: "center" as const },
      })),
    ],
  ];

  const body = usedTiers.map(tk => {
    const label = TIER_LABELS[tk] || tk;
    return [
      label,
      ...plans.map(p => {
        const tier = (p.tiers as any)?.[tk];
        const rate = tier?.proposedRate ?? tier?.renewalRate ?? tier?.currentRate;
        return { content: rate != null ? `$${Number(rate).toFixed(2)}` : "—", styles: { halign: "center" as const } };
      }),
    ];
  });

  const colStyles: Record<number, object> = { 0: { cellWidth: labelW, textColor: TEXT_DARK } };
  for (let i = 1; i <= N; i++) colStyles[i] = { cellWidth: planColW, halign: "center", textColor: TEXT_DARK };

  autoTable(doc, {
    startY,
    margin: { left: ML, right: MR },
    head,
    body,
    columnStyles: colStyles,
    styles: { fontSize: 8.5, cellPadding: { top: 3.5, bottom: 3.5, left: 6, right: 6 }, lineColor: BORDER, lineWidth: 0.3 },
    alternateRowStyles: { fillColor: ROW_ALT },
    theme: "plain",
  });
}

function disclaimer(doc: jsPDF, y: number): void {
  doc.setFont("helvetica", "italic");
  doc.setFontSize(7.5);
  doc.setTextColor(...TEXT_MID);
  doc.text("Disclaimer: Summary only. Refer to your certificate of coverage for complete plan details.", ML, y);
}

// ── Resolve carrier contact ───────────────────────────────────────────────────
function resolveContact(ct: string, contacts: Record<string, any>, sortedCts: string[]): Record<string, any> {
  const c = contacts[ct] || {};
  if (!c.sameAsPrevious) return c;
  const idx = sortedCts.indexOf(ct);
  if (idx <= 0) return c;
  return resolveContact(sortedCts[idx - 1], contacts, sortedCts);
}

function runTable(
  doc: jsPDF,
  title: string,
  subtitle: string,
  pnStart: number,
  guide: BenefitGuide,
  opts: Record<string, unknown>,
): number {
  let cur = pnStart;
  let first = true;
  (autoTable as any)(doc, {
    ...opts,
    margin: { left: ML, right: MR, top: CT + 10, bottom: 42 },
    didAddPage: (_data: unknown) => {
      if (!first) pageHeader(doc, title, subtitle);
      first = false;
    },
    didDrawPage: (_data: unknown) => {
      pageFooter(doc, cur, guide);
      cur++;
    },
  });
  return cur - 1;
}

// ── Section header row helper ─────────────────────────────────────────────────
function sectionRow(label: string, colSpan: number) {
  return [{ content: label, colSpan, styles: { fontStyle: "bold" as const, fontSize: 7.5, textColor: TEXT_DARK, fillColor: SECT_ROW, cellPadding: { top: 4.5, bottom: 4.5, left: 6, right: 6 } } }];
}

// ── Medical plan page ─────────────────────────────────────────────────────────
const MED_ROWS: Array<{ type: "sec"; label: string } | { type: "row"; label: string; inKey: string; outKey: string | null; shared?: boolean }> = [
  { type: "sec", label: "DEDUCTIBLE" },
  { type: "row", label: "Individual", inKey: "deductibleIndivIN", outKey: "deductibleIndivOON" },
  { type: "row", label: "Family", inKey: "deductibleFamilyIN", outKey: "deductibleFamilyOON" },
  { type: "sec", label: "COINSURANCE (YOU PAY)" },
  { type: "row", label: "Member Share", inKey: "coinsuranceIN", outKey: "coinsuranceOON" },
  { type: "sec", label: "OUT-OF-POCKET MAXIMUM" },
  { type: "row", label: "Individual", inKey: "oopMaxIndivIN", outKey: "oopMaxIndivOON" },
  { type: "row", label: "Family", inKey: "oopMaxFamilyIN", outKey: "oopMaxFamilyOON" },
  { type: "sec", label: "COMMON SERVICES" },
  { type: "row", label: "Primary Care Visit", inKey: "pcpCopay", outKey: "pcpCopayOON" },
  { type: "row", label: "Specialist Visit", inKey: "specialistCopay", outKey: "specialistCopayOON" },
  { type: "row", label: "Urgent Care", inKey: "urgentCareCopay", outKey: "urgentCareCopayOON" },
  { type: "row", label: "Emergency Room", inKey: "erCopay", outKey: "erCopayOON" },
  { type: "row", label: "Preventive Care", inKey: "preventiveCare", outKey: "preventiveCareOON" },
  { type: "sec", label: "MAJOR MEDICAL" },
  { type: "row", label: "Outpatient Surgery", inKey: "outpatientSurgery", outKey: "outpatientSurgeryOON" },
  { type: "row", label: "Inpatient / Hospital", inKey: "inpatientHospital", outKey: "inpatientHospitalOON" },
  { type: "row", label: "CT / PT Scan / MRI", inKey: "ctScanMri", outKey: "ctScanMriOON" },
  { type: "row", label: "Newborn Delivery", inKey: "newbornDelivery", outKey: "newbornDeliveryOON" },
  { type: "sec", label: "PRESCRIPTIONS" },
  { type: "row", label: "Rx Deductible", inKey: "rxDeductible", outKey: null, shared: true },
  { type: "row", label: "Generic (Tier 1)", inKey: "rxTier1", outKey: "rxTier1OON" },
  { type: "row", label: "Brand Name (Tier 2)", inKey: "rxTier2", outKey: "rxTier2OON" },
  { type: "row", label: "Non-Preferred (Tier 3)", inKey: "rxTier3", outKey: "rxTier3OON" },
  { type: "row", label: "Specialty (Tier 4)", inKey: "rxTier4", outKey: "rxTier4OON" },
  { type: "sec", label: "PLAN INFORMATION" },
  { type: "row", label: "Network Type", inKey: "__planType", outKey: null, shared: true },
  { type: "row", label: "Deductible Structure", inKey: "deductibleType", outKey: null, shared: true },
  { type: "row", label: "Member Website", inKey: "__website", outKey: null, shared: true },
  { type: "row", label: "Customer Service", inKey: "__phone", outKey: null, shared: true },
];

function medicalPage(doc: jsPDF, g: PlanGroup, guide: BenefitGuide, contacts: Record<string, any>, sortedCts: string[], pn: number): number {
  const { plans, refs } = g;
  const N = plans.length;
  const totalCols = 1 + 2 * N;

  const carrier = N === 1 ? (plans[0].carrier || "") : "Multiple Carriers";
  const subtitle = [carrier, guide.planYear ? `Plan Year ${guide.planYear}` : "", plans[0]?.planType || ""].filter(Boolean).join(" | ");

  pageHeader(doc, "Medical Insurance", subtitle);

  const contact = resolveContact("medical", contacts, sortedCts);
  const labelW = CW * 0.30;
  const subW = (CW - labelW) / (2 * N);

  const head = [[
    { content: "", styles: { fillColor: WHITE, lineColor: BORDER } },
    ...plans.flatMap((p, i) => {
      const name = planShortName(refs[i], i, p);
      return [
        { content: `${name} — In-Net`, styles: { fillColor: COL_HDR, fontStyle: "bold" as const, fontSize: 7.5, halign: "center" as const, textColor: TEXT_DARK } },
        { content: `${name} — Out-Net`, styles: { fillColor: COL_HDR, fontStyle: "bold" as const, fontSize: 7.5, halign: "center" as const, textColor: TEXT_DARK } },
      ];
    }),
  ]];

  const body: any[] = [];
  for (const r of MED_ROWS) {
    if (r.type === "sec") {
      body.push(sectionRow(r.label, totalCols));
    } else {
      const cells: any[] = [{ content: r.label, styles: { textColor: TEXT_DARK } }];
      for (let i = 0; i < N; i++) {
        const pd = plans[i].planData || {};
        let inVal: string;
        if (r.inKey === "__planType") inVal = v(plans[i].planType);
        else if (r.inKey === "__website") inVal = v(contact.website);
        else if (r.inKey === "__phone") inVal = v(contact.phone);
        else inVal = v((pd as any)[r.inKey]);
        const outVal = r.shared || !r.outKey ? "—" : v((pd as any)[r.outKey]);
        cells.push({ content: inVal, styles: { halign: "center" as const } });
        cells.push({ content: outVal, styles: { halign: "center" as const } });
      }
      body.push(cells);
    }
  }

  const colStyles: Record<number, object> = { 0: { cellWidth: labelW } };
  for (let i = 1; i <= 2 * N; i++) colStyles[i] = { cellWidth: subW, halign: "center" };

  pn = runTable(doc, "Medical Insurance", subtitle, pn, guide, {
    startY: CT + 10,
    head,
    body,
    columnStyles: colStyles,
    styles: { fontSize: 8, cellPadding: { top: 3.5, bottom: 3.5, left: 5, right: 5 }, lineColor: BORDER, lineWidth: 0.3, textColor: TEXT_MID },
    headStyles: { fillColor: COL_HDR, textColor: TEXT_DARK, fontStyle: "bold", fontSize: 7.5 },
    alternateRowStyles: { fillColor: ROW_ALT },
    theme: "plain",
  });

  const tY = (doc as any).lastAutoTable?.finalY ?? CT + 200;
  if (tY + 80 < FOOT_Y) contributionTable(doc, plans, refs, guide, tY + 14);
  const cY = (doc as any).lastAutoTable?.finalY ?? tY + 60;
  if (cY + 16 < FOOT_Y) disclaimer(doc, Math.min(cY + 12, FOOT_Y - 22));
  return pn;
}

// ── Dental plan page ──────────────────────────────────────────────────────────
const DENTAL_ROWS: typeof MED_ROWS = [
  { type: "sec", label: "DEDUCTIBLES & ANNUAL MAXIMUM" },
  { type: "row", label: "Individual Deductible", inKey: "annualDeductibleIndividual", outKey: "annualDeductibleIndividualOON" },
  { type: "row", label: "Family Deductible", inKey: "annualDeductibleFamily", outKey: "annualDeductibleFamilyOON" },
  { type: "row", label: "Annual Maximum Benefit", inKey: "annualMaximum", outKey: "annualMaximumOON" },
  { type: "sec", label: "PREVENTIVE — Covered at 100% (1 cleaning & exam per 6 months)" },
  { type: "row", label: "Cleanings / Exams / X-Rays / Sealants", inKey: "preventiveCoinsurance", outKey: "preventiveCoinsuranceOON" },
  { type: "sec", label: "BASIC SERVICES — Member Pays" },
  { type: "row", label: "Fillings", inKey: "basicCoinsurance", outKey: "basicCoinsuranceOON" },
  { type: "row", label: "Simple Extractions", inKey: "basicCoinsurance", outKey: "basicCoinsuranceOON" },
  { type: "row", label: "Root Canal", inKey: "basicCoinsurance", outKey: "basicCoinsuranceOON" },
  { type: "row", label: "Periodontal / Gum Treatment", inKey: "basicCoinsurance", outKey: "basicCoinsuranceOON" },
  { type: "row", label: "Oral Surgery", inKey: "basicCoinsurance", outKey: "basicCoinsuranceOON" },
  { type: "sec", label: "MAJOR SERVICES — Member Pays" },
  { type: "row", label: "Crowns", inKey: "majorCoinsurance", outKey: "majorCoinsuranceOON" },
  { type: "row", label: "Dentures", inKey: "majorCoinsurance", outKey: "majorCoinsuranceOON" },
  { type: "row", label: "Bridges", inKey: "majorCoinsurance", outKey: "majorCoinsuranceOON" },
  { type: "sec", label: "ORTHODONTIA" },
  { type: "row", label: "Orthodontia Coverage", inKey: "orthodontiaCoinsurance", outKey: null, shared: true },
  { type: "row", label: "Orthodontia Lifetime Max", inKey: "orthodontiaMaximum", outKey: null, shared: true },
  { type: "sec", label: "PLAN INFORMATION" },
  { type: "row", label: "Waiting Period — Major Services", inKey: "majorWaitingPeriod", outKey: null, shared: true },
  { type: "row", label: "Network", inKey: "__planType", outKey: null, shared: true },
  { type: "row", label: "Customer Service", inKey: "__phone", outKey: null, shared: true },
  { type: "row", label: "Member Website", inKey: "__website", outKey: null, shared: true },
];

function dentalPage(doc: jsPDF, g: PlanGroup, guide: BenefitGuide, contacts: Record<string, any>, sortedCts: string[], pn: number): number {
  const { plans, refs } = g;
  const N = plans.length;
  const totalCols = 1 + 2 * N;
  const carrier = N === 1 ? (plans[0].carrier || "") : "Multiple Carriers";
  const subtitle = [carrier, guide.planYear ? `Plan Year ${guide.planYear}` : "", plans[0]?.planType || ""].filter(Boolean).join(" | ");

  pageHeader(doc, "Dental Insurance", subtitle);

  const contact = resolveContact("dental", contacts, sortedCts);
  const labelW = CW * 0.44;
  const subW = (CW - labelW) / (2 * N);

  const head = [[
    { content: "Benefit", styles: { fillColor: COL_HDR, fontStyle: "bold" as const, fontSize: 7.5, textColor: TEXT_DARK } },
    ...plans.flatMap((p, i) => {
      const name = N > 1 ? planShortName(refs[i], i, p) : "";
      return [
        { content: name ? `${name} — In-Network` : "In-Network", styles: { fillColor: COL_HDR, fontStyle: "bold" as const, fontSize: 7.5, halign: "center" as const, textColor: TEXT_DARK } },
        { content: name ? `${name} — Out-of-Network` : "Out-of-Network", styles: { fillColor: COL_HDR, fontStyle: "bold" as const, fontSize: 7.5, halign: "center" as const, textColor: TEXT_DARK } },
      ];
    }),
  ]];

  const body: any[] = [];
  for (const r of DENTAL_ROWS) {
    if (r.type === "sec") {
      body.push(sectionRow(r.label, totalCols));
    } else {
      const cells: any[] = [{ content: r.label, styles: { textColor: TEXT_DARK } }];
      for (let i = 0; i < N; i++) {
        const pd = plans[i].planData || {};
        let inVal: string;
        if (r.inKey === "__planType") inVal = v(plans[i].planType);
        else if (r.inKey === "__phone") inVal = v(contact.phone);
        else if (r.inKey === "__website") inVal = v(contact.website);
        else inVal = v((pd as any)[r.inKey]);
        const outVal = r.shared || !r.outKey ? "—" : v((pd as any)[r.outKey]);
        cells.push({ content: inVal, styles: { halign: "center" as const } });
        cells.push({ content: outVal, styles: { halign: "center" as const } });
      }
      body.push(cells);
    }
  }

  const colStyles: Record<number, object> = { 0: { cellWidth: labelW } };
  for (let i = 1; i <= 2 * N; i++) colStyles[i] = { cellWidth: subW, halign: "center" };

  pn = runTable(doc, "Dental Insurance", subtitle, pn, guide, {
    startY: CT + 10,
    head, body, columnStyles: colStyles,
    styles: { fontSize: 8, cellPadding: { top: 3.5, bottom: 3.5, left: 5, right: 5 }, lineColor: BORDER, lineWidth: 0.3, textColor: TEXT_MID },
    alternateRowStyles: { fillColor: ROW_ALT },
    theme: "plain",
  });

  const tY = (doc as any).lastAutoTable?.finalY ?? CT + 200;

  // OON note
  if (tY + 50 < FOOT_Y) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...TEXT_DARK);
    doc.text("Out-of-Network Balance Billing", ML, tY + 14);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...TEXT_MID);
    doc.text("Out-of-network dentists may bill you for the difference between their fee and the carrier's reimbursement rate. Always confirm network status before scheduling.", ML, tY + 25, { maxWidth: CW });
  }

  if (tY + 100 < FOOT_Y) contributionTable(doc, plans, refs, guide, tY + 60);
  const cY = (doc as any).lastAutoTable?.finalY ?? tY + 80;
  if (cY + 16 < FOOT_Y) disclaimer(doc, Math.min(cY + 12, FOOT_Y - 22));
  return pn;
}

// ── Vision plan page ──────────────────────────────────────────────────────────
function visionPage(doc: jsPDF, g: PlanGroup, guide: BenefitGuide, contacts: Record<string, any>, sortedCts: string[], pn: number): number {
  const { plans, refs } = g;
  const N = plans.length;
  const totalCols = 1 + 2 * N;
  const carrier = N === 1 ? (plans[0].carrier || "") : "";
  const subtitle = [carrier, guide.planYear ? `Plan Year ${guide.planYear}` : ""].filter(Boolean).join(" | ");

  pageHeader(doc, "Vision Insurance", subtitle);

  const contact = resolveContact("vision", contacts, sortedCts);
  const labelW = CW * 0.44;
  const subW = (CW - labelW) / (2 * N);

  const VISION_ROWS: typeof MED_ROWS = [
    { type: "sec", label: "VISION BENEFITS" },
    { type: "row", label: "Eye Exam", inKey: "examCopay", outKey: "examCopayOON" },
    { type: "row", label: "Single Vision Lens", inKey: "lensCopaySingle", outKey: "lensCopaySingleOON" },
    { type: "row", label: "Bifocal Lens", inKey: "lensCopaySingle", outKey: "lensCopaySingleOON" },
    { type: "row", label: "Contact Lens Allowance", inKey: "contactAllowance", outKey: "contactAllowanceOON" },
    { type: "row", label: "Frame Allowance", inKey: "frameAllowance", outKey: "frameAllowanceOON" },
    { type: "sec", label: "BENEFIT FREQUENCIES" },
    { type: "row", label: "Eye Exam", inKey: "examFrequency", outKey: null, shared: true },
    { type: "row", label: "Lenses", inKey: "lensFrequency", outKey: null, shared: true },
    { type: "row", label: "Frames", inKey: "frameFrequency", outKey: null, shared: true },
    { type: "sec", label: "PLAN INFORMATION" },
    { type: "row", label: "Member Website", inKey: "__website", outKey: null, shared: true },
    { type: "row", label: "Customer Service", inKey: "__phone", outKey: null, shared: true },
  ];

  const head = [[
    { content: "Benefit", styles: { fillColor: COL_HDR, fontStyle: "bold" as const, fontSize: 7.5, textColor: TEXT_DARK } },
    ...plans.flatMap((p, i) => {
      const name = N > 1 ? planShortName(refs[i], i, p) : "";
      return [
        { content: name ? `${name} — In-Network` : "In-Network", styles: { fillColor: COL_HDR, fontStyle: "bold" as const, fontSize: 7.5, halign: "center" as const, textColor: TEXT_DARK } },
        { content: name ? `${name} — OON Allowance` : "Out-of-Network Allowance", styles: { fillColor: COL_HDR, fontStyle: "bold" as const, fontSize: 7.5, halign: "center" as const, textColor: TEXT_DARK } },
      ];
    }),
  ]];

  const body: any[] = [];
  for (const r of VISION_ROWS) {
    if (r.type === "sec") { body.push(sectionRow(r.label, totalCols)); continue; }
    const cells: any[] = [{ content: r.label, styles: { textColor: TEXT_DARK } }];
    for (let i = 0; i < N; i++) {
      const pd = plans[i].planData || {};
      let inVal: string;
      if (r.inKey === "__phone") inVal = v(contact.phone);
      else if (r.inKey === "__website") inVal = v(contact.website);
      else inVal = v((pd as any)[r.inKey]);
      const outVal = r.shared || !r.outKey ? "—" : v((pd as any)[r.outKey]);
      cells.push({ content: inVal, styles: { halign: "center" as const } });
      cells.push({ content: outVal, styles: { halign: "center" as const } });
    }
    body.push(cells);
  }

  const colStyles: Record<number, object> = { 0: { cellWidth: labelW } };
  for (let i = 1; i <= 2 * N; i++) colStyles[i] = { cellWidth: subW, halign: "center" };

  pn = runTable(doc, "Vision Insurance", subtitle, pn, guide, {
    startY: CT + 10,
    head, body, columnStyles: colStyles,
    styles: { fontSize: 8, cellPadding: { top: 3.5, bottom: 3.5, left: 5, right: 5 }, lineColor: BORDER, lineWidth: 0.3, textColor: TEXT_MID },
    alternateRowStyles: { fillColor: ROW_ALT },
    theme: "plain",
  });

  const tY = (doc as any).lastAutoTable?.finalY ?? CT + 200;
  if (tY + 80 < FOOT_Y) contributionTable(doc, plans, refs, guide, tY + 14);
  const cY = (doc as any).lastAutoTable?.finalY ?? tY + 60;
  if (cY + 16 < FOOT_Y) disclaimer(doc, Math.min(cY + 12, FOOT_Y - 22));
  return pn;
}

// ── Generic ancillary plan page (STD, LTD, Life, vol products) ────────────────
const ANCILLARY_FIELDS: Record<string, Array<{ label: string; key: string }>> = {
  life: [
    { label: "Benefit Structure", key: "benefit" },
    { label: "Life Insurance Maximum", key: "lifeMaximum" },
    { label: "AD&D Benefit", key: "adndMaximum" },
    { label: "Guaranteed Issue Amount", key: "guaranteedIssue" },
    { label: "Age Reduction Schedule", key: "reductionSchedule" },
    { label: "Beneficiary Designation", key: "beneficiaryDesignation" },
    { label: "Taxation of Benefit", key: "taxationOfBenefit" },
    { label: "Member Website", key: "__website" },
    { label: "Customer Service", key: "__phone" },
  ],
  std: [
    { label: "Definition of Disability", key: "definitionOfDisability" },
    { label: "Weekly Benefit", key: "benefitPercentage" },
    { label: "Maximum Weekly Benefit", key: "maximumWeeklyBenefit" },
    { label: "Elimination Period — Accident", key: "eliminationAccident" },
    { label: "Elimination Period — Sickness", key: "eliminationSickness" },
    { label: "Maximum Benefit Duration", key: "benefitDuration" },
    { label: "Pre-Existing Condition", key: "preExistingCondition" },
    { label: "Maternity Coverage", key: "maternityCoverage" },
    { label: "Guaranteed Issue", key: "guaranteedIssue" },
    { label: "Taxation of Benefit", key: "taxationOfBenefit" },
    { label: "Member Website", key: "__website" },
    { label: "Customer Service", key: "__phone" },
  ],
  ltd: [
    { label: "Definition of Disability", key: "definitionOfDisability" },
    { label: "Monthly Benefit", key: "benefitPercentage" },
    { label: "Maximum Monthly Benefit", key: "maximumMonthlyBenefit" },
    { label: "Elimination Period", key: "eliminationPeriod" },
    { label: "Benefit Duration", key: "benefitDuration" },
    { label: "Own Occupation Period", key: "ownOccupationPeriod" },
    { label: "Pre-Existing Condition", key: "preExistingCondition" },
    { label: "Guaranteed Issue", key: "guaranteedIssue" },
    { label: "Taxation of Benefit", key: "taxationOfBenefit" },
    { label: "Member Website", key: "__website" },
    { label: "Customer Service", key: "__phone" },
  ],
  vol_life: [
    { label: "Employee Coverage Increments", key: "eeIncrement" },
    { label: "Spouse Coverage Increments", key: "spouseIncrement" },
    { label: "Child(ren) Coverage", key: "childIncrement" },
    { label: "Accidental Death & Dismemberment", key: "adndBenefit" },
    { label: "Age Reduction Schedule", key: "reductionSchedule" },
    { label: "Guaranteed Issue Amount", key: "guaranteedIssue" },
    { label: "Beneficiary Designation", key: "beneficiaryDesignation" },
    { label: "Taxation of Benefit", key: "taxationOfBenefit" },
    { label: "Member Website", key: "__website" },
    { label: "Customer Service", key: "__phone" },
  ],
  vol_ci: [
    { label: "Minimum Benefit Amount", key: "minimumBenefit" },
    { label: "Maximum Benefit Amount", key: "maximumBenefit" },
    { label: "Employee Benefit", key: "employeeBenefit" },
    { label: "Spouse Benefit", key: "spouseBenefit" },
    { label: "Child(ren) Benefit", key: "childBenefit" },
    { label: "Guaranteed Issue", key: "guaranteedIssue" },
    { label: "Pre-Existing Condition Clause", key: "preExistingCondition" },
    { label: "Wellness Benefit", key: "wellnessBenefit" },
    { label: "Member Website", key: "__website" },
    { label: "Customer Service", key: "__phone" },
  ],
  vol_accident: [
    { label: "Coverage Type", key: "coverageType_" },
    { label: "Hospital Admission Benefit", key: "hospitalAdmission" },
    { label: "Hospital Daily Confinement", key: "hospitalDaily" },
    { label: "Accidental Death Benefit", key: "accidentalDeath" },
    { label: "Health Screening Benefit", key: "healthScreening" },
    { label: "Member Website", key: "__website" },
    { label: "Customer Service", key: "__phone" },
  ],
  vol_hospital: [
    { label: "Daily Hospital Benefit", key: "dailyBenefit" },
    { label: "Hospital Admission Benefit", key: "admissionBenefit" },
    { label: "ICU Confinement Benefit", key: "icuBenefit" },
    { label: "Surgery Benefit", key: "surgeryBenefit" },
    { label: "Member Website", key: "__website" },
    { label: "Customer Service", key: "__phone" },
  ],
};

function ancillaryPage(doc: jsPDF, g: PlanGroup, guide: BenefitGuide, contacts: Record<string, any>, sortedCts: string[], pn: number): number {
  const { plans, refs, ct } = g;
  const N = plans.length;
  const totalCols = 1 + N;
  const ctLabel = CT_LABELS[ct] || ct;
  const carrier = plans[0]?.carrier || "";
  const subtitle = [carrier, guide.planYear ? `Plan Year ${guide.planYear}` : ""].filter(Boolean).join(" | ");

  pageHeader(doc, ctLabel, subtitle);

  const contact = resolveContact(ct, contacts, sortedCts);
  const fields = ANCILLARY_FIELDS[ct] || [];
  const labelW = N === 1 ? CW * 0.55 : CW * 0.36;
  const planColW = (CW - labelW) / N;

  const head = N > 1 ? [[
    { content: "Benefit", styles: { fillColor: COL_HDR, fontStyle: "bold" as const, fontSize: 7.5, textColor: TEXT_DARK } },
    ...plans.map((p, i) => ({
      content: planShortName(refs[i], i, p),
      styles: { fillColor: COL_HDR, fontStyle: "bold" as const, fontSize: 7.5, halign: "center" as const, textColor: TEXT_DARK },
    })),
  ]] : undefined;

  const body = fields
    .map(f => {
      const vals = plans.map(p => {
        const pd = p.planData || {};
        if (f.key === "__phone") return v(contact.phone);
        if (f.key === "__website") return v(contact.website);
        if (f.key === "coverageType_") return v(p.planType);
        return v((pd as any)[f.key]);
      });
      if (vals.every(val => val === "—")) return null;
      return [
        { content: f.label, styles: { textColor: TEXT_DARK } },
        ...vals.map(val => ({ content: val, styles: { halign: N > 1 ? "center" as const : "left" as const } })),
      ];
    })
    .filter(Boolean) as any[][];

  const colStyles: Record<number, object> = { 0: { cellWidth: labelW } };
  for (let i = 1; i <= N; i++) colStyles[i] = { cellWidth: planColW };

  pn = runTable(doc, ctLabel, subtitle, pn, guide, {
    startY: CT + 10,
    head,
    body,
    columnStyles: colStyles,
    styles: { fontSize: 8.5, cellPadding: { top: 4, bottom: 4, left: 6, right: 6 }, lineColor: BORDER, lineWidth: 0.3, textColor: TEXT_MID },
    alternateRowStyles: { fillColor: ROW_ALT },
    theme: "plain",
  });

  const tY = (doc as any).lastAutoTable?.finalY ?? CT + 200;
  if (tY + 80 < FOOT_Y) contributionTable(doc, plans, refs, guide, tY + 14);
  const cY = (doc as any).lastAutoTable?.finalY ?? tY + 60;
  if (cY + 16 < FOOT_Y) disclaimer(doc, Math.min(cY + 12, FOOT_Y - 22));
  return pn;
}

// ── Legal Notices ─────────────────────────────────────────────────────────────
const LEGAL_NOTICES = [
  { title: "SPECIAL ENROLLMENT RIGHTS (HIPAA)", body: `If you are declining enrollment for yourself or your dependents because of other health insurance coverage, you may be able to enroll yourself and your dependents if you or your dependents lose eligibility for that other coverage, or if the employer stops contributing toward your other coverage. You must request enrollment within 30 days after coverage ends.\n\nIf you have a new dependent as a result of marriage, birth, adoption, or placement for adoption, you may be able to enroll yourself and your dependents. You must request enrollment within 30 days of the event.` },
  { title: "WOMEN'S HEALTH AND CANCER RIGHTS ACT (WHCRA)", body: `If you have had or are going to have a mastectomy, you may be entitled to certain benefits under the Women's Health and Cancer Rights Act of 1998 (WHCRA). For individuals receiving mastectomy-related benefits, coverage will be provided for: reconstruction of the breast on which the mastectomy was performed; surgery and reconstruction of the other breast for symmetrical appearance; prostheses; and treatment of physical complications including lymphedema. These benefits are subject to the same deductibles and coinsurance applicable to other medical and surgical benefits under this plan.` },
  { title: "NEWBORNS' AND MOTHERS' HEALTH PROTECTION ACT", body: `Group health plans generally may not restrict benefits for any hospital length of stay in connection with childbirth to less than 48 hours following a vaginal delivery, or less than 96 hours following a cesarean section. Plans may not require a provider to obtain authorization for a length of stay not in excess of these periods. The attending provider, in consultation with the mother, may discharge the mother or newborn earlier when medically appropriate.` },
  { title: "MENTAL HEALTH PARITY AND ADDICTION EQUITY ACT", body: `This plan provides mental health and substance use disorder (MH/SUD) benefits in addition to medical and surgical benefits. The financial requirements (deductibles, copays) and treatment limitations (visit limits) applicable to MH/SUD benefits are no more restrictive than those applied to substantially all medical and surgical benefits. No separate cost sharing requirements or treatment limitations apply only to MH/SUD benefits.` },
  { title: "COBRA CONTINUATION COVERAGE RIGHTS", body: `You have the right to continue group health coverage under COBRA if coverage would otherwise end due to: termination of employment (other than gross misconduct), reduction of hours, divorce or legal separation, death of the covered employee, Medicare entitlement, or a dependent child losing dependent status.\n\nYou generally have 60 days from receipt of the COBRA election notice to elect continuation coverage. COBRA coverage may be continued for up to 18 months (longer in certain circumstances). You may be required to pay up to 102% of the full premium cost.` },
  { title: "PREMIUM ASSISTANCE UNDER MEDICAID AND CHIP", body: `If you or your children are eligible for Medicaid or CHIP and you're eligible for health coverage from your employer, your state may have a premium assistance program that can help pay for employer-sponsored coverage. Contact your State Medicaid or CHIP office, or call 1-877-KIDS NOW (1-877-543-7669) or visit www.insurekidsnow.gov for more information.` },
  { title: "MEDICARE PART D — NOTICE OF CREDITABLE COVERAGE", body: `As of your plan's effective date, the prescription drug coverage offered by this plan is considered Creditable Coverage — meaning it is at least as good as Medicare's standard prescription drug coverage. Because your existing coverage is creditable, you can generally join a Medicare drug plan in the future without a late-enrollment penalty, as long as you do so within 63 days after your employer coverage ends.\n\nYou will receive a new notice before each annual Medicare Open Enrollment period (October 15 – December 7). Please keep this notice with your records.` },
];

function legalNoticesPages(doc: jsPDF, guide: BenefitGuide, pn: number): number {
  pageHeader(doc, "Combined Legal Notices", "Required federal plan disclosures");
  let y = CT + 12;

  for (const { title, body } of LEGAL_NOTICES) {
    const titleLines = doc.splitTextToSize(title, CW) as string[];
    const bodyLines = doc.splitTextToSize(body, CW) as string[];
    const blockH = titleLines.length * 11 + bodyLines.length * 10 + 22;

    if (y + blockH > FOOT_Y - 20) {
      pageFooter(doc, pn++, guide);
      doc.addPage();
      pageHeader(doc, "Combined Legal Notices", "Required federal plan disclosures");
      y = CT + 12;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...TEXT_DARK);
    doc.text(titleLines, ML, y);
    y += titleLines.length * 11 + 4;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...TEXT_MID);
    for (const line of body.split("\n")) {
      if (line === "") { y += 5; continue; }
      const wrapped = doc.splitTextToSize(line, CW) as string[];
      if (y + wrapped.length * 10 > FOOT_Y - 20) {
        pageFooter(doc, pn++, guide);
        doc.addPage();
        pageHeader(doc, "Combined Legal Notices", "Required federal plan disclosures");
        y = CT + 12;
      }
      doc.text(wrapped, ML, y);
      y += wrapped.length * 10;
    }
    y += 8;
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.3);
    doc.line(ML, y, PW - MR, y);
    y += 12;
  }

  pageFooter(doc, pn, guide);
  return pn;
}

// ── Contacts page ─────────────────────────────────────────────────────────────
function contactsPage(doc: jsPDF, guide: BenefitGuide, groups: PlanGroup[], pn: number): void {
  pageHeader(doc, "Important Contacts", "Carrier contact information and your benefits administrator");
  let y = CT + 14;

  const contacts = (guide.carrierContacts as Record<string, any>) || {};
  const sortedCts = groups.map(g => g.ct);

  // Carrier contact cards — 2 columns
  const colW = (CW - 14) / 2;
  const cardH = 88;

  const carriersWithData = groups.filter(g => {
    const c = resolveContact(g.ct, contacts, sortedCts);
    return c.carrierName || c.phone || c.groupNumber || c.website || g.plans[0]?.carrier;
  });

  for (let i = 0; i < carriersWithData.length; i += 2) {
    if (y + cardH > FOOT_Y - 110) break;
    const left = carriersWithData[i];
    const right = carriersWithData[i + 1] || null;
    renderContactCard(doc, ML, y, colW, cardH, left, resolveContact(left.ct, contacts, sortedCts));
    if (right) renderContactCard(doc, ML + colW + 14, y, colW, cardH, right, resolveContact(right.ct, contacts, sortedCts));
    y += cardH + 8;
  }

  // Divider
  y += 6;
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.4);
  doc.line(ML, y, PW - MR, y);
  y += 16;

  // Broker panel
  const brokerH = 90;
  if (y + brokerH < FOOT_Y - 30) {
    doc.setFillColor(...ROW_ALT);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.4);
    doc.rect(ML, y, CW, brokerH, "FD");
    doc.setFillColor(...NAVY());
    doc.rect(ML, y, 4, brokerH, "F");

    let cy = y + 20;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...TEXT_MID);
    doc.text("YOUR BENEFITS ADMINISTRATOR", ML + 14, cy);
    cy += 3;
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.3);
    doc.line(ML + 14, cy, ML + CW - 14, cy);
    cy += 12;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(...TEXT_DARK);
    doc.text(guide.brokerName || "Your Benefits Broker", ML + 14, cy);
    cy += 13;

    if (guide.brokerageName) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(...TEXT_MID);
      doc.text(guide.brokerageName, ML + 14, cy);
      cy += 14;
    }

    const bItems = [
      guide.brokerEmail ? { l: "Email", v: guide.brokerEmail } : null,
      guide.brokerPhone ? { l: "Phone", v: guide.brokerPhone } : null,
    ].filter(Boolean) as Array<{ l: string; v: string }>;

    for (const bi of bItems) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.setTextColor(...NAVY());
      doc.text(bi.l.toUpperCase(), ML + 14, cy);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...TEXT_DARK);
      doc.text(bi.v, ML + 14, cy + 9);
      cy += 22;
    }
  }

  pageFooter(doc, pn, guide);
}

function renderContactCard(doc: jsPDF, x: number, y: number, w: number, h: number, g: PlanGroup, contact: Record<string, any>): void {
  const ctLabel = CT_LABELS[g.ct] || g.ct;
  const carrier = contact.carrierName || g.plans[0]?.carrier || "—";

  doc.setFillColor(...WHITE);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.4);
  doc.rect(x, y, w, h, "FD");
  doc.setFillColor(...NAVY());
  doc.rect(x, y, 3, h, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.setTextColor(...NAVY());
  doc.text(ctLabel.toUpperCase(), x + 10, y + 13);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...TEXT_DARK);
  const nameLines = doc.splitTextToSize(carrier, w - 16) as string[];
  doc.text(nameLines, x + 10, y + 24);

  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.line(x + 10, y + 28, x + w - 10, y + 28);

  let cy = y + 37;
  const infoItems = [
    contact.phone ? { l: "Member Services", v: contact.phone } : null,
    contact.groupNumber ? { l: "Group / Policy #", v: contact.groupNumber } : null,
    contact.website ? { l: "Member Portal", v: contact.website } : null,
    contact.memberServices ? { l: "Additional", v: contact.memberServices } : null,
  ].filter(Boolean) as Array<{ l: string; v: string }>;

  for (const item of infoItems.slice(0, 3)) {
    if (cy > y + h - 8) break;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    doc.setTextColor(...TEXT_MID);
    doc.text(item.l.toUpperCase(), x + 10, cy);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...TEXT_DARK);
    doc.text(item.v, x + 10, cy + 8);
    cy += 18;
  }
}

// ── Notes page ────────────────────────────────────────────────────────────────
function notesPage(doc: jsPDF, guide: BenefitGuide, pn: number): void {
  pageHeader(doc, "Notes", "");
  let y = CT + 24;
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.5);
  for (let i = 0; i < 18; i++) {
    doc.line(ML, y, PW - MR, y);
    y += 30;
  }
  pageFooter(doc, pn, guide);
}

// ── Main export ───────────────────────────────────────────────────────────────
function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return null;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (isNaN(r) || isNaN(g) || isNaN(b)) return null;
  return [r, g, b];
}

interface AgencyBrandInfo {
  logoDataUrl?: string | null;
  brandPrimary?: string | null;
  name?: string | null;
}

export async function generateBenefitGuidePdf(
  guide: BenefitGuide,
  planDataMap: Map<string, QuotePlan>,
  _logoMap: Map<string, string> = new Map(),
  agency?: AgencyBrandInfo | null,
): Promise<void> {
  // Apply agency brand overrides for this render
  _navyOverride = agency?.brandPrimary ? hexToRgb(agency.brandPrimary) : null;
  _agencyLogoOverride = agency?.logoDataUrl ?? null;
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter" });
  let pn = 1;

  const groups = buildGroups(guide, planDataMap);
  const sortedCts = groups.map(g => g.ct);
  const contacts = (guide.carrierContacts as Record<string, any>) || {};

  // Cover
  coverPage(doc, guide);
  pageFooter(doc, pn, guide);

  // Benefits at a Glance
  if (groups.length > 0) {
    doc.addPage(); pn++;
    pn = glancePage(doc, guide, groups, pn);
  }

  // Terms & Definitions
  if (guide.includeSections?.termsAndDefinitions) {
    doc.addPage(); pn++;
    pn = termsPage(doc, guide, pn);
  }

  // Important Items
  if (guide.includeSections?.importantItems) {
    doc.addPage(); pn++;
    pn = importantItemsPage(doc, guide, pn);
  }

  // Plan pages — grouped by coverage type
  for (const g of groups) {
    doc.addPage(); pn++;
    if (g.ct === "medical") pn = medicalPage(doc, g, guide, contacts, sortedCts, pn);
    else if (g.ct === "dental") pn = dentalPage(doc, g, guide, contacts, sortedCts, pn);
    else if (g.ct === "vision") pn = visionPage(doc, g, guide, contacts, sortedCts, pn);
    else pn = ancillaryPage(doc, g, guide, contacts, sortedCts, pn);
  }

  // Legal Notices
  if (guide.includeSections?.legalNotices) {
    doc.addPage(); pn++;
    pn = legalNoticesPages(doc, guide, pn);
  }

  // Contacts
  if (guide.includeSections?.contactPage) {
    doc.addPage(); pn++;
    contactsPage(doc, guide, groups, pn);
  }

  // Notes
  if (guide.includeSections?.notesPage) {
    doc.addPage(); pn++;
    notesPage(doc, guide, pn);
  }

  const fn = `${(guide.employerName || "Benefits_Guide").replace(/\s+/g, "_")}_${guide.planYear || new Date().getFullYear()}.pdf`;
  doc.save(fn);
  // Reset overrides
  _navyOverride = null;
  _agencyLogoOverride = null;
}
