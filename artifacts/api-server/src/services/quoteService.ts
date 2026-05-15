import Anthropic from "@anthropic-ai/sdk";
// Import from the internal lib path to bypass pdf-parse's startup test-file bug
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { quoteAnalysisRepository } from "../repositories/quoteAnalysisRepository";
import { quotePlanRepository } from "../repositories/quotePlanRepository";
import { benchmarkService } from "./benchmarkService";

// ── PDF text extraction ───────────────────────────────────────────────────────
// Extracts plain text from a PDF buffer. Returns null if the PDF is scanned
// (image-only) or if extraction yields too little usable text.
const PDF_TEXT_MIN_CHARS = 400;

async function extractPdfText(buffer: Buffer): Promise<string | null> {
  try {
    const data = await pdfParse(buffer);
    const text = (data.text ?? "").trim();
    if (text.length < PDF_TEXT_MIN_CHARS) return null;
    return text;
  } catch {
    return null;
  }
}

// ── Premium computation ──────────────────────────────────────────────────────

export function computePremiums(tiers: Record<string, any>) {
  let monthlyC = 0, monthlyR = 0, monthlyP = 0;
  for (const t of Object.values(tiers)) {
    const count    = Number(t.count) || 0;
    const wbv      = Number(t.weeklyBenefitVolume) || 0;
    const lifeVol  = Number(t.lifeVolume) || 0;
    const ltdPay   = Number(t.monthlyPayroll) || 0;
    const multiplier = (rate: number): number => {
      if (!rate) return 0;
      if (wbv > 0)      return (wbv / 10) * rate;
      if (lifeVol > 0)  return (lifeVol / 1000) * rate;
      if (ltdPay > 0)   return (ltdPay / 100) * rate;
      return count * rate;
    };
    monthlyC += multiplier(Number(t.currentRate) || 0);
    monthlyR += multiplier(Number(t.renewalRate) || 0);
    monthlyP += multiplier(Number(t.proposedRate) || 0);
  }
  return {
    monthlyPremiumCurrent: monthlyC.toFixed(2),
    monthlyPremiumRenewal: monthlyR.toFixed(2),
    monthlyPremiumProposed: monthlyP.toFixed(2),
    annualPremiumCurrent: (monthlyC * 12).toFixed(2),
    annualPremiumRenewal: (monthlyR * 12).toFixed(2),
    annualPremiumProposed: (monthlyP * 12).toFixed(2),
  };
}

// ── Serialization ────────────────────────────────────────────────────────────

function toFloat(v: unknown): number {
  return parseFloat(String(v ?? 0)) || 0;
}

function serializePlan(plan: any) {
  return {
    ...plan,
    monthlyPremiumCurrent: toFloat(plan.monthlyPremiumCurrent),
    monthlyPremiumRenewal: toFloat(plan.monthlyPremiumRenewal),
    monthlyPremiumProposed: toFloat(plan.monthlyPremiumProposed),
    annualPremiumCurrent: toFloat(plan.annualPremiumCurrent),
    annualPremiumRenewal: toFloat(plan.annualPremiumRenewal),
    annualPremiumProposed: toFloat(plan.annualPremiumProposed),
  };
}

// ── AI client + prompt ───────────────────────────────────────────────────────

function getAnthropicClient() {
  return new Anthropic({
    apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY,
    baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
  });
}

const AI_SYSTEM_PROMPT = `You are an expert insurance benefits analyst at a General Agency (GA) specializing in employee benefits. You analyze carrier documents (renewal notices, quote sheets, rate tables, benefit summaries, SBCs) and extract structured data for broker comparison spreadsheets.

CRITICAL — PLAN vs TIER DISTINCTION:
- A "plan" is a distinct benefit design or plan option (e.g. EO-RD, EO-QE, Alliance PPO, Statewide HMO, Plan A, Plan B).
- A "tier" is an enrollment level WITHIN a plan (EE Only / Single, EE+Spouse, EE+Child(ren), Family).
- NEVER create a separate plan object for each enrollment tier. Tiers always go inside a single plan's "tiers" object.
- If the document contains MULTIPLE plan options (different plan codes, different networks, different designs), extract EACH as a separate object in the "plans" array.
- For UHC / UnitedHealthcare carrier renewal documents that list plan option codes (e.g. "EO-RD", "EO-QE", "EOQE 1500", etc.): each code is a PLAN. Rates for EE Only, EE+Spouse, EE+Child, Family under that code are TIERS within that plan.
- If the document is clearly a UnitedHealthcare/UHC renewal but the carrier name is abbreviated, use "UnitedHealthcare" as the carrier value.
- For composite rate pages: composite = a single blended rate for all tiers — put it in the "single" tier currentRate/renewalRate and leave other tiers null unless the document breaks it out by tier.

Return ONLY valid JSON (no markdown, no explanation) matching this exact schema:
{
  "plans": [
    {
      "coverageType": "<medical|dental|vision|life|std|ltd|vol_life|vol_ci|vol_accident|vol_hospital|other>",
      "carrier": "<carrier name>",
      "planName": "<full plan name including network if applicable>",
      "planType": "<PPO|HMO|EPO|HDHP|HSA|DHMO|Level Funded|Self-Funded|etc>",
      "rateGuarantee": "<e.g. 12 Months, 24 Months or null>",
      "planData": {
        "network": "<network name e.g. Alliance, Statewide, National PPO>",
        "fundingType": "<Fully Insured|Level Funded|Self-Funded>",
        "deductibleType": "<Embedded|Aggregate>",
        "deductibleIndivIN": "<e.g. $1,000 or null>",
        "deductibleFamilyIN": "<or null>",
        "deductibleIndivOON": "<or null>",
        "deductibleFamilyOON": "<or null>",
        "oopMaxIndivIN": "<or null>",
        "oopMaxFamilyIN": "<or null>",
        "oopMaxIndivOON": "<or null>",
        "oopMaxFamilyOON": "<or null>",
        "coinsuranceIN": "<decimal e.g. 0.80 or null>",
        "coinsuranceOON": "<decimal e.g. 0.50 or null>",
        "pcpCopay": "<e.g. $25 or null>",
        "specialistCopay": "<e.g. $65 or null>",
        "urgentCareCopay": "<or null>",
        "erCopay": "<or null>",
        "preventiveCare": "<e.g. Covered 100% or null>",
        "rxTier1": "<or null>",
        "rxTier2": "<or null>",
        "rxTier3": "<or null>",
        "rxTier4": "<or null>",
        "hsaEligible": "<Yes|No|null>",
        "annualDeductibleIndividual": "<dental or null>",
        "annualDeductibleFamily": "<dental or null>",
        "annualMaximum": "<dental or null>",
        "preventiveCoinsurance": "<dental or null>",
        "basicCoinsurance": "<dental or null>",
        "majorCoinsurance": "<dental or null>",
        "orthodontiaCoinsurance": "<dental or null>",
        "orthodontiaMaximum": "<dental or null>",
        "rolloverBenefit": "<dental — Yes/No or null>",
        "implantIncluded": "<dental — Yes/No/Covered at X% or null>",
        "examCopay": "<vision e.g. $10 or null>",
        "materialsCopay": "<vision e.g. $25 or null>",
        "examFrequency": "<vision e.g. 12 or null>",
        "lensFrequency": "<vision e.g. 12 or null>",
        "frameFrequency": "<vision e.g. 24 or null>",
        "frameAllowance": "<vision e.g. $150 or null>",
        "contactAllowance": "<vision e.g. $150 or null>",
        "benefit": "<life single-class benefit e.g. 1x salary or null — leave null when class1/class2 fields are used>",
        "lifeMaximum": "<life or null>",
        "adndMaximum": "<life or null>",
        "guaranteedIssue": "<life or null>",
        "reductionSchedule": "<life e.g. Reduces 65% at 65, 50% at 70 or null>",
        "class1Label": "<life employee class name when multiple classes exist e.g. All Employees, Management, Executives, Non-management or null>",
        "class1Benefit": "<life benefit for class 1 e.g. $35,000 or 1x annual salary or null>",
        "class1Maximum": "<life maximum benefit for class 1 or null>",
        "class1GI": "<life guaranteed issue for class 1 or null>",
        "class2Label": "<life second class name or null>",
        "class2Benefit": "<life benefit for class 2 or null>",
        "class2Maximum": "<life maximum for class 2 or null>",
        "class2GI": "<life GI for class 2 or null>",
        "eeIncrement": "<vol_life e.g. $10,000 increments to $500,000 or null>",
        "eeGI": "<vol_life employee guaranteed issue e.g. $150,000 or null>",
        "eeMaximum": "<vol_life employee maximum benefit or null>",
        "spouseIncrement": "<vol_life e.g. $5,000 increments to $250,000 or null>",
        "spouseGI": "<vol_life spouse guaranteed issue or null>",
        "spouseMaximum": "<vol_life spouse maximum or null>",
        "childIncrement": "<vol_life e.g. $2,000 or $10,000 increments or null>",
        "childGI": "<vol_life child guaranteed issue or null>",
        "benefitPercentage": "<std/ltd e.g. 60% or null>",
        "maximumWeeklyBenefit": "<std or null>",
        "eliminationAccident": "<std days for accident e.g. 0 or null>",
        "eliminationSickness": "<std days for sickness e.g. 7 or null>",
        "maximumMonthlyBenefit": "<ltd or null>",
        "eliminationPeriod": "<ltd combined elimination e.g. 90 days or null>",
        "benefitDuration": "<std/ltd e.g. 13 weeks or To Age 65 or null>",
        "definition": "<ltd disability definition e.g. Own Occupation 2 years, Any Occupation thereafter or null>",
        "coveredIllnesses": "<vol_ci list of covered conditions or null>",
        "wellnessBenefit": "<vol_ci e.g. $50/year or null>",
        "lifetimePayout": "<vol_ci e.g. 100% of face amount or null>",
        "coverage24hr": "<vol_accident Yes/No or null>",
        "hospitalAdmission": "<vol_accident e.g. $1,000 or null>",
        "hospitalDaily": "<vol_accident e.g. $100/day or null>",
        "accidentalDeath": "<vol_accident e.g. $50,000 or null>",
        "healthScreening": "<vol_accident e.g. $50/year or null>",
        "dailyBenefit": "<vol_hospital e.g. $200/day or null>",
        "admissionBenefit": "<vol_hospital e.g. $1,500 or null>",
        "icuBenefit": "<vol_hospital e.g. $400/day or null>",
        "surgeryBenefit": "<vol_hospital e.g. $500 or null>"
      },
      "tiers": {
        "single":   { "count": <EE-Only enrollment count or null>, "currentRate": <current/in-force rate or null>, "renewalRate": <renewal rate from the incumbent carrier or null>, "proposedRate": <proposed rate for new/competitor quote plans or null>, "weeklyBenefitVolume": <STD only: total weekly benefit dollar volume for the group e.g. 36893 or null>, "lifeVolume": <life only: total benefit volume (sum of all insured benefit amounts) in dollars e.g. 1573000 or null>, "monthlyPayroll": <ltd only: monthly covered payroll (total salary × benefit %) in dollars e.g. 278917 or null> },
        "eeSpouse": { "count": <EE+Spouse count or null>,          "currentRate": <or null>, "renewalRate": <or null>, "proposedRate": <or null> },
        "eeChild":  { "count": <combined EE+Child AND EE+Child(ren) count or null>, "currentRate": <or null>, "renewalRate": <or null>, "proposedRate": <or null> },
        "family":   { "count": <Family count or null>,             "currentRate": <or null>, "renewalRate": <or null>, "proposedRate": <or null> }
      }
    }
  ]
}

IMPORTANT RULES:
- EXHAUSTIVE EXTRACTION REQUIRED: You MUST extract EVERY plan option in the document without exception. Scan the document from the very first page to the very last page. Do NOT stop after finding a partial subset of plans. For large carrier proposals containing 20, 30, 40, or 50+ plan options (such as BCBSAZ proposals, UHC multi-option rate exhibits, or large group benefit summaries), every distinct plan design must appear as a separate object in the output "plans" array. Only finish when you have captured all plans visible in the document.
- OUTPUT SIZE — CRITICAL: To keep JSON output compact, OMIT any field that has no value. Do NOT write "field": null anywhere. Simply leave the key out of the object entirely. This applies to planData fields, tier objects, and fields within tier objects.
- Extract rates as plain numbers (not strings). Example: 855.47 not "$855.47".
- For renewal documents (incumbent carrier showing current in-force rates + upcoming renewal rates): currentRate = current/in-force rate, renewalRate = renewal/proposed rate from the incumbent carrier.
- For quote documents with new/competitor plans only (a carrier proposing new coverage the group does not currently have): put the rate in proposedRate — NOT currentRate. This is critical: broker comparison exports read proposedRate for alternative columns.
- UHC plan option codes like "EO-RD", "EO-QE", "EOQE", "EOPPO", "P3000i80LX21B" etc. are PLAN NAMES — use them verbatim as planName. Do NOT split tiers into plans. Strip any leading row/line numbers from plan names (e.g. "14P1500i80LX21B" → "P1500i80LX21B", "23P3000i80LX22B" → "P3000i80LX22B").
- When both current and renewal composite rates appear side-by-side for a plan option, always capture both.
- For SBC documents (Summary of Benefits and Coverage): extract all benefit design fields (deductibles, copays, coinsurance, OOP max, Rx tiers). Rates will typically be absent on an SBC — that is expected; omit the tiers object entirely if no rates are present.
- Percentages as decimals (80% = 0.80).
- Enrollment counts: EE Only → single, EE+Spouse → eeSpouse, EE+Child AND EE+Child(ren) → both combined into eeChild, Family → family.
- If a value is not found, OMIT the field entirely — do not use null, 0, or empty string.
- Always return the "plans" array, even if only one plan is found.
- The planData "network" field is critical — always extract it if the document names a network.
- When a document lists multiple networks (e.g. BCBSAZ showing Alliance and Statewide), preserve the document's top-to-bottom order of plans.
- BCBSAZ QUOTE DOCUMENTS: BCBSAZ 51+ employer group quotes always begin with one or more "Group Rating Practices" pages — these are regulatory disclosures describing rating methodology, community rate formulas, age bands, tier factors, and legal language. SKIP THOSE PAGES ENTIRELY — they contain no plan designs or rates. The actual plan design and rate data appears AFTER those pages, typically as a plan comparison table, benefit summary grid, or rate exhibit. Look for tables/sections with columns like Plan Name, Deductible, Out-of-Pocket Maximum, Copays, Coinsurance, Rx tiers, and composite rates by tier (EE Only / EE+Spouse / EE+Children / Family). Common BCBSAZ 51+ plan name patterns: "Blue Preferred PPO [deductible]", "BlueSelect Plus HMO [deductible]", "BlueSelect HMO [deductible]", "Alliance Select HMO [deductible]", "Balanced Funding [plan]". Networks include Alliance (HMO), Statewide (PPO/HMO), National PPO. Extract each distinct plan design as a separate plan object with all four composite tiers when shown. For BCBSAZ quotes (new business or competitor proposals), rates shown are proposed rates — store them in proposedRate (NOT currentRate).

ANCILLARY COVERAGE RATE RULES (dental, vision, life, std, ltd, vol_life, vol_ci, vol_accident, vol_hospital):
- DENTAL & VISION have PER-TIER rates (like medical): extract separate rates for each tier (single, eeSpouse, eeChild, family) when the document shows them. Dental and vision renewal documents almost always list separate rates per enrollment tier — extract ALL of them into the corresponding tier objects. Also extract enrollment counts per tier when shown.
- LIFE, STD, LTD rates are COMPOSITE (one rate per enrolled employee or per-unit). Put the per-employee/per-unit rate in tiers.single only.
- For voluntary products (vol_life, vol_ci, vol_accident, vol_hospital): rates are typically age-banded or per-unit tables, not per-tier. Capture the base rate or lowest age band in tiers.single.currentRate and note the rate basis in planName if helpful.
- For dental: extract annualDeductibleIndividual, annualDeductibleFamily, annualMaximum, preventiveCoinsurance, basicCoinsurance, majorCoinsurance, orthodontiaCoinsurance, orthodontiaMaximum, rolloverBenefit, implantIncluded from planData. Also extract waitingPeriod (e.g. "None", "12 months Major") if shown.
- For vision: extract examCopay, materialsCopay, examFrequency (months as number), lensFrequency, frameFrequency, frameAllowance, contactAllowance from planData.
- For life/AD&D — SINGLE CLASS: set "benefit" to the benefit amount/formula, plus lifeMaximum, adndMaximum, guaranteedIssue, reductionSchedule. Life rates are expressed as a rate per $1,000 of benefit volume. Store the COMBINED life+AD&D rate per $1,000 in tiers.single.currentRate (and renewalRate if shown). Store the group's total benefit volume (sum of all insured benefit amounts in dollars, e.g. 1573000 for $1,573,000) in tiers.single.lifeVolume. Monthly premium formula: (lifeVolume ÷ 1,000) × rate. Example: if Life rate = 0.239 and AD&D rate = 0.024 per $1,000, store currentRate = 0.263 (combined). Do NOT store per-person rates or monthly premium dollar amounts in currentRate.
- For life/AD&D — MULTIPLE EMPLOYEE CLASSES (e.g. Management vs All Others, Executives vs Non-executives, different class schedules): do NOT create separate plan objects per class. Instead use one plan object and populate class1Label+class1Benefit+class1Maximum+class1GI for the first class and class2Label+class2Benefit+class2Maximum+class2GI for the second. Leave "benefit" null when class fields are used. Rate in tiers.single should reflect the blended combined life+AD&D rate per $1,000. Store the total benefit volume across all classes in tiers.single.lifeVolume.
- For STD: extract benefitPercentage, maximumWeeklyBenefit, eliminationAccident (accident-only days as string e.g. "0 days"), eliminationSickness (sickness-only days e.g. "7 days"), benefitDuration from planData. Do NOT use "eliminationPeriod" for STD — use the two separate fields. STD rates are typically expressed as a rate per $10 of weekly benefit (e.g. $0.430 per $10). Store the rate (e.g. 0.430) in tiers.single.currentRate/renewalRate/proposedRate and store the group's total weekly benefit dollar volume (e.g. 36893 for $36,893/week) in tiers.single.weeklyBenefitVolume. Do NOT store the monthly premium in the count field. The count field should reflect the actual number of enrolled employees (headcount), which may or may not appear in the document. Monthly premium formula: (weeklyBenefitVolume ÷ 10) × rate.
- For LTD: extract benefitPercentage, maximumMonthlyBenefit, eliminationPeriod (combined e.g. "90 days"), benefitDuration, definition from planData. LTD rates are expressed as a rate per $100 of monthly covered payroll. Store the rate (e.g. 0.349) in tiers.single.currentRate/renewalRate/proposedRate and store the group's total monthly covered payroll (e.g. 278917 for $278,917/month) in tiers.single.monthlyPayroll. Monthly premium formula: (monthlyPayroll ÷ 100) × rate. Example: (278917 ÷ 100) × 0.349 = $973.42/month. Do NOT store per-person rates or headcount-based premiums.
- For vol_life: extract eeIncrement, eeGI, eeMaximum, spouseIncrement, spouseGI, spouseMaximum, childIncrement, childGI from planData.
- For vol_ci: extract coveredIllnesses (comma-separated list), wellnessBenefit, lifetimePayout from planData.
- For vol_accident: extract coverage24hr (Yes/No), hospitalAdmission, hospitalDaily, accidentalDeath, healthScreening from planData.
- For vol_hospital: extract dailyBenefit, admissionBenefit, icuBenefit, surgeryBenefit from planData.

FUNDING TYPE DETECTION — apply to EVERY medical plan extracted:
Scan the ENTIRE document for the following signals and set planData.fundingType accordingly:

Level Funded signals (any one present → "Level Funded"):
  • The words "stop-loss", "stop loss", "specific stop loss", "aggregate stop loss", "specific deductible", "specific limit"
  • Phrases like "claims fund", "expected claims", "claims account", "run-out claims", "incurred but not reported", "IBNR"
  • "laser" used in an underwriting or stop-loss context
  • "specific attachment point", "aggregate attachment point", "maximum claims liability"
  • "level funded", "level-funded", "Level Funded Premium", "LFP"
  • Monthly rate broken into components: admin fee + claims fund + stop-loss premium
  • UHC plan codes containing "LX" (e.g. P3000i80LX21B, P1500i70LX22B) — "LX" = Level-funded eXperience
  • Footer/page codes containing "LFMPE" (Level Funded Medical PPO Experience) or "LFMHE" (Level Funded Medical HMO Experience)

Self-Funded signals (any one present and no stop-loss premium line → "Self-Funded"):
  • "administrative services only", "ASO", "self-insured", "self-funded"
  • Admin fees listed but no insurance premium

Fully Insured (default when none of the above signals appear → "Fully Insured"):
  • Explicit words "fully insured", "community rated", "state mandated rate"
  • A single blended premium per tier with no claims fund breakdown
  • DEFAULT: if no Level Funded or Self-Funded signals are found anywhere in the document, set fundingType to "Fully Insured"

Apply the same detected fundingType to ALL plans in the document unless a plan explicitly states otherwise.

PARAGON PLAN ANALYSIS DOCUMENTS:
When you see a document with "Paragon Partners" in the footer and a "Plan Analysis" header, it is a broker comparison export — not a carrier document. It has a specific structure you must handle correctly:
- Page 1 is a "Financial Summary" showing ANNUAL AGGREGATE TOTALS per coverage line (e.g. "Dental Plan 1: $5,875.92 → $6,287.28"). These are NOT per-tier rates. Do NOT use these figures as currentRate or renewalRate in any plan object.
- Subsequent pages show detailed plan sections labeled "DENTAL", "VISION", etc. Each section has a 3-column table: CURRENT (incumbent/in-force carrier), ALT 1 (first alternative), ALT 2 (second alternative). A dash (—) means no carrier was proposed for that slot.
- Multiple "DENTAL" sections (Dental Plan 1, Dental Plan 2) represent separate plan slots — extract each as its own set of plan objects with coverageType "dental".
- The ENROLLMENT & RATES table within each section contains per-tier rates broken out by Employee Only, Employee + Spouse, Employee + Child(ren), Family — map these to single/eeSpouse/eeChild/family tiers respectively.
- CURRENT column rates → currentRate AND renewalRate (both columns shown as "current rate / renewal rate" side by side in the same cell). Extract both values.
- ALT 1 / ALT 2 column rates → proposedRate only.
- If an ALT column shows "—" for all fields, skip that carrier entirely (do not create a plan object for it).
- Extract carrier name, plan type, plan name, rate guarantee, and all plan design fields (deductibles, maximums, coinsurance, etc.) from the CARRIER INFO and PLAN DESIGN rows of each section.
- VISION sections follow the same pattern: extract Delta Dental, Unum, or whichever carriers appear in the CURRENT/ALT columns.
- You MUST scan every page and extract every section. Do NOT stop after the first DENTAL section — continue through Dental Plan 2, Dental Plan 3, VISION, and any other coverage lines present.`;

// ── AI document parsing ──────────────────────────────────────────────────────

// Build the message content array for Claude — shared by batch and streaming callers.
function buildParseContent(
  base64Data: string,
  mimeType: string,
  coverageHint: string,
  fileName: string,
  extractedText?: string | null
): Anthropic.MessageParam["content"] {
  // Include the filename in the prompt — it often encodes the carrier name (e.g. "UHC_Renewal_8.1.26_...")
  // and gives Claude a strong prior signal to resolve ambiguity when competitor plans appear in the same document.
  const fileContext = fileName ? ` The document file name is: "${fileName}". Use this as a strong signal for the incumbent carrier when the document contains rates from multiple carriers.` : "";
  const userPrompt = coverageHint
    ? `This appears to be a ${coverageHint} coverage document. Extract all available plan design and rate information.${fileContext}`
    : `Extract all available plan design and rate information from this insurance carrier document.${fileContext}`;

  // Use pre-extracted text when available — dramatically reduces input tokens
  // vs. sending raw PDF binary through vision processing.
  // Large proposals can exceed Claude's 200K token limit.
  // Truncate to ~600K chars (~170K tokens) keeping the front of the document.
  //
  // EXCEPTION: Paragon Plan Analysis exports have a complex multi-column layout
  // (Current / Alt 1 / Alt 2) that pdf-parse extracts in a confusing order,
  // causing the AI to misread annual summary totals as per-tier rates and miss
  // entire sections (Dental Plan 2, Vision, etc.). Force vision/binary mode for
  // these documents so Claude reads the actual visual layout instead.
  const isParagonExport = extractedText != null &&
    extractedText.includes("Paragon Partners") &&
    extractedText.includes("Plan Analysis");
  if (isParagonExport) {
    console.log(`[parse-document] detected Paragon Plan Analysis export — forcing vision/binary mode for ${fileName}`);
  }

  const TEXT_CHAR_LIMIT = 600_000;
  if (extractedText && !isParagonExport && mimeType === "application/pdf") {
    let docText = extractedText;
    if (docText.length > TEXT_CHAR_LIMIT) {
      console.log(`[parse-document] truncating ${docText.length} chars → ${TEXT_CHAR_LIMIT} chars for ${fileName}`);
      docText = docText.slice(0, TEXT_CHAR_LIMIT) + "\n\n[… remainder of document truncated — extract plan data from the content above …]";
    }
    console.log(`[parse-document] text mode — ${docText.length} chars extracted from ${fileName}`);
    return [{ type: "text", text: `${userPrompt}\n\n--- DOCUMENT TEXT ---\n${docText}` }];
  } else if (mimeType === "application/pdf") {
    console.log(`[parse-document] vision mode (PDF binary) — ${fileName}`);
    return [
      { type: "document", source: { type: "base64", media_type: "application/pdf", data: base64Data } } as any,
      { type: "text", text: userPrompt },
    ];
  } else {
    return [
      { type: "image", source: { type: "base64", media_type: mimeType as any, data: base64Data } },
      { type: "text", text: userPrompt },
    ];
  }
}

// Parse the raw AI text response into a clean plans array.
// Shared by batch and streaming callers.
function parsePlansFromAiText(text: string, stopReason: string | null | undefined, fileName: string): any[] {
  console.log("[parse-document] stop_reason:", stopReason, "| raw length:", text.length);
  console.log("[parse-document] raw AI text:", text.slice(0, 3000));

  let plans: any[] = [];
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      if (Array.isArray(parsed.plans)) plans = parsed.plans;
      else if (parsed.carrier || parsed.coverageType) plans = [parsed];
    } catch {
      if (stopReason === "max_tokens") {
        console.warn("[parse-document] Truncated response — salvaging complete plan objects");
        const raw = jsonMatch[0];
        const plansArrayIdx = raw.indexOf('"plans"');
        if (plansArrayIdx !== -1) {
          let depth = 0;
          let objStart = -1;
          for (let i = plansArrayIdx; i < raw.length; i++) {
            const ch = raw[i];
            if (ch === "{") {
              if (depth === 0) objStart = i;
              depth++;
            } else if (ch === "}") {
              depth--;
              if (depth === 0 && objStart !== -1) {
                try {
                  const obj = JSON.parse(raw.slice(objStart, i + 1));
                  if (obj.carrier || obj.planName || obj.coverageType) plans.push(obj);
                } catch { /* skip malformed */ }
                objStart = -1;
              }
            }
          }
        }
        console.log("[parse-document] salvaged plans:", plans.length);
      }
    }
  }

  for (const p of plans) {
    if (p.planName && /^\d+[A-Z]/.test(p.planName)) {
      p.planName = p.planName.replace(/^\d+/, "");
    }
  }

  // Merge standalone AD&D life plans into their paired Basic Life plan.
  // Carriers sometimes quote Life and AD&D as separate line items; we combine
  // them into a single plan whose tier rates are the sum.
  const isAdndOnly = (p: any): boolean => {
    const name = `${p.planName ?? ""} ${p.planType ?? ""}`.toLowerCase();
    return (
      (name.includes("ad&d") ||
        name.includes("accidental death") ||
        name.includes("dismemberment")) &&
      !name.includes("term life") &&
      !name.includes("group life") &&
      !name.includes("basic life")
    );
  };

  const lifePlans: any[] = plans.filter((p: any) => p.coverageType === "life");
  if (lifePlans.length > 1) {
    const adndPlans = lifePlans.filter(isAdndOnly);
    const primaryLifePlans = lifePlans.filter((p: any) => !isAdndOnly(p));

    if (adndPlans.length > 0 && primaryLifePlans.length > 0) {
      const addNum = (a: any, b: any): number | null => {
        const fa = parseFloat(String(a ?? 0)) || 0;
        const fb = parseFloat(String(b ?? 0)) || 0;
        const total = parseFloat((fa + fb).toFixed(5));
        return total > 0 ? total : null;
      };

      for (const adnd of adndPlans) {
        const primary = primaryLifePlans[0];
        const merged: Record<string, any> = { ...(primary.tiers ?? {}) };
        for (const [tk, td] of Object.entries(adnd.tiers ?? {})) {
          if (!merged[tk]) merged[tk] = {};
          const base: any = merged[tk];
          const a: any = td;
          if (a.currentRate != null) base.currentRate = addNum(base.currentRate, a.currentRate);
          if (a.renewalRate != null) base.renewalRate = addNum(base.renewalRate, a.renewalRate);
          if (a.proposedRate != null) base.proposedRate = addNum(base.proposedRate, a.proposedRate);
        }
        primary.tiers = merged;
      }
      plans = plans.filter((p: any) => !adndPlans.includes(p));
      console.log(
        "[parse-document] merged",
        adndPlans.length,
        "AD&D plan(s) into Life — plans now:",
        plans.length
      );
    }
  }

  console.log("[parse-document] plans extracted:", plans.length);
  return plans;
}

async function runDocumentParsing(
  base64Data: string,
  mimeType: string,
  coverageHint: string,
  fileName: string,
  extractedText?: string | null
) {
  const anthropic = getAnthropicClient();
  const content = buildParseContent(base64Data, mimeType, coverageHint, fileName, extractedText);
  const message = await anthropic.messages.create({
    model: "claude-haiku-4-5",
    max_tokens: 8192,
    system: AI_SYSTEM_PROMPT,
    messages: [{ role: "user", content }],
  });
  const text = message.content.find((b) => b.type === "text")?.text ?? "{}";
  const plans = parsePlansFromAiText(text, message.stop_reason, fileName);
  return { success: true, plans, fileName };
}

// ── Public service API ───────────────────────────────────────────────────────

export const quoteService = {
  listAnalyses(userId: string) {
    return quoteAnalysisRepository.findAll(userId);
  },

  async createAnalysis(
    userId: string,
    orgId: string | null,
    data: {
      groupId: number;
      groupName: string;
      title: string;
      effectiveDate?: string;
      coverageTypes?: string[];
      brokerName?: string;
      brokerageName?: string;
      analystName?: string;
      noCurrentCarrier?: boolean;
    }
  ) {
    return quoteAnalysisRepository.create({
      ...data,
      coverageTypes: data.coverageTypes ?? [],
      brokerUserId: userId,
      orgId: orgId ?? null,
      status: "draft",
      brokerName: data.brokerName || null,
      brokerageName: data.brokerageName || null,
      analystName: data.analystName || null,
      noCurrentCarrier: data.noCurrentCarrier ?? false,
    } as any);
  },

  async getAnalysis(id: number, userId: string) {
    const analysis = await quoteAnalysisRepository.findById(id, userId);
    if (!analysis) return null;
    const plans = await quotePlanRepository.findAllByAnalysis(id, userId);
    return { ...analysis, plans: plans.map(serializePlan) };
  },

  async updateAnalysis(
    id: number,
    userId: string,
    data: {
      title?: string;
      effectiveDate?: string;
      coverageTypes?: string[];
      status?: string;
      brokerName?: string;
      brokerageName?: string;
      analystName?: string;
      noCurrentCarrier?: boolean;
    }
  ) {
    return quoteAnalysisRepository.update(id, userId, data as any);
  },

  async deleteAnalysis(id: number, userId: string) {
    await quotePlanRepository.deleteAllByAnalysis(id, userId);
    await quoteAnalysisRepository.delete(id, userId);
  },

  async createPlan(
    quoteAnalysisId: number,
    userId: string,
    orgId: string | null,
    data: {
      role: string;
      coverageType: string;
      planNumber?: number;
      carrier: string;
      planType?: string;
      planData?: Record<string, unknown>;
      tiers?: Record<string, any>;
      rateGuarantee?: string;
      sourceDocumentName?: string;
    }
  ) {
    const premiums = computePremiums(data.tiers ?? {});
    const row = await quotePlanRepository.create({
      quoteAnalysisId,
      role: data.role,
      coverageType: data.coverageType,
      planNumber: data.planNumber ?? 1,
      carrier: data.carrier,
      planType: data.planType,
      planData: data.planData ?? {},
      tiers: data.tiers ?? {},
      rateGuarantee: data.rateGuarantee,
      sourceDocumentName: data.sourceDocumentName,
      brokerUserId: userId,
      orgId: orgId ?? null,
      ...premiums,
    } as any);

    benchmarkService.recordBenchmark({
      id: row.id,
      quoteAnalysisId,
      carrier: data.carrier,
      coverageType: data.coverageType,
      planType: data.planType ?? null,
      planData: data.planData ?? {},
      tiers: data.tiers ?? {},
      brokerUserId: userId,
      role: data.role,
    }).catch(() => {});

    return serializePlan(row);
  },

  async updatePlan(
    planId: number,
    userId: string,
    data: {
      carrier?: string;
      planType?: string;
      planData?: Record<string, unknown>;
      tiers?: Record<string, any>;
      rateGuarantee?: string;
      role?: string;
      coverageType?: string;
      planNumber?: number;
    }
  ) {
    const premiums = computePremiums(data.tiers ?? {});
    const row = await quotePlanRepository.update(planId, userId, {
      ...data,
      planNumber: data.planNumber ?? 1,
      ...premiums,
    } as any);
    if (!row) return null;

    benchmarkService.recordBenchmark({
      id: row.id,
      quoteAnalysisId: row.quoteAnalysisId,
      carrier: row.carrier,
      coverageType: row.coverageType,
      planType: row.planType ?? null,
      planData: (row.planData as Record<string, unknown>) ?? {},
      tiers: (row.tiers as any) ?? {},
      brokerUserId: userId,
      role: row.role,
    }).catch(() => {});

    return serializePlan(row);
  },

  async deletePlan(planId: number, userId: string) {
    return quotePlanRepository.delete(planId, userId);
  },

  async generateRecommendation(analysisId: number, userId: string) {
    const analysis = await quoteAnalysisRepository.findById(analysisId, userId);
    if (!analysis) return null;
    const plans = await quotePlanRepository.findAllByAnalysis(analysisId, userId);
    if (!plans.length) return null;

    const coverageGroups: Record<string, any[]> = {};
    for (const p of plans) {
      const ct = p.coverageType;
      if (!coverageGroups[ct]) coverageGroups[ct] = [];
      coverageGroups[ct].push({
        role: p.role,
        carrier: p.carrier,
        planType: p.planType,
        planData: p.planData,
        tiers: p.tiers,
        rateGuarantee: p.rateGuarantee,
        monthlyPremiumCurrent: toFloat(p.monthlyPremiumCurrent),
        monthlyPremiumRenewal: toFloat(p.monthlyPremiumRenewal),
        monthlyPremiumProposed: toFloat(p.monthlyPremiumProposed),
        annualPremiumCurrent: toFloat(p.annualPremiumCurrent),
        annualPremiumRenewal: toFloat(p.annualPremiumRenewal),
        annualPremiumProposed: toFloat(p.annualPremiumProposed),
      });
    }

    const planSummary = JSON.stringify(coverageGroups, null, 2);

    const systemPrompt = `You are an expert employee benefits consultant advising an insurance broker. You are reviewing a benefits analysis for a group called "${analysis.groupName}" with an effective date of "${analysis.effectiveDate ?? "N/A"}".

Your job is to provide a clear, actionable recommendation for EACH line of coverage based on the plan data provided.

For each coverage type, evaluate:
1. COST: Compare renewal rates vs alternative options. Calculate savings (monthly and annual).
2. BENEFITS: Note any meaningful differences in plan design (deductibles, copays, OOP maximums, coinsurance, etc.).
3. NETWORK: Flag any network changes or disruptions (PPO→HMO, different carrier, etc.).
4. RATE GUARANTEE: Prefer longer rate guarantees when costs are similar.
5. OVERALL: Make a clear recommendation — stay with current/renewal or switch to a specific alternative.

Be specific with dollar amounts and percentages. Speak directly to the broker as a peer.

Return ONLY valid JSON matching this schema:
{
  "coverages": {
    "<coverageType>": {
      "recommendation": "<current|alternative1|alternative2|...|renewal>",
      "recommendedCarrier": "<carrier name>",
      "recommendedPlan": "<plan type or name>",
      "headline": "<one-line summary, e.g. 'Switch to Alt 1 — saves $2,400/yr with comparable benefits'>",
      "monthlySavings": <number or null>,
      "annualSavings": <number or null>,
      "rationale": "<2-4 sentence explanation of why this is the best option>",
      "considerations": ["<risk or caveat 1>", "<risk or caveat 2>"]
    }
  },
  "overallSummary": "<2-3 sentence executive summary across ALL lines of coverage>",
  "totalMonthlySavings": <number or null>,
  "totalAnnualSavings": <number or null>
}`;

    const client = getAnthropicClient();
    const response = await client.messages.create({
      model: "claude-sonnet-4-5",
      max_tokens: 8000,
      system: systemPrompt,
      messages: [
        {
          role: "user",
          content: `Here is the plan data for all coverage lines:\n\n${planSummary}\n\nPlease analyze and provide your recommendation.`,
        },
      ],
    });

    const text = response.content
      .filter((b: any) => b.type === "text")
      .map((b: any) => b.text)
      .join("");

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("AI did not return valid JSON");

    const raw = JSON.parse(jsonMatch[0]);

    const coverages: Record<string, any> = {};
    if (raw.coverages && typeof raw.coverages === "object") {
      for (const [ct, rec] of Object.entries(raw.coverages as Record<string, any>)) {
        coverages[ct] = {
          recommendation: String(rec?.recommendation ?? ""),
          recommendedCarrier: String(rec?.recommendedCarrier ?? ""),
          recommendedPlan: String(rec?.recommendedPlan ?? ""),
          headline: String(rec?.headline ?? ""),
          monthlySavings: typeof rec?.monthlySavings === "number" ? rec.monthlySavings : null,
          annualSavings: typeof rec?.annualSavings === "number" ? rec.annualSavings : null,
          rationale: String(rec?.rationale ?? ""),
          considerations: Array.isArray(rec?.considerations) ? rec.considerations.map(String) : [],
        };
      }
    }

    const recommendation = {
      coverages,
      overallSummary: String(raw.overallSummary ?? ""),
      totalMonthlySavings: typeof raw.totalMonthlySavings === "number" ? raw.totalMonthlySavings : null,
      totalAnnualSavings: typeof raw.totalAnnualSavings === "number" ? raw.totalAnnualSavings : null,
      generatedAt: new Date().toISOString(),
    };

    await quoteAnalysisRepository.update(analysisId, userId, {
      aiRecommendation: recommendation,
    } as any);

    return recommendation;
  },

  async getRecommendation(analysisId: number, userId: string) {
    const analysis = await quoteAnalysisRepository.findById(analysisId, userId);
    if (!analysis) return null;
    return (analysis as any).aiRecommendation ?? null;
  },

  async parseDocumentFile(
    fileBuffer: Buffer,
    mimeType: string,
    originalName: string,
    coverageHint: string
  ) {
    const base64Data = fileBuffer.toString("base64");
    // Attempt text extraction for PDFs to reduce input tokens and speed up parsing.
    // Falls back to PDF binary vision if text is too sparse (e.g. scanned documents).
    const extractedText = mimeType === "application/pdf"
      ? await extractPdfText(fileBuffer)
      : null;
    return runDocumentParsing(base64Data, mimeType, coverageHint, originalName, extractedText);
  },

  async parseDocumentFileStream(
    fileBuffer: Buffer,
    mimeType: string,
    originalName: string,
    coverageHint: string,
    onProgress: (planCount: number) => void
  ) {
    const base64Data = fileBuffer.toString("base64");
    const extractedText = mimeType === "application/pdf"
      ? await extractPdfText(fileBuffer)
      : null;
    const content = buildParseContent(base64Data, mimeType, coverageHint, originalName, extractedText);
    const anthropic = getAnthropicClient();
    let textBuffer = "";
    const stream = anthropic.messages.stream({
      model: "claude-haiku-4-5",
      max_tokens: 8192,
      system: AI_SYSTEM_PROMPT,
      messages: [{ role: "user", content }],
    });
    for await (const chunk of stream) {
      if (chunk.type === "content_block_delta" && chunk.delta.type === "text_delta") {
        textBuffer += chunk.delta.text;
        const planCount = (textBuffer.match(/"coverageType"\s*:/g) ?? []).length;
        onProgress(planCount);
      }
    }
    const finalMsg = await stream.finalMessage();
    const plans = parsePlansFromAiText(textBuffer, finalMsg.stop_reason, originalName);
    console.log("[parse-document-stream] plans extracted:", plans.length);
    return { success: true, plans, fileName: originalName };
  },

  async parseDocumentUrl(url: string, coverageHint: string) {
    const fetchRes = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; ParagonBot/1.0)" },
    });
    if (!fetchRes.ok) {
      throw new Error(`Could not fetch document: ${fetchRes.status} ${fetchRes.statusText}`);
    }
    const contentType = fetchRes.headers.get("content-type") ?? "application/pdf";
    const mimeType = contentType.includes("pdf") ? "application/pdf" : "application/pdf";
    const buffer = await fetchRes.arrayBuffer();
    const base64Data = Buffer.from(buffer).toString("base64");
    const fileName = url.split("/").pop()?.split("?")[0] ?? "document.pdf";
    return runDocumentParsing(base64Data, mimeType, coverageHint, fileName);
  },
};
