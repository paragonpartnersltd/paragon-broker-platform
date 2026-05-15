import ExcelJS from "exceljs";

// ── Ancillary Analysis format (Pinnacle Peak / HRIS-style workbooks) ─────────
// Detects sheets named Life, STD, LTD and extracts carrier, volume, and rates.

export interface AncillaryPlan {
  coverageType: "life" | "std" | "ltd";
  carrier: string;
  planName: string;
  rateGuarantee: string;
  isCurrentRenewal: boolean;
  tiers: {
    single: {
      count: string;
      currentRate: string;
      renewalRate: string;
      proposedRate: string;
      lifeVolume?: string;
      weeklyBenefitVolume?: string;
      monthlyPayroll?: string;
    };
  };
  planData: Record<string, string>;
}

export interface AncillaryImportResult {
  plans: AncillaryPlan[];
  isAncillaryFormat: boolean;
}

const ANCILLARY_SHEET_MAP: Record<string, "life" | "std" | "ltd"> = {
  life: "life",
  "basic life": "life",
  "life ad&d": "life",
  "life add": "life",
  std: "std",
  "short term disability": "std",
  ltd: "ltd",
  "long term disability": "ltd",
};

function numOrEmpty(v: unknown): string {
  if (v == null || v === "" || v === 0) return "";
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? String(n) : "";
}

function strVal(v: unknown): string {
  if (v == null) return "";
  return String(v).trim();
}

function parseAncillarySheet(
  rows: any[][],
  covType: "life" | "std" | "ltd"
): AncillaryPlan[] {
  const plans: AncillaryPlan[] = [];

  // Scan all rows to build a label→rowIndex map (col 0 matches) and
  // a list of block-header columns (where "Current & Renewal" / "Alternative #N" appears)
  const labelRow: Record<string, number> = {};
  for (let r = 0; r < rows.length; r++) {
    const label = strVal(rows[r][0]).toLowerCase();
    if (label && !labelRow[label]) labelRow[label] = r;
  }

  // Also track repeated blocks (same sheet may have 2 tables stacked vertically)
  // Each "table" starts at a row whose col-2 or col-11 is "Current & Renewal"
  const tableSections: number[] = [];
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let c = 0; c < row.length; c++) {
      if (strVal(row[c]) === "Current & Renewal") {
        tableSections.push(r);
        break;
      }
    }
  }
  if (tableSections.length === 0) return plans;

  for (const tableStart of tableSections) {
    const headerRow = rows[tableStart]; // row with "Current & Renewal", "Alternative #N"
    // Find all block starting columns
    const blocks: { col: number; label: string; isCR: boolean }[] = [];
    for (let c = 0; c < headerRow.length; c++) {
      const v = strVal(headerRow[c]);
      if (v === "Current & Renewal") {
        blocks.push({ col: c, label: "Current & Renewal", isCR: true });
      } else if (/^Alternative\s*#\d+$/i.test(v)) {
        blocks.push({ col: c, label: v, isCR: false });
      }
    }
    if (blocks.length === 0) continue;

    // The table ends either at the start of the next table section or at the end of rows
    const nextSectionStart = tableSections.find(r => r > tableStart) ?? rows.length;
    const tableRows = rows.slice(tableStart, nextSectionStart);

    // Build label→rowIndex within this table section
    const tblLabel: Record<string, number> = {};
    for (let r = 0; r < tableRows.length; r++) {
      const label = strVal(tableRows[r][0]).toLowerCase().replace(/\s+/g, " ").trim();
      if (label && !tblLabel[label]) tblLabel[label] = r;
    }

    // Helper: get a value from tableRows at (row, col)
    const get = (rowLabel: string, col: number): unknown => {
      const r = tblLabel[rowLabel];
      if (r == null) return "";
      return tableRows[r][col] ?? "";
    };

    // Find the rate-header row to figure out current/renewal/proposed columns
    // Look for a row whose columns contain "Current Rates" and "Renewal Rates"
    let curCol = blocks[0].col;      // default: current at block col
    let renCol = blocks[0].col + 4;  // default: renewal 4 cols later
    for (let r = 0; r < tableRows.length; r++) {
      const row = tableRows[r];
      if (strVal(row[blocks[0].col]) === "Current Rates") {
        curCol = blocks[0].col;
        // Find renewal col
        for (let c = curCol + 1; c < row.length; c++) {
          if (strVal(row[c]) === "Renewal Rates") { renCol = c; break; }
        }
        break;
      }
    }

    for (const block of blocks) {
      const propCol = block.col; // For alternatives, proposed rate is at the block column

      // Carrier name: row after the header row (tableStart+1 in absolute, row 1 in tableRows)
      const carrierRow = tableRows[1] ?? [];
      const carrier = strVal(carrierRow[block.col]) || "Unknown";

      // Rate guarantee
      const rgRow = tblLabel["rate guarantee"];
      const rateGuarantee = rgRow != null ? strVal(tableRows[rgRow][block.col]) : "";

      // Volume / payroll
      let lifeVolume = "";
      let weeklyBenefitVolume = "";
      let monthlyPayroll = "";

      if (covType === "life") {
        const vr = tblLabel["life volume"];
        if (vr != null) lifeVolume = numOrEmpty(tableRows[vr][block.isCR ? curCol : propCol]);
      } else if (covType === "std") {
        const vr = tblLabel["estimated std volume"];
        if (vr != null) weeklyBenefitVolume = numOrEmpty(tableRows[vr][block.isCR ? curCol : propCol]);
      } else if (covType === "ltd") {
        const vr = tblLabel["monthly covered payroll"];
        if (vr != null) monthlyPayroll = numOrEmpty(tableRows[vr][block.isCR ? curCol : propCol]);
      }

      // Rates
      let currentRate = "";
      let renewalRate = "";
      let proposedRate = "";

      if (covType === "life") {
        const lr = tblLabel["life rate per $1,000"] ?? tblLabel["life rate per $1000"] ?? tblLabel["life rate"];
        const ar = tblLabel["ad&d rate per $1,000"] ?? tblLabel["ad&d rate per $1000"] ?? tblLabel["ad&d rate"];
        if (lr != null) {
          const lifeR = parseFloat(String(tableRows[lr][curCol])) || 0;
          const renewR = parseFloat(String(tableRows[lr][renCol])) || lifeR;
          const adndR = ar != null ? (parseFloat(String(tableRows[ar][curCol])) || 0) : 0;
          const adndRenR = ar != null ? (parseFloat(String(tableRows[ar][renCol])) || adndR) : 0;
          if (block.isCR) {
            currentRate = lifeR + adndR > 0 ? String(+(lifeR + adndR).toFixed(6)) : "";
            renewalRate = renewR + adndRenR > 0 ? String(+(renewR + adndRenR).toFixed(6)) : "";
          } else {
            const propLifeR = parseFloat(String(tableRows[lr][propCol])) || 0;
            const propAdndR = ar != null ? (parseFloat(String(tableRows[ar][propCol])) || 0) : 0;
            proposedRate = propLifeR + propAdndR > 0 ? String(+(propLifeR + propAdndR).toFixed(6)) : "";
          }
        }
      } else if (covType === "std") {
        const rr = tblLabel["std rate per $10"] ?? tblLabel["std rate per $10 of weekly benefit"];
        if (rr != null) {
          if (block.isCR) {
            currentRate = numOrEmpty(tableRows[rr][curCol]);
            renewalRate = numOrEmpty(tableRows[rr][renCol]) || currentRate;
          } else {
            proposedRate = numOrEmpty(tableRows[rr][propCol]);
          }
        }
      } else if (covType === "ltd") {
        const rr = tblLabel["ltd rate per $100"];
        if (rr != null) {
          if (block.isCR) {
            currentRate = numOrEmpty(tableRows[rr][curCol]);
            renewalRate = numOrEmpty(tableRows[rr][renCol]) || currentRate;
          } else {
            proposedRate = numOrEmpty(tableRows[rr][propCol]);
          }
        }
      }

      // Skip blocks with no useful data
      const hasRate = currentRate || renewalRate || proposedRate;
      const hasVol = lifeVolume || weeklyBenefitVolume || monthlyPayroll;
      if (!hasRate && !hasVol) continue;

      const plan: AncillaryPlan = {
        coverageType: covType,
        carrier,
        planName: `${carrier}${block.isCR ? "" : ` — ${block.label}`}`,
        rateGuarantee,
        isCurrentRenewal: block.isCR,
        tiers: {
          single: {
            count: "",
            currentRate,
            renewalRate,
            proposedRate,
            ...(lifeVolume ? { lifeVolume } : {}),
            ...(weeklyBenefitVolume ? { weeklyBenefitVolume } : {}),
            ...(monthlyPayroll ? { monthlyPayroll } : {}),
          },
        },
        planData: {},
      };

      // For LTD, add benefit details to planData
      if (covType === "ltd") {
        const bpRow = tblLabel["monthly benefit percentage"];
        const mmRow = tblLabel["maximum monthly benefit"];
        const epRow = tblLabel["elimination period"];
        if (bpRow != null) plan.planData["benefitPct"] = strVal(tableRows[bpRow][block.isCR ? curCol : propCol]);
        if (mmRow != null) plan.planData["annualMaximum"] = strVal(tableRows[mmRow][block.isCR ? curCol : propCol]);
        if (epRow != null) plan.planData["eliminationPeriod"] = strVal(tableRows[epRow][block.isCR ? curCol : propCol]);
      }
      if (covType === "std") {
        const bpRow = tblLabel["benefit percentage"];
        const wmRow = tblLabel["weekly maximum"];
        if (bpRow != null) plan.planData["benefitPct"] = strVal(tableRows[bpRow][block.isCR ? curCol : propCol]);
        if (wmRow != null) plan.planData["weeklyMax"] = strVal(tableRows[wmRow][block.isCR ? curCol : propCol]);
      }

      plans.push(plan);
    }
  }

  return plans;
}

export async function parseAncillaryAnalysisExcel(file: File): Promise<AncillaryImportResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const buffer = e.target!.result as ArrayBuffer;
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(buffer);

        const ancillarySheets: { covType: "life" | "std" | "ltd"; ws: ExcelJS.Worksheet }[] = [];
        wb.eachSheet((ws) => {
          const key = ws.name.toLowerCase().trim();
          const ct = ANCILLARY_SHEET_MAP[key];
          if (ct) ancillarySheets.push({ covType: ct, ws });
        });

        if (ancillarySheets.length === 0) {
          resolve({ plans: [], isAncillaryFormat: false });
          return;
        }

        const allPlans: AncillaryPlan[] = [];
        for (const { covType, ws } of ancillarySheets) {
          const rows: any[][] = [];
          ws.eachRow({ includeEmpty: true }, (row) => {
            const rowArr: any[] = [];
            const maxCol = Math.max(row.cellCount, 60);
            for (let c = 1; c <= maxCol; c++) {
              const cell = row.getCell(c);
              const v = cell.value;
              if (v === null || v === undefined) rowArr.push("");
              else if (typeof v !== "object") rowArr.push(v);
              else if ("result" in (v as any)) rowArr.push((v as any).result ?? "");
              else if ("richText" in (v as any)) rowArr.push((v as any).richText.map((r: any) => r.text).join(""));
              else if ("text" in (v as any)) rowArr.push((v as any).text ?? "");
              else rowArr.push("");
            }
            rows.push(rowArr);
          });
          const sheetPlans = parseAncillarySheet(rows, covType);
          allPlans.push(...sheetPlans);
        }

        resolve({ plans: allPlans, isAncillaryFormat: true });
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}

// ── Aggregator (carrier-per-sheet) format ────────────────────────────────────

export interface ImportedPlan {
  carrier: string;
  planName: string;
  planType: string;
  deductibleRaw: string;
  coinsuranceRaw: string;
  oopMaxRaw: string;
  pcp: string;
  spec: string;
  rxRaw: string;
  deductibleIndivIN: string;
  deductibleFamilyIN: string;
  coinsuranceIN: string;
  coinsuranceOON: string;
  oopMaxIndivIN: string;
  oopMaxFamilyIN: string;
  rxTier1: string;
  rxTier2: string;
  rxTier3: string;
  rxTier4: string;
  eoRate: number | null;
  esRate: number | null;
  ecRate: number | null;
  efRate: number | null;
  totalPremium: number | null;
  sbcUrl: string | null;
}

export interface ImportedCarrier {
  name: string;
  plans: ImportedPlan[];
  enrollment: { eo: number; es: number; ec: number; ef: number };
}

export interface ImportResult {
  carriers: ImportedCarrier[];
}

const SKIP_SHEETS = new Set(["Cover Page", "Multi Option Summary Data"]);

function parseMoney(s: string): string {
  return s?.trim() ?? "—";
}

function parsePct(s: string): string {
  const n = parseFloat(s?.replace("%", "").trim());
  if (isNaN(n)) return "—";
  return String(n / 100);
}

function parseSF(raw: string): { indiv: string; family: string } {
  const parts = (raw ?? "").split("/").map(p => p.trim());
  return { indiv: parseMoney(parts[0] ?? ""), family: parseMoney(parts[1] ?? "") };
}

function parseCoinSF(raw: string): { inNet: string; outNet: string } {
  const parts = (raw ?? "").split("/").map(p => p.trim());
  return { inNet: parsePct(parts[0] ?? ""), outNet: parsePct(parts[1] ?? "") };
}

function parseRx(raw: string): { t1: string; t2: string; t3: string; t4: string } {
  const parts = (raw ?? "").split("/").map(p => p.trim());
  return { t1: parts[0] ?? "—", t2: parts[1] ?? "—", t3: parts[2] ?? "—", t4: parts[3] ?? "—" };
}

function extractEnrollment(row: any[]): { eo: number; es: number; ec: number; ef: number } {
  return {
    eo: Number(row[10]) || 0,
    es: Number(row[11]) || 0,
    ec: Number(row[12]) || 0,
    ef: Number(row[13]) || 0,
  };
}

function getCellValue(cell: ExcelJS.Cell): any {
  const v = cell.value;
  if (v === null || v === undefined) return "";
  if (typeof v !== "object") return v;
  if ("result" in (v as any)) return (v as ExcelJS.CellFormulaValue).result ?? "";
  if ("richText" in (v as any)) return (v as ExcelJS.CellRichTextValue).richText.map((r) => r.text).join("");
  if ("text" in (v as any)) return (v as any).text ?? "";
  return "";
}

function getRowSbcUrl(worksheet: ExcelJS.Worksheet, rowIdx: number): string | null {
  const urlPattern = /^https?:\/\//i;
  const xlRow = worksheet.getRow(rowIdx + 1);

  for (let c = 1; c <= 21; c++) {
    const cell = xlRow.getCell(c);
    const hyperlink =
      typeof cell.hyperlink === "string"
        ? cell.hyperlink
        : (cell.value as any)?.hyperlink;
    if (hyperlink && urlPattern.test(hyperlink)) return hyperlink;
  }

  for (let c = 1; c <= 21; c++) {
    const cell = xlRow.getCell(c);
    const val = String(getCellValue(cell) ?? "").trim();
    if (val && urlPattern.test(val)) return val;
  }

  return null;
}

export function parseAggregatorExcel(file: File): Promise<ImportResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const buffer = e.target!.result as ArrayBuffer;
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(buffer);
        const carriers: ImportedCarrier[] = [];

        wb.eachSheet((worksheet) => {
          const sheetName = worksheet.name;
          if (SKIP_SHEETS.has(sheetName)) return;

          const rows: any[][] = [];
          worksheet.eachRow({ includeEmpty: true }, (row) => {
            const rowArr: any[] = [];
            const maxCol = Math.max(row.cellCount, 15);
            for (let c = 1; c <= maxCol; c++) {
              rowArr.push(getCellValue(row.getCell(c)));
            }
            rows.push(rowArr);
          });

          if (rows.length < 4) return;

          const enrollment = extractEnrollment(rows[1]);
          const carrierName = sheetName;
          const plans: ImportedPlan[] = [];

          for (let i = 3; i < rows.length; i++) {
            const r = rows[i];
            const planName = String(r[2] ?? "").trim();
            if (!planName) continue;

            const ded = parseSF(String(r[4]));
            const coin = parseCoinSF(String(r[5]));
            const oop = parseSF(String(r[6]));
            const rx = parseRx(String(r[9]));

            plans.push({
              carrier: String(r[0] || carrierName).trim(),
              planName,
              planType: String(r[3] ?? "").trim(),
              deductibleRaw: String(r[4] ?? ""),
              coinsuranceRaw: String(r[5] ?? ""),
              oopMaxRaw: String(r[6] ?? ""),
              pcp: String(r[7] ?? "").trim(),
              spec: String(r[8] ?? "").trim(),
              rxRaw: String(r[9] ?? ""),
              deductibleIndivIN: ded.indiv,
              deductibleFamilyIN: ded.family,
              coinsuranceIN: coin.inNet,
              coinsuranceOON: coin.outNet,
              oopMaxIndivIN: oop.indiv,
              oopMaxFamilyIN: oop.family,
              rxTier1: rx.t1,
              rxTier2: rx.t2,
              rxTier3: rx.t3,
              rxTier4: rx.t4,
              eoRate: typeof r[10] === "number" ? r[10] : null,
              esRate: typeof r[11] === "number" ? r[11] : null,
              ecRate: typeof r[12] === "number" ? r[12] : null,
              efRate: typeof r[13] === "number" ? r[13] : null,
              totalPremium: typeof r[14] === "number" ? r[14] : null,
              sbcUrl: getRowSbcUrl(worksheet, i),
            });

            if (plans[plans.length - 1].sbcUrl) {
              console.log(`[excelImport] SBC link found for "${planName}":`, plans[plans.length - 1].sbcUrl);
            }
          }

          if (plans.length > 0) {
            carriers.push({ name: carrierName, plans, enrollment });
          }
        });

        resolve({ carriers });
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}
