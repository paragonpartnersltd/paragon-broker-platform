import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatCurrency } from "./quotesApi";

// ── Design tokens ─────────────────────────────────────────────────────────────
const NAVY_DEFAULT: [number, number, number] = [17, 24, 78];
let _navyOverride: [number, number, number] | null = null;
let _agencyLogoOverride: string | null = null;
function NAVY(): [number, number, number] { return _navyOverride ?? NAVY_DEFAULT; }
function hexToRgbAudit(hex: string): [number, number, number] | null {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return null;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (isNaN(r) || isNaN(g) || isNaN(b)) return null;
  return [r, g, b];
}
const ACCENT: [number, number, number] = [30,  86,  200];
const TEAL:   [number, number, number] = [1, 107, 255];
const WHITE:  [number, number, number] = [255, 255, 255];
const LIGHT:  [number, number, number] = [248, 250, 252];
const MID:    [number, number, number] = [226, 232, 240];
const BODY:   [number, number, number] = [30,  41,  59];

const SEV_COLORS: Record<string, { bg: [number,number,number]; text: [number,number,number] }> = {
  critical: { bg: [254, 226, 226], text: [185, 28, 28] },
  warning:  { bg: [254, 243, 199], text: [146, 64, 14] },
  info:     { bg: [219, 234, 254], text: [29,  78, 216] },
};

const PAGE_W  = 612;
const PAGE_H  = 792;
const MARGIN  = 32;
const USABLE  = PAGE_W - MARGIN * 2;

// ── Helpers ───────────────────────────────────────────────────────────────────

function cap(s: string) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function formatDate(iso: string) {
  try { return new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }); }
  catch { return iso; }
}

function formatPeriod(period: string) {
  // "2026-04" → "April 2026"
  try {
    const [y, m] = period.split("-");
    return new Date(parseInt(y), parseInt(m) - 1, 1).toLocaleDateString("en-US", { year: "numeric", month: "long" });
  } catch { return period; }
}

// Short period for filenames: "2026-04" → "Apr 2026"
function formatPeriodShort(period: string) {
  try {
    const [y, m] = period.split("-");
    return new Date(parseInt(y), parseInt(m) - 1, 1).toLocaleDateString("en-US", { year: "numeric", month: "short" });
  } catch { return period; }
}

// Sanitize any string to be filesystem-friendly across Win/Mac/Linux:
//  - "&" → "and"
//  - apostrophes dropped
//  - illegal chars (\ / : * ? " < > |) and control chars removed
//  - collapse whitespace
function sanitizeForFilename(s: string) {
  return s
    .replace(/&/g, "and")
    .replace(/['']/g, "")
    .replace(/[\\/:*?"<>|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Short codes used when 2+ lines appear in one filename (broker shorthand).
const LINE_ABBREV: Record<string, string> = {
  medical:          "MED",
  dental:           "DEN",
  vision:           "VIS",
  basic_life:       "GTL",
  vol_life:         "VTL",
  std:              "STD",
  ltd:              "LTD",
  accident:         "ACC",
  critical_illness: "CI",
  hospital:         "HOSP",
  other:            "OTHER",
};

function abbreviateLine(key: string | undefined, fallbackLabel: string): string {
  if (key && LINE_ABBREV[key]) return LINE_ABBREV[key];
  return fallbackLabel;
}

/**
 * Build the canonical PDF filename:
 *   "<Group> - <Line(s)> - MembershipAudit - <Mon YYYY>.pdf"
 *
 * - One line  → full label (e.g. "Medical")
 * - Multi-line → broker shorthand joined by ", " (e.g. "Med, Den, Vis, GTL")
 */
export function buildAuditFilename(
  groupName: string,
  lines: Array<{ key?: string; label: string }>,
  period: string,
) {
  const group = sanitizeForFilename(groupName) || "Group";

  let linePart: string;
  const filtered = lines.filter((l) => l.label || l.key);
  if (filtered.length === 0) {
    linePart = "Audit";
  } else if (filtered.length === 1) {
    linePart = filtered[0].label || filtered[0].key || "Audit";
  } else {
    linePart = filtered.map((l) => abbreviateLine(l.key, l.label)).join(", ");
  }
  linePart = sanitizeForFilename(linePart) || "Audit";

  const when = formatPeriodShort(period);
  return `${group} - ${linePart} - MembershipAudit - ${when}.pdf`;
}

// ── Cover header + subbar ─────────────────────────────────────────────────────

function drawPageHeader(doc: jsPDF, groupName: string, period: string, pageNum: number, total: number) {
  // Navy bar
  doc.setFillColor(...NAVY());
  doc.rect(0, 0, PAGE_W, 36, "F");

  doc.setTextColor(...WHITE);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("MEMBERSHIP AUDIT REPORT", MARGIN, 15);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(`${groupName}   ·   Billing Period: ${formatPeriod(period)}`, MARGIN, 27);

  if (pageNum > 0) {
    doc.setFontSize(8);
    doc.text(`Page ${pageNum} of ${total}`, PAGE_W - MARGIN, 27, { align: "right" });
  }

  // Agency logo in top-right of header
  if (_agencyLogoOverride) {
    try {
      const logoH = 20, logoW = 80;
      const fmt = _agencyLogoOverride.startsWith("data:image/png") ? "PNG" : "JPEG";
      doc.addImage(_agencyLogoOverride, fmt, PAGE_W - MARGIN - logoW, (36 - logoH) / 2, logoW, logoH, undefined, "FAST");
    } catch { /* skip */ }
  }

  // Teal accent line
  doc.setFillColor(...TEAL);
  doc.rect(0, 36, PAGE_W, 4, "F");
}

// ── Stat card helper ──────────────────────────────────────────────────────────

function drawStatCard(
  doc: jsPDF,
  x: number, y: number, w: number, h: number,
  label: string, value: string,
  valueColor?: [number, number, number],
) {
  doc.setFillColor(...LIGHT);
  doc.setDrawColor(...MID);
  doc.roundedRect(x, y, w, h, 4, 4, "FD");

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(label.toUpperCase(), x + 12, y + 16);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(...(valueColor ?? BODY));
  doc.text(value, x + 12, y + 36);
}

// ── Main export ───────────────────────────────────────────────────────────────

export interface AuditReportData {
  groupName:       string;
  carrier:         string;
  period:          string;
  type:            string;
  lineKey?:        string;   // raw line-of-coverage key (e.g. "medical"), drives abbreviation
  lineLabel?:      string;   // human label for line of coverage, used in filename
  status:          string;
  findingsCount:   number;
  overbillingAmount: number;
  createdAt:       string;
  auditMethod:     string;   // e.g. "UHC Invoice, UHC Roster"
  auditedBy:       string;   // logged-in user full name
  findings: Array<{
    memberName:  string;
    issueType:   string;
    severity:    string;
    description: string;
    amount:      number | null;
  }>;
}

interface AgencyBrandInfo {
  logoDataUrl?: string | null;
  brandPrimary?: string | null;
  name?: string | null;
}

export function exportAuditToPDF(data: AuditReportData, agency?: AgencyBrandInfo | null) {
  _navyOverride = agency?.brandPrimary ? hexToRgbAudit(agency.brandPrimary) : null;
  _agencyLogoOverride = agency?.logoDataUrl ?? null;
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter" });

  // ── Page 1: Summary + metadata ───────────────────────────────────────────
  drawPageHeader(doc, data.groupName, data.period, 1, data.findings.length > 0 ? 2 : 1);

  let y = 56;

  // Stat cards
  const cardW = (USABLE - 16) / 2;
  const cardH = 52;
  const RED:   [number, number, number] = [220, 38,  38];
  const GREEN: [number, number, number] = [1, 107, 255];

  const overbillDisplay = data.overbillingAmount > 0
    ? formatCurrency(data.overbillingAmount)
    : data.overbillingAmount === 0 ? "$0.00" : "—";
  const overbillColor: [number,number,number] = data.overbillingAmount > 0 ? RED : GREEN;

  drawStatCard(doc, MARGIN, y, cardW, cardH, "Total Overbilling Identified", overbillDisplay, overbillColor);
  drawStatCard(doc, MARGIN + cardW + 16, y, cardW, cardH, "Total Findings", String(data.findingsCount));

  y += cardH + 20;

  // Audit metadata table
  const metaRows: [string, string][] = [
    ["Group",           data.groupName],
    ["Carrier",         data.carrier],
    ["Audit Method",    data.auditMethod],
    ["Billing Period",  formatPeriod(data.period)],
    ["Audit Type",      cap(data.type)],
    ["Status",          cap(data.status)],
    ["Audited By",      data.auditedBy],
    ["Date Generated",  formatDate(new Date().toISOString())],
  ];

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN, right: MARGIN },
    tableWidth: USABLE,
    theme: "plain",
    head: [[{ content: "Audit Details", colSpan: 2, styles: { fontStyle: "bold", fillColor: NAVY(), textColor: WHITE, fontSize: 9, cellPadding: { top: 7, bottom: 7, left: 10, right: 10 } } }]],
    body: metaRows,
    columnStyles: {
      0: { fontStyle: "bold", cellWidth: 130, fillColor: LIGHT, textColor: [71, 85, 105], fontSize: 8.5, cellPadding: { top: 6, bottom: 6, left: 10, right: 8 } },
      1: { fillColor: WHITE, textColor: BODY, fontSize: 8.5, cellPadding: { top: 6, bottom: 6, left: 10, right: 10 } },
    },
    styles: { lineColor: MID, lineWidth: 0.5 },
  });

  y = (doc as any).lastAutoTable.finalY + 20;

  // Notes / context block
  doc.setFillColor(...LIGHT);
  doc.setDrawColor(...MID);
  doc.roundedRect(MARGIN, y, USABLE, 44, 4, 4, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...NAVY());
  doc.text("About This Report", MARGIN + 12, y + 14);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  const noteText = "This report was generated by Paragon Partners using AI-assisted cross-referencing of the membership census and carrier invoice. All findings should be verified with the carrier before initiating adjustments.";
  const noteLines = doc.splitTextToSize(noteText, USABLE - 24);
  doc.text(noteLines, MARGIN + 12, y + 26);

  y += 44 + 24;

  // Findings preview (first 5 if many) with note about continued table
  if (data.findings.length === 0) {
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(134, 239, 172);
    doc.roundedRect(MARGIN, y, USABLE, 36, 4, 4, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(1, 107, 255);
    doc.text("✓  No discrepancies identified. Roster and invoice appear to be in agreement.", MARGIN + 12, y + 22);
  }

  // ── Page 2: Full findings table ────────────────────────────────────────────
  if (data.findings.length > 0) {
    doc.addPage();
    drawPageHeader(doc, data.groupName, data.period, 2, 2);

    const sevOrder: Record<string, number> = { critical: 0, warning: 1, info: 2 };
    const sorted = [...data.findings].sort((a, b) => (sevOrder[a.severity] ?? 3) - (sevOrder[b.severity] ?? 3));

    autoTable(doc, {
      startY: 56,
      margin: { left: MARGIN, right: MARGIN },
      tableWidth: USABLE,
      head: [[
        { content: "Member",      styles: { cellWidth: 110 } },
        { content: "Issue Type",  styles: { cellWidth: 110 } },
        { content: "Severity",    styles: { cellWidth: 62 } },
        { content: "Description", styles: { cellWidth: "auto" as any } },
        { content: "Est. Impact", styles: { cellWidth: 72, halign: "right" } },
      ]],
      body: sorted.map(f => [
        f.memberName,
        f.issueType,
        cap(f.severity),
        f.description,
        f.amount != null ? formatCurrency(f.amount) : "—",
      ]),
      headStyles: {
        fillColor: NAVY(),
        textColor: WHITE,
        fontStyle: "bold",
        fontSize: 8.5,
        cellPadding: { top: 7, bottom: 7, left: 8, right: 8 },
      },
      bodyStyles: {
        fontSize: 8,
        textColor: BODY,
        cellPadding: { top: 6, bottom: 6, left: 8, right: 8 },
        lineColor: MID,
        lineWidth: 0.4,
      },
      alternateRowStyles: { fillColor: LIGHT },
      columnStyles: {
        4: { halign: "right", fontStyle: "bold" },
      },
      didDrawCell(hookData) {
        // Severity badge coloring
        if (hookData.column.index === 2 && hookData.section === "body") {
          const sev = sorted[hookData.row.index]?.severity ?? "info";
          const colors = SEV_COLORS[sev] ?? SEV_COLORS.info;
          const { x, y: cy, width, height } = hookData.cell;
          doc.setFillColor(...colors.bg);
          doc.roundedRect(x + 4, cy + (height - 14) / 2, width - 8, 14, 3, 3, "F");
          doc.setFont("helvetica", "bold");
          doc.setFontSize(7);
          doc.setTextColor(...colors.text);
          doc.text(cap(sev), x + width / 2, cy + height / 2 + 2.5, { align: "center" });
        }
        // Red text for dollar amounts
        if (hookData.column.index === 4 && hookData.section === "body") {
          const amount = sorted[hookData.row.index]?.amount;
          if (amount != null && amount > 0) {
            const { x, y: cy, width, height } = hookData.cell;
            doc.setFillColor(255, 255, 255);
            doc.setFont("helvetica", "bold");
            doc.setFontSize(8);
            doc.setTextColor(...RED);
            doc.text(formatCurrency(amount), x + width - 8, cy + height / 2 + 3, { align: "right" });
          }
        }
      },
    });

    const tableBottom = (doc as any).lastAutoTable.finalY + 16;

    // Totals footer
    const criticalCount = sorted.filter(f => f.severity === "critical").length;
    const warningCount  = sorted.filter(f => f.severity === "warning").length;
    const totalDollar   = sorted.reduce((s, f) => s + (f.amount ?? 0), 0);

    autoTable(doc, {
      startY: tableBottom,
      margin: { left: MARGIN, right: MARGIN },
      tableWidth: USABLE,
      theme: "plain",
      body: [
        [
          { content: `${criticalCount} Critical   ${warningCount} Warning   ${sorted.length - criticalCount - warningCount} Info`, styles: { textColor: [100, 116, 139], fontSize: 8 } },
          { content: totalDollar > 0 ? `Total Est. Overbilling: ${formatCurrency(totalDollar)}` : "No dollar impact quantified", styles: { halign: "right", fontStyle: "bold", textColor: totalDollar > 0 ? RED : GREEN, fontSize: 8.5 } },
        ],
      ],
      styles: { lineColor: MID },
    });
  }

  // ── Footer on all pages ───────────────────────────────────────────────────
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFillColor(...NAVY());
    doc.rect(0, PAGE_H - 22, PAGE_W, 22, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...WHITE);
    doc.text("Paragon Partners · Confidential · For Broker Use Only", MARGIN, PAGE_H - 8);
    doc.text(`Page ${p} of ${totalPages}`, PAGE_W - MARGIN, PAGE_H - 8, { align: "right" });
  }

  doc.save(buildAuditFilename(
    data.groupName,
    [{ key: data.lineKey, label: data.lineLabel ?? "" }],
    data.period,
  ));
  _navyOverride = null;
  _agencyLogoOverride = null;
}

// ── Package (multi-line) export ────────────────────────────────────────────────

export interface PackageLineSection {
  lineOfCoverage: string;     // raw key e.g. "medical"
  lineLabel:      string;     // human label e.g. "Medical"
  carrier:        string;
  findings: Array<{
    memberName:  string;
    issueType:   string;
    severity:    string;
    description: string;
    amount:      number | null;
  }>;
}

export interface PackageReportData {
  groupName:     string;
  period:        string;
  status:        string;
  createdAt:     string;
  auditMethod:   string;
  auditedBy:     string;
  lines:         PackageLineSection[];
}

export function exportPackageAuditToPDF(data: PackageReportData, agency?: AgencyBrandInfo | null) {
  _navyOverride = agency?.brandPrimary ? hexToRgbAudit(agency.brandPrimary) : null;
  _agencyLogoOverride = agency?.logoDataUrl ?? null;
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter" });
  const RED:   [number, number, number] = [220, 38,  38];
  const GREEN: [number, number, number] = [1, 107, 255];

  // Aggregate stats
  const totalFindings = data.lines.reduce((s, l) => s + l.findings.length, 0);
  const totalDollar   = data.lines.reduce((s, l) => s + l.findings.reduce((ss, f) => ss + (f.amount ?? 0), 0), 0);
  const totalCritical = data.lines.reduce((s, l) => s + l.findings.filter(f => f.severity === "critical").length, 0);
  const totalWarning  = data.lines.reduce((s, l) => s + l.findings.filter(f => f.severity === "warning").length, 0);

  // ── Page 1: Executive cover ──────────────────────────────────────────────
  drawPageHeader(doc, data.groupName, data.period, 1, 0); // page numbers backfilled at end

  let y = 56;

  // Title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.setTextColor(...NAVY());
  doc.text("Multi-Line Audit Summary", MARGIN, y + 10);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(`${data.groupName} · ${formatPeriod(data.period)}`, MARGIN, y + 28);

  y += 50;

  // Top stat cards (3 wide)
  const cardW = (USABLE - 32) / 3;
  const cardH = 56;
  const overbillDisplay = totalDollar > 0
    ? formatCurrency(totalDollar)
    : totalDollar === 0 ? "$0.00" : "—";
  drawStatCard(doc, MARGIN,                 y, cardW, cardH, "Total Overbilling", overbillDisplay, totalDollar > 0 ? RED : GREEN);
  drawStatCard(doc, MARGIN + cardW + 16,    y, cardW, cardH, "Total Findings",     String(totalFindings), totalFindings > 0 ? NAVY() : GREEN);
  drawStatCard(doc, MARGIN + (cardW+16)*2,  y, cardW, cardH, "Lines Audited",      String(data.lines.length));

  y += cardH + 18;

  // Severity strip
  doc.setFillColor(...LIGHT);
  doc.setDrawColor(...MID);
  doc.roundedRect(MARGIN, y, USABLE, 36, 4, 4, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text("SEVERITY BREAKDOWN", MARGIN + 12, y + 14);
  doc.setFontSize(11);
  doc.setTextColor(...BODY);
  doc.text(`${totalCritical} Critical   ·   ${totalWarning} Warning   ·   ${totalFindings - totalCritical - totalWarning} Info`,
    MARGIN + 12, y + 28);

  y += 36 + 18;

  // Per-line summary table
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN, right: MARGIN },
    tableWidth: USABLE,
    head: [["Line of Coverage", "Carrier", "Findings", "Critical", "Warning", "Est. Impact"]],
    body: data.lines.map(l => {
      const dollar = l.findings.reduce((s, f) => s + (f.amount ?? 0), 0);
      const crit   = l.findings.filter(f => f.severity === "critical").length;
      const warn   = l.findings.filter(f => f.severity === "warning").length;
      return [
        l.lineLabel,
        l.carrier ?? "—",
        String(l.findings.length),
        String(crit),
        String(warn),
        dollar > 0 ? formatCurrency(dollar) : (l.findings.length === 0 ? "Clean" : "—"),
      ];
    }),
    headStyles: { fillColor: NAVY(), textColor: WHITE, fontStyle: "bold", fontSize: 8.5,
      cellPadding: { top: 7, bottom: 7, left: 8, right: 8 } },
    bodyStyles: { fontSize: 9, textColor: BODY,
      cellPadding: { top: 7, bottom: 7, left: 8, right: 8 }, lineColor: MID, lineWidth: 0.4 },
    alternateRowStyles: { fillColor: LIGHT },
    columnStyles: {
      0: { fontStyle: "bold" },
      2: { halign: "center" },
      3: { halign: "center" },
      4: { halign: "center" },
      5: { halign: "right", fontStyle: "bold" },
    },
  });

  y = (doc as any).lastAutoTable.finalY + 18;

  // Audit metadata
  if (y > PAGE_H - 200) { doc.addPage(); drawPageHeader(doc, data.groupName, data.period, 0, 0); y = 56; }

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN, right: MARGIN },
    tableWidth: USABLE,
    theme: "plain",
    head: [[{ content: "Audit Details", colSpan: 2,
      styles: { fontStyle: "bold", fillColor: NAVY(), textColor: WHITE, fontSize: 9,
        cellPadding: { top: 7, bottom: 7, left: 10, right: 10 } } }]],
    body: [
      ["Group",          data.groupName],
      ["Billing Period", formatPeriod(data.period)],
      ["Audit Method",   data.auditMethod],
      ["Status",         cap(data.status)],
      ["Audited By",     data.auditedBy],
      ["Date Generated", formatDate(new Date().toISOString())],
    ],
    columnStyles: {
      0: { fontStyle: "bold", cellWidth: 130, fillColor: LIGHT, textColor: [71, 85, 105], fontSize: 8.5,
        cellPadding: { top: 6, bottom: 6, left: 10, right: 8 } },
      1: { fillColor: WHITE, textColor: BODY, fontSize: 8.5,
        cellPadding: { top: 6, bottom: 6, left: 10, right: 10 } },
    },
    styles: { lineColor: MID, lineWidth: 0.5 },
  });

  y = (doc as any).lastAutoTable.finalY + 16;

  // About note
  if (y < PAGE_H - 70) {
    doc.setFillColor(...LIGHT);
    doc.setDrawColor(...MID);
    doc.roundedRect(MARGIN, y, USABLE, 44, 4, 4, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...NAVY());
    doc.text("About This Report", MARGIN + 12, y + 14);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const noteLines = doc.splitTextToSize(
      "This multi-line audit was generated by Paragon Partners using AI-assisted cross-referencing of the membership census and each carrier invoice. All findings should be verified with the carrier before initiating adjustments.",
      USABLE - 24
    );
    doc.text(noteLines, MARGIN + 12, y + 26);
  }

  // ── Page per line of coverage ────────────────────────────────────────────
  for (const line of data.lines) {
    doc.addPage();
    drawPageHeader(doc, data.groupName, data.period, 0, 0);

    let ly = 56;

    // Line title bar
    doc.setFillColor(...TEAL);
    doc.roundedRect(MARGIN, ly, USABLE, 28, 4, 4, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...WHITE);
    doc.text(line.lineLabel.toUpperCase(), MARGIN + 12, ly + 18);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(line.carrier ?? "—", PAGE_W - MARGIN - 10, ly + 18, { align: "right" });

    ly += 28 + 16;

    // Mini line stats
    const lineDollar   = line.findings.reduce((s, f) => s + (f.amount ?? 0), 0);
    const lineCritical = line.findings.filter(f => f.severity === "critical").length;
    const lineWarning  = line.findings.filter(f => f.severity === "warning").length;

    const sCardW = (USABLE - 16) / 2;
    drawStatCard(doc, MARGIN,                ly, sCardW, 50, "Line Overbilling", lineDollar > 0 ? formatCurrency(lineDollar) : "$0.00", lineDollar > 0 ? RED : GREEN);
    drawStatCard(doc, MARGIN + sCardW + 16,  ly, sCardW, 50, "Findings on Line", `${line.findings.length}  (${lineCritical}C / ${lineWarning}W)`);

    ly += 50 + 16;

    if (line.findings.length === 0) {
      doc.setFillColor(240, 253, 244);
      doc.setDrawColor(134, 239, 172);
      doc.roundedRect(MARGIN, ly, USABLE, 60, 4, 4, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(1, 107, 255);
      doc.text("No discrepancies identified.", MARGIN + 16, ly + 26);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...BODY);
      doc.text(`The roster and ${line.lineLabel} invoice from ${line.carrier ?? "the carrier"} appear to be in agreement for this period.`, MARGIN + 16, ly + 44);
      continue;
    }

    const sevOrder: Record<string, number> = { critical: 0, warning: 1, info: 2 };
    const sorted = [...line.findings].sort((a, b) => (sevOrder[a.severity] ?? 3) - (sevOrder[b.severity] ?? 3));

    autoTable(doc, {
      startY: ly,
      margin: { left: MARGIN, right: MARGIN },
      tableWidth: USABLE,
      head: [[
        { content: "Member",      styles: { cellWidth: 110 } },
        { content: "Issue Type",  styles: { cellWidth: 110 } },
        { content: "Severity",    styles: { cellWidth: 62 } },
        { content: "Description", styles: { cellWidth: "auto" as any } },
        { content: "Est. Impact", styles: { cellWidth: 72, halign: "right" } },
      ]],
      body: sorted.map(f => [f.memberName, f.issueType, cap(f.severity), f.description, f.amount != null ? formatCurrency(f.amount) : "—"]),
      headStyles: { fillColor: NAVY(), textColor: WHITE, fontStyle: "bold", fontSize: 8.5,
        cellPadding: { top: 7, bottom: 7, left: 8, right: 8 } },
      bodyStyles: { fontSize: 8, textColor: BODY,
        cellPadding: { top: 6, bottom: 6, left: 8, right: 8 }, lineColor: MID, lineWidth: 0.4 },
      alternateRowStyles: { fillColor: LIGHT },
      columnStyles: { 4: { halign: "right", fontStyle: "bold" } },
      didDrawCell(hookData) {
        if (hookData.column.index === 2 && hookData.section === "body") {
          const sev = sorted[hookData.row.index]?.severity ?? "info";
          const colors = SEV_COLORS[sev] ?? SEV_COLORS.info;
          const { x, y: cy, width, height } = hookData.cell;
          doc.setFillColor(...colors.bg);
          doc.roundedRect(x + 4, cy + (height - 14) / 2, width - 8, 14, 3, 3, "F");
          doc.setFont("helvetica", "bold");
          doc.setFontSize(7);
          doc.setTextColor(...colors.text);
          doc.text(cap(sev), x + width / 2, cy + height / 2 + 2.5, { align: "center" });
        }
        if (hookData.column.index === 4 && hookData.section === "body") {
          const amount = sorted[hookData.row.index]?.amount;
          if (amount != null && amount > 0) {
            const { x, y: cy, width, height } = hookData.cell;
            doc.setFillColor(255, 255, 255);
            doc.setFont("helvetica", "bold");
            doc.setFontSize(8);
            doc.setTextColor(...RED);
            doc.text(formatCurrency(amount), x + width - 8, cy + height / 2 + 3, { align: "right" });
          }
        }
      },
    });
  }

  // ── Footer + page numbers on all pages ────────────────────────────────────
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    // Patch the page number in the header (top-right)
    doc.setFillColor(...NAVY());
    doc.rect(PAGE_W - MARGIN - 80, 18, 80, 12, "F");
    doc.setTextColor(...WHITE);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(`Page ${p} of ${totalPages}`, PAGE_W - MARGIN, 27, { align: "right" });

    // Bottom footer
    doc.setFillColor(...NAVY());
    doc.rect(0, PAGE_H - 22, PAGE_W, 22, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...WHITE);
    doc.text("Paragon Partners · Confidential · For Broker Use Only", MARGIN, PAGE_H - 8);
    doc.text(`Page ${p} of ${totalPages}`, PAGE_W - MARGIN, PAGE_H - 8, { align: "right" });
  }

  doc.save(buildAuditFilename(
    data.groupName,
    data.lines.map(l => ({ key: l.lineOfCoverage, label: l.lineLabel })),
    data.period,
  ));
  _navyOverride = null;
  _agencyLogoOverride = null;
}

// ── Multi-line Excel export ────────────────────────────────────────────────────
// Produces a workbook with:
//   • "Summary"  — counts + dollar impact by line + by severity
//   • "All Findings" — flat list (sortable/filterable in Excel)
//   • One sheet per line of coverage with that line's findings
export async function exportPackageAuditToExcel(data: PackageReportData) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator  = "Paragon Partners";
  wb.created  = new Date();

  const TEAL_HEX  = "FF5333FC";
  const NAVY_HEX  = "FF11184E";
  const LIGHT_HEX = "FFF8FAFC";

  const headerStyle: any = {
    font: { bold: true, color: { argb: "FFFFFFFF" }, size: 11 },
    fill: { type: "pattern", pattern: "solid", fgColor: { argb: TEAL_HEX } },
    alignment: { vertical: "middle", horizontal: "left" },
    border: { bottom: { style: "thin", color: { argb: "FFCBD5E1" } } },
  };

  const sevCellStyle = (sev: string): any => {
    const map: Record<string, string> = {
      critical: "FFFEE2E2",
      warning:  "FFFEF3C7",
      info:     "FFDBEAFE",
    };
    return {
      fill: { type: "pattern", pattern: "solid", fgColor: { argb: map[sev] ?? "FFE2E8F0" } },
      font: { bold: true, color: { argb: "FF1E293B" } },
      alignment: { horizontal: "center" },
    };
  };

  // ── Sheet 1: Summary ───────────────────────────────────────────────────────
  const summary = wb.addWorksheet("Summary", { properties: { tabColor: { argb: TEAL_HEX } } });
  summary.columns = [
    { header: "", key: "label", width: 28 },
    { header: "", key: "value", width: 60 },
  ];

  const totalFindings = data.lines.reduce((s, l) => s + l.findings.length, 0);
  const totalDollar   = data.lines.reduce((s, l) => s + l.findings.reduce((ss, f) => ss + (f.amount ?? 0), 0), 0);
  const sevCount = (sev: string) =>
    data.lines.reduce((s, l) => s + l.findings.filter(f => f.severity === sev).length, 0);

  summary.mergeCells("A1:B1");
  const titleCell = summary.getCell("A1");
  titleCell.value = `${data.groupName} — Multi-Line Membership Audit`;
  titleCell.font = { bold: true, size: 16, color: { argb: "FFFFFFFF" } };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY_HEX } };
  titleCell.alignment = { vertical: "middle", horizontal: "center" };
  summary.getRow(1).height = 28;

  const meta: Array<[string, string]> = [
    ["Billing Period",   data.period],
    ["Status",           data.status],
    ["Audit Method",     data.auditMethod],
    ["Audited By",       data.auditedBy],
    ["Generated",        new Date().toLocaleString()],
    ["", ""],
    ["Total Findings",   String(totalFindings)],
    ["Estimated Overbilling", totalDollar > 0 ? formatCurrency(totalDollar) : "$0.00"],
    ["Critical",         String(sevCount("critical"))],
    ["Warning",          String(sevCount("warning"))],
    ["Info",             String(sevCount("info"))],
    ["", ""],
  ];
  meta.forEach(([k, v]) => {
    const row = summary.addRow({ label: k, value: v });
    if (k) row.getCell("label").font = { bold: true, color: { argb: "FF475569" } };
  });

  // Per-line breakdown table
  summary.addRow([]);
  const headerRowIdx = summary.lastRow!.number + 1;
  summary.getCell(`A${headerRowIdx}`).value = "Line of Coverage";
  summary.getCell(`B${headerRowIdx}`).value = "Findings";
  summary.getCell(`A${headerRowIdx}`).style = headerStyle;
  summary.getCell(`B${headerRowIdx}`).style = headerStyle;
  // We need 4 cols for breakdown
  summary.columns = [
    { header: "", key: "line",     width: 28 },
    { header: "", key: "count",    width: 12 },
    { header: "", key: "dollar",   width: 22 },
    { header: "", key: "carrier",  width: 26 },
  ];
  summary.getCell(`C${headerRowIdx}`).value = "Est. Overbilling";
  summary.getCell(`D${headerRowIdx}`).value = "Carrier";
  summary.getCell(`C${headerRowIdx}`).style = headerStyle;
  summary.getCell(`D${headerRowIdx}`).style = headerStyle;

  data.lines.forEach((l) => {
    const dollar = l.findings.reduce((s, f) => s + (f.amount ?? 0), 0);
    summary.addRow([l.lineLabel, l.findings.length, dollar > 0 ? formatCurrency(dollar) : "—", l.carrier]);
  });

  // ── Sheet 2: All Findings (flat) ───────────────────────────────────────────
  const all = wb.addWorksheet("All Findings");
  all.columns = [
    { header: "Line",        key: "line",        width: 22 },
    { header: "Carrier",     key: "carrier",     width: 22 },
    { header: "Member",      key: "member",      width: 26 },
    { header: "Issue Type",  key: "issue",       width: 28 },
    { header: "Severity",    key: "sev",         width: 12 },
    { header: "Description", key: "desc",        width: 70 },
    { header: "Impact ($)",  key: "amount",      width: 14 },
  ];
  all.getRow(1).eachCell(c => { c.style = headerStyle; });
  all.views = [{ state: "frozen", ySplit: 1 }];
  all.autoFilter = { from: "A1", to: "G1" };

  data.lines.forEach((l) => {
    l.findings.forEach((f) => {
      const r = all.addRow({
        line:    l.lineLabel,
        carrier: l.carrier,
        member:  f.memberName,
        issue:   f.issueType,
        sev:     f.severity.toUpperCase(),
        desc:    f.description,
        amount:  f.amount ?? null,
      });
      r.getCell("sev").style = sevCellStyle(f.severity);
      if (f.amount != null && f.amount !== 0) {
        r.getCell("amount").numFmt = '"$"#,##0.00;[Red]-"$"#,##0.00';
        r.getCell("amount").font = { bold: true, color: { argb: "FFB91C1C" } };
      }
    });
  });

  // ── Sheets 3+: One per line of coverage ────────────────────────────────────
  data.lines.forEach((l) => {
    // Excel sheet names: ≤31 chars, no \ / ? * [ ]
    const safeName = `${l.lineLabel}`.replace(/[\\/?*\[\]]/g, "").slice(0, 31);
    const sh = wb.addWorksheet(safeName, { properties: { tabColor: { argb: LIGHT_HEX } } });
    sh.columns = [
      { header: "Member",      key: "member", width: 26 },
      { header: "Issue Type",  key: "issue",  width: 28 },
      { header: "Severity",    key: "sev",    width: 12 },
      { header: "Description", key: "desc",   width: 70 },
      { header: "Impact ($)",  key: "amount", width: 14 },
    ];
    sh.getRow(1).eachCell(c => { c.style = headerStyle; });
    sh.views = [{ state: "frozen", ySplit: 1 }];

    if (l.findings.length === 0) {
      const row = sh.addRow(["No discrepancies identified for this line."]);
      sh.mergeCells(`A${row.number}:E${row.number}`);
      row.getCell(1).font = { italic: true, color: { argb: "FF15803D" } };
      return;
    }

    const sorted = [...l.findings].sort((a, b) => {
      const order: Record<string, number> = { critical: 0, warning: 1, info: 2 };
      return (order[a.severity] ?? 3) - (order[b.severity] ?? 3);
    });
    sorted.forEach((f) => {
      const r = sh.addRow({
        member: f.memberName,
        issue:  f.issueType,
        sev:    f.severity.toUpperCase(),
        desc:   f.description,
        amount: f.amount ?? null,
      });
      r.getCell("sev").style = sevCellStyle(f.severity);
      if (f.amount != null && f.amount !== 0) {
        r.getCell("amount").numFmt = '"$"#,##0.00;[Red]-"$"#,##0.00';
        r.getCell("amount").font = { bold: true, color: { argb: "FFB91C1C" } };
      }
    });
  });

  // ── Save ───────────────────────────────────────────────────────────────────
  const filename = buildAuditFilename(
    data.groupName,
    data.lines.map(l => ({ key: l.lineOfCoverage, label: l.lineLabel })),
    data.period,
  ).replace(/\.pdf$/, ".xlsx");

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
