import Anthropic from "@anthropic-ai/sdk";
import ExcelJS from "exceljs";
import { Readable } from "stream";
import { findingService } from "./findingService";

function getAnthropicClient() {
  return new Anthropic({
    apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY,
    baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
  });
}

function getCellText(cell: ExcelJS.Cell): string {
  const v = cell.value;
  if (v === null || v === undefined) return "";
  if (typeof v !== "object") return String(v).trim();
  if ("result" in (v as any)) return String((v as ExcelJS.CellFormulaValue).result ?? "").trim();
  if ("richText" in (v as any)) return (v as ExcelJS.CellRichTextValue).richText.map((r) => r.text).join("").trim();
  if ("text" in (v as any)) return String((v as any).text ?? "").trim();
  return "";
}

async function parseCensus(buffer: Buffer, originalname: string): Promise<string> {
  const isCSV = originalname.toLowerCase().endsWith(".csv");
  const wb = new ExcelJS.Workbook();

  if (isCSV) {
    await wb.csv.read(Readable.from(buffer));
  } else {
    await wb.xlsx.load(buffer);
  }

  const sheet = wb.worksheets[0];
  if (!sheet) return "No data found in census file.";

  const rows: string[][] = [];
  sheet.eachRow({ includeEmpty: true }, (row) => {
    const rowArr: string[] = [];
    const maxCol = Math.max(row.cellCount, 1);
    for (let c = 1; c <= maxCol; c++) {
      rowArr.push(getCellText(row.getCell(c)));
    }
    rows.push(rowArr);
  });

  if (rows.length === 0) return "No data found in census file.";

  const headers = rows[0];
  const dataRows = rows.slice(1).filter((r) => r.some((c) => c !== ""));

  const formatted = dataRows.map((row) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = row[i] ?? "";
    });
    return obj;
  });

  return JSON.stringify(formatted, null, 2);
}

const TIER_LINES = new Set(["medical", "dental", "vision"]);
const VOLUME_LINES = new Set(["basic_life", "vol_life", "std", "ltd"]);
const VOLUNTARY_LINES = new Set(["accident", "critical_illness", "hospital"]);

const LINE_LABEL: Record<string, string> = {
  medical: "Medical",
  dental: "Dental",
  vision: "Vision",
  basic_life: "Basic Group Life / AD&D",
  vol_life: "Voluntary Life",
  std: "Short-Term Disability",
  ltd: "Long-Term Disability",
  accident: "Accident",
  critical_illness: "Critical Illness",
  hospital: "Hospital Indemnity",
  other: "Other Ancillary",
};

const COMMON_PREAMBLE = `You are an expert employee-benefits billing auditor at a General Agency (GA). Your job is to cross-reference a membership census (the broker's eligibility roster) against a carrier invoice (what the carrier is actually billing), and identify every ACTIONABLE discrepancy — in BOTH directions.

IMPORTANT NOTES ABOUT SOURCE DATA:
- The census is an eligibility/enrollment roster. It typically contains: member name, relationship, enrollment/termination dates, and sometimes plan name.
- The invoice is the carrier's billing statement with billed members and amounts. Invoices typically include adjustment columns: ADD (retro additions, positive), TRM (retro terminations, usually negative credits), and current-period charges.
- For the "amount" field in your findings, use the billed amount from the INVOICE if visible. If you cannot determine the dollar impact, return null — never guess.

DO NOT FLAG (these are NOT findings — skip them entirely):
1. **Self-resolving terminations.** A member appears on the invoice ONLY as retroactive termination credits (TRM lines, negative dollars) AND is absent or termed in the census. The carrier has already corrected itself and credited the client. No broker action is needed.
2. **Negative net adjustments.** Any line item where the member's net for the period is zero or negative (carrier owes the client) AND the census agrees the member is not active. This is the carrier doing the right thing.
3. **Routine pickups/terms already in flight.** A member with current-period charges PLUS an offsetting TRM credit on the same invoice — the carrier is reconciling. Only flag if the NET current charge is positive after the credit.
4. **Pending new hires.** Census shows a new hire whose effective date is later than the invoice billing period. Not yet billable.
5. **Cosmetic data differences.** Middle initials, name capitalization, formatting of SSN/DOB, abbreviated vs. full first names. Not findings.

SEVERITY CALIBRATION (apply strictly):
- **critical** = the client is being overbilled RIGHT NOW for the current period (positive net charge for a member who should not be billed, or billed at a higher tier/volume than enrolled). Real dollars to recover this cycle. **ALSO CRITICAL: Plan code mismatch between census and invoice** — even if the rate happens to match and there is no current dollar impact, a member billed under the wrong plan code is a claims-time disaster (denied claims, wrong network, wrong copays, member liability). Always flag plan-code mismatches as critical regardless of dollar amount.
- **warning** = needs verification but no confirmed current-period overbilling. Examples: missing-from-invoice (potential under-billing / claims risk), tier or volume that looks off but may be explainable, dependent age-out approaching, retro adjustment that looks correct but worth confirming.
- **info** = informational only, no action required (e.g., new hire pending, expected pro-rated charge, dependent newly added).

The goal: zero false positives. If the carrier has already self-corrected, stay silent. Only surface what the broker actually needs to act on.`;

const TIER_PROMPT = `${COMMON_PREAMBLE}

This is a TIER-BASED line ({{LINE_LABEL}}). The census and invoice are organized by coverage tier: EE Only, EE+Spouse, EE+Child(ren), EE+Family.

BOTH DIRECTIONS TO CHECK:
Direction 1 — Invoice vs Census (overbilling risk):
- Termed member billed: On the invoice but terminated or absent from the census.
- Dependent past eligibility: A dependent aged out or whose qualifying event has ended, still billed.
- Wrong coverage tier billed: Invoice shows a higher/different tier than the census enrollment.
- Duplicate billing: Same subscriber or dependent appears more than once on the invoice.
- Phantom member: Appears on invoice but is completely unknown in the census.

Direction 2 — Census vs Invoice (under-billing / missing enrollment):
- Missing from invoice: Active member in census with current enrollment and no termination, not found on invoice.
- Tier billed lower than enrolled: Census shows Family but invoice shows EE+Spouse.
- Dependent not added: Census lists a dependent but the subscriber is billed at a lower tier.

Return a JSON array of findings ONLY — no explanatory text. Each finding must have:
{ "memberName": string, "issueType": string, "severity": "critical"|"warning"|"info", "description": string, "amount": number | null }

If no discrepancies are found, return an empty array: []`;

const VOLUME_PROMPT = `${COMMON_PREAMBLE}

This is a VOLUME-BASED line ({{LINE_LABEL}}). Coverage is billed per $1,000 of volume or as a percentage of payroll/salary, NOT by tier. The census typically lists: member name, annual salary or elected coverage amount, coverage class (hourly/salary/executive), and effective date. The invoice lists billed volume per member and the premium rate applied.

BOTH DIRECTIONS TO CHECK:
Direction 1 — Invoice vs Census (overbilling risk):
- Termed member billed: Terminated in census, still billed.
- Wrong volume billed: Invoice shows higher volume than census-derived amount (salary × multiple, capped at max benefit, rounded to next $1,000).
- Rate mismatch: Rate per $1,000 on invoice doesn't match the contractual rate for this class/age band.
- Age-band misclassification (for age-rated products): Member billed in wrong age band per their DOB.
- Duplicate billing.

Direction 2 — Census vs Invoice (under-billing / missing enrollment):
- Missing from invoice: Active enrolled member not billed.
- Volume billed lower than elected: Census shows $200K coverage but invoice shows $100K.
- Class mismatch: Member should be billed as a different class (hourly vs salary vs executive).

Return a JSON array of findings ONLY — no explanatory text. Each finding must have:
{ "memberName": string, "issueType": string, "severity": "critical"|"warning"|"info", "description": string, "amount": number | null }

If no discrepancies are found, return an empty array: []`;

const VOLUNTARY_PROMPT = `${COMMON_PREAMBLE}

This is a VOLUNTARY line ({{LINE_LABEL}}). Coverage is employee-elected with tiered or per-unit pricing. Census lists: member name, elected coverage / plan choice, tier, effective date. Invoice lists billed elections and amounts.

BOTH DIRECTIONS TO CHECK:
Direction 1 — Invoice vs Census (overbilling risk):
- Termed member billed.
- Wrong plan level billed (low vs high plan, enhanced vs standard).
- Wrong tier billed vs elected tier.
- Dependent coverage billed but not elected in census.
- Duplicate billing.

Direction 2 — Census vs Invoice (under-billing / missing enrollment):
- Missing from invoice: Elected in census, not on invoice.
- Wrong tier billed lower than elected.
- Dependent coverage elected but billed as employee-only.

Return a JSON array of findings ONLY — no explanatory text. Each finding must have:
{ "memberName": string, "issueType": string, "severity": "critical"|"warning"|"info", "description": string, "amount": number | null }

If no discrepancies are found, return an empty array: []`;

function getSystemPrompt(lineOfCoverage: string | null): string {
  const line = lineOfCoverage ?? "medical";
  const label = LINE_LABEL[line] ?? "benefits";
  const template = VOLUME_LINES.has(line)
    ? VOLUME_PROMPT
    : VOLUNTARY_LINES.has(line)
      ? VOLUNTARY_PROMPT
      : TIER_PROMPT;
  return template.replace(/\{\{LINE_LABEL\}\}/g, label);
}

export async function runAuditAnalysis(
  auditId: number,
  userId: string,
  censusBuffer: Buffer,
  censusFilename: string,
  invoiceBuffer: Buffer,
  lineOfCoverage: string | null = null,
): Promise<{ findings: any[]; count: number }> {
  const anthropic = getAnthropicClient();

  const censusText = await parseCensus(censusBuffer, censusFilename);
  const invoiceBase64 = invoiceBuffer.toString("base64");

  const lineLabel = lineOfCoverage ? LINE_LABEL[lineOfCoverage] ?? lineOfCoverage : "benefits";
  const userPrompt = `Line of coverage: ${lineLabel}

Below is the membership census (JSON format extracted from the uploaded file):

<census>
${censusText}
</census>

And the carrier invoice PDF is attached. Please cross-reference both documents for the ${lineLabel} line and return the discrepancies as a JSON array.`;

  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-5",
    max_tokens: 8000,
    system: getSystemPrompt(lineOfCoverage),
    messages: [
      {
        role: "user",
        content: [
          {
            type: "document",
            source: { type: "base64", media_type: "application/pdf", data: invoiceBase64 },
          } as any,
          { type: "text", text: userPrompt },
        ],
      },
    ],
  });

  const raw = message.content.find((b) => b.type === "text")?.text ?? "[]";
  console.log(`[audit-analysis] auditId=${auditId} line=${lineOfCoverage} raw len=${raw.length}`);
  console.log("[audit-analysis] raw AI response (first 1500):", raw.slice(0, 1500));

  let aiFindings: any[] = [];
  const arrayMatch = raw.match(/\[[\s\S]*\]/);
  if (arrayMatch) {
    try {
      aiFindings = JSON.parse(arrayMatch[0]);
    } catch (e) {
      console.error(`[audit-analysis] JSON parse error on auditId=${auditId}:`, e);
      console.error("[audit-analysis] matched JSON head:", arrayMatch[0].slice(0, 500));
    }
  } else {
    console.warn(`[audit-analysis] no JSON array found in response for auditId=${auditId}`);
  }

  if (!Array.isArray(aiFindings)) aiFindings = [];
  console.log(`[audit-analysis] auditId=${auditId} parsed ${aiFindings.length} findings from AI`);

  const created: any[] = [];
  for (const f of aiFindings) {
    try {
      const finding = await findingService.createFinding(auditId, userId, {
        memberName: String(f.memberName ?? "Unknown"),
        issueType: String(f.issueType ?? "Other"),
        severity: ["critical", "warning", "info"].includes(f.severity) ? f.severity : "warning",
        description: String(f.description ?? ""),
        amount: typeof f.amount === "number" ? f.amount : null,
      });
      if (finding) {
        created.push(finding);
      } else {
        console.warn(`[audit-analysis] createFinding returned null for auditId=${auditId} (audit not found for tenant ${userId})`);
      }
    } catch (err) {
      console.error(`[audit-analysis] createFinding threw for auditId=${auditId}:`, err);
    }
  }

  console.log(`[audit-analysis] auditId=${auditId} saved ${created.length}/${aiFindings.length} findings`);
  return { findings: created, count: created.length };
}
