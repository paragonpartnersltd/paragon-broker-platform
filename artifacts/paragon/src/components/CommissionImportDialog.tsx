import { useState, useRef, useCallback } from "react";
import { useAuth } from "@clerk/react";
import * as XLSX from "xlsx";
import { Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface Group { id: number; name: string; }
interface ImportDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  groups: Group[];
  onImported: () => void;
}

type Step = "upload" | "confirm" | "importing" | "done";

interface DetectedRow {
  carrier: string;
  amount: number;
  period: string;
  groupId: number;
  groupName: string;
  notes?: string;
}

// ── Auto-detection ──────────────────────────────────────────────────────────
const NONE = "__none__";

function findCol(lower: string[], ...kw: string[]): string {
  for (const k of kw) {
    const idx = lower.findIndex(h => h === k || h.includes(k));
    if (idx >= 0) return lower[idx] === k ? lower[idx] : lower[idx];
  }
  return NONE;
}

function detectColumns(headers: string[]) {
  const lower = headers.map(h => h.toLowerCase().trim());
  const find = (...kw: string[]) => {
    for (const k of kw) {
      const idx = lower.findIndex(h => h === k || h.includes(k));
      if (idx >= 0) return headers[idx];
    }
    return NONE;
  };
  return {
    carrier: find("carrier name", "carrier", "insurer", "payor", "insurance co"),
    amount:  find("total commission", "total comp", "commission total", "commission", "comp amount", "paid amount", "amount paid", "payment"),
    period:  find("statement date", "stmt date", "pay date", "period", "month", "effective date", "date"),
    groupName: find("holder name", "account holder", "account name", "group name", "group", "employer", "client", "policyholder"),
    notes:   find("notes", "benefit type", "benefit", "plan type", "description", "memo"),
  };
}

function normalizePeriod(val: unknown): string {
  if (val == null || val === "") return "";
  if (typeof val === "number") {
    try {
      const d = XLSX.SSF.parse_date_code(val);
      if (d) return `${d.y}-${String(d.m).padStart(2, "0")}`;
    } catch {}
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 7);
  const mdy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (mdy) return `${mdy[3]}-${mdy[1].padStart(2, "0")}`;
  return s.slice(0, 7);
}

function parseAmount(val: unknown): number | null {
  if (val == null || val === "") return null;
  if (typeof val === "number") return val;
  const n = parseFloat(String(val).replace(/[$,\s]/g, ""));
  return isNaN(n) ? null : n;
}

function matchGroup(name: string, groups: Group[]): Group | null {
  const n = (name ?? "").toLowerCase().trim();
  if (!n) return null;
  return (
    groups.find(g => g.name.toLowerCase() === n) ??
    groups.find(g => g.name.toLowerCase().includes(n) || n.includes(g.name.toLowerCase())) ??
    null
  );
}

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

// ── Component ───────────────────────────────────────────────────────────────
export function CommissionImportDialog({ open, onOpenChange, groups, onImported }: ImportDialogProps) {
  const { getToken } = useAuth();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>("upload");
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState("");
  const [detected, setDetected] = useState<DetectedRow[]>([]);
  const [skipped, setSkipped] = useState(0);
  const [unmatchedGroups, setUnmatchedGroups] = useState<string[]>([]);
  const [importCount, setImportCount] = useState(0);
  const [detectedHeaders, setDetectedHeaders] = useState<string[]>([]);
  const [mappedFields, setMappedFields] = useState<Record<string, string>>({});

  const reset = useCallback(() => {
    setStep("upload");
    setDragging(false);
    setFileName("");
    setDetected([]);
    setSkipped(0);
    setUnmatchedGroups([]);
    setImportCount(0);
    setDetectedHeaders([]);
    setMappedFields({});
  }, []);

  const close = () => { onOpenChange(false); setTimeout(reset, 300); };

  const parseFile = useCallback(async (file: File) => {
    const ab = await file.arrayBuffer();
    const wb = XLSX.read(ab, { type: "array", cellDates: false });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { header: 1, defval: "", raw: true }) as unknown[][];

    if (!raw.length) return;

    // Find the header row — scan first 15 rows for the one with the most
    // column-name-like cells (non-numeric strings that match field keywords).
    const FIELD_KW = [
      "carrier", "commission", "holder", "account", "amount", "total",
      "statement", "date", "period", "month", "group", "employer", "client",
      "notes", "benefit", "plan", "policy", "insurer", "payee", "agent",
    ];
    let headerRowIdx = 0;
    let bestScore = -1;
    for (let i = 0; i < Math.min(15, raw.length); i++) {
      const cells = (raw[i] as unknown[]).map(c => String(c ?? "").toLowerCase().trim());
      let score = 0;
      for (const cell of cells) {
        if (!cell || typeof (raw[i] as unknown[])[0] === "number") continue;
        if (FIELD_KW.some(kw => cell.includes(kw))) score++;
      }
      if (score > bestScore) { bestScore = score; headerRowIdx = i; }
    }

    // De-dup / clean headers from the detected header row
    const rawHdrs = (raw[headerRowIdx] as unknown[]).map(h => String(h ?? "").trim());
    const seen = new Set<string>();
    const headers: string[] = [];
    const keepIdx: number[] = [];
    rawHdrs.forEach((h, i) => {
      if (!h) return;
      let name = h;
      let n = 2;
      while (seen.has(name)) name = `${h} (${n++})`;
      seen.add(name);
      headers.push(name);
      keepIdx.push(i);
    });

    const rows = raw.slice(headerRowIdx + 1).map(row => {
      const r: Record<string, unknown> = {};
      headers.forEach((h, i) => { r[h] = (row as unknown[])[keepIdx[i]]; });
      return r;
    });

    const map = detectColumns(headers);
    const missingUnmatched: string[] = [];
    let skip = 0;

    const good: DetectedRow[] = [];
    for (const row of rows) {
      const carrier = map.carrier !== NONE ? String(row[map.carrier] ?? "").trim() : "";
      const amount  = map.amount  !== NONE ? parseAmount(row[map.amount]) : null;
      const period  = map.period  !== NONE ? normalizePeriod(row[map.period]) : "";

      // Skip totals / summary rows (carrier === "" and amount is big or row looks like header)
      if (!carrier && amount == null) { skip++; continue; }
      if (!carrier || amount == null || !period) { skip++; continue; }
      if (amount <= 0) { skip++; continue; }

      const groupRaw = map.groupName !== NONE ? String(row[map.groupName] ?? "").trim() : "";
      const matched  = matchGroup(groupRaw, groups);
      const notes    = map.notes !== NONE ? String(row[map.notes] ?? "").trim() : undefined;

      if (!matched && groupRaw) {
        // Don't fall back to groups[0] — skip and flag so the user knows
        if (!missingUnmatched.includes(groupRaw)) missingUnmatched.push(groupRaw);
        skip++;
        continue;
      }

      // If no group column at all, use first group as default
      const groupId   = matched?.id   ?? groups[0]?.id   ?? 0;
      const groupName = matched?.name ?? groups[0]?.name  ?? "Unknown";

      if (!groupId) { skip++; continue; }

      good.push({ carrier, amount, period, groupId, groupName, notes: notes || undefined });
    }

    setFileName(file.name);
    setDetected(good);
    setSkipped(skip);
    setUnmatchedGroups(missingUnmatched);
    setDetectedHeaders(headers);
    setMappedFields({
      carrier: map.carrier !== NONE ? map.carrier : "",
      amount: map.amount !== NONE ? map.amount : "",
      period: map.period !== NONE ? map.period : "",
      groupName: map.groupName !== NONE ? map.groupName : "",
      notes: map.notes !== NONE ? map.notes : "",
    });
    setStep("confirm");
  }, [groups]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) parseFile(file);
  }, [parseFile]);

  const handleFile = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) parseFile(file);
  }, [parseFile]);

  const doImport = useCallback(async () => {
    if (!detected.length) return;
    setStep("importing");
    try {
      const token = await getToken();
      const res = await fetch(`${BASE}/api/commissions/bulk`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rows: detected }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { imported } = await res.json();
      setImportCount(imported);
      setStep("done");
      onImported();
    } catch {
      toast({ title: "Import failed", description: "Could not reach the server. Please try again.", variant: "destructive" });
      setStep("confirm");
    }
  }, [detected, getToken, onImported, toast]);

  // Derived summary
  const carriers = [...new Set(detected.map(r => r.carrier))];
  const periods  = [...new Set(detected.map(r => r.period))].sort();
  const total    = detected.reduce((s, r) => s + r.amount, 0);

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) close(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            <span>Import Commission Statement</span>
            <Button variant="ghost" size="icon" className="h-6 w-6 text-slate-400" onClick={close}>
              <X className="h-4 w-4" />
            </Button>
          </DialogTitle>
        </DialogHeader>

        {/* ── STEP 1: UPLOAD ── */}
        {step === "upload" && (
          <div
            className={`border-2 border-dashed rounded-xl transition-colors cursor-pointer mt-2 ${dragging ? "border-[#5333FC] bg-violet-50" : "border-slate-200 hover:border-slate-300"}`}
            onDragOver={e => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
              <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mb-4">
                <Upload className="h-5 w-5 text-slate-500" />
              </div>
              <p className="text-sm font-medium text-slate-700 mb-1">Drop your statement here</p>
              <p className="text-xs text-slate-400">Excel (.xlsx, .xls) or CSV — any format</p>
            </div>
            <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleFile} />
          </div>
        )}

        {/* ── STEP 2: CONFIRM ── */}
        {step === "confirm" && (
          <div className="space-y-4 mt-2">
            {/* File pill */}
            <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
              <FileSpreadsheet className="h-5 w-5 text-[#5333FC] shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-800 truncate">{fileName}</p>
                <p className="text-xs text-slate-500">{detected.length + skipped} rows read</p>
              </div>
            </div>

            {detected.length === 0 ? (
              /* ── Nothing detected — show what columns were found ── */
              <div className="space-y-4">
                <div className="flex gap-2 p-4 bg-red-50 border border-red-100 rounded-lg text-xs text-red-700">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold mb-1">Couldn't auto-read this file.</p>
                    <p>The columns below were found. Please tell me which ones are your <strong>Carrier Name</strong>, <strong>Total Commission</strong>, and <strong>Statement Date</strong> — I'll add them and it'll work next time.</p>
                  </div>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-2">Columns found in your file</p>
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                    {detectedHeaders.filter(Boolean).map(h => {
                      const isMapped = Object.values(mappedFields).includes(h);
                      return (
                        <span key={h} className={`text-xs px-2.5 py-0.5 rounded-full border ${isMapped ? "bg-violet-50 text-violet-700 border-violet-100" : "bg-slate-50 text-slate-600 border-slate-200"}`}>
                          {h}
                        </span>
                      );
                    })}
                  </div>
                  <p className="text-xs text-slate-400 mt-2">Purple = auto-matched · Grey = unrecognized</p>
                </div>
                <div className="flex justify-end">
                  <Button variant="outline" size="sm" onClick={reset}>Try Another File</Button>
                </div>
              </div>
            ) : (
              /* ── Records detected — normal confirm flow ── */
              <>
                {/* Summary stats */}
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: "Records", value: detected.length.toLocaleString() },
                    { label: "Total", value: fmt(total) },
                    { label: "Period", value: periods.length === 0 ? "—" : periods.length === 1 ? periods[0] : `${periods[0]} – ${periods[periods.length - 1]}` },
                  ].map(s => (
                    <div key={s.label} className="bg-slate-50 rounded-lg p-3 border border-slate-100 text-center">
                      <p className="text-xs text-slate-500 mb-0.5">{s.label}</p>
                      <p className="text-sm font-semibold text-slate-900">{s.value}</p>
                    </div>
                  ))}
                </div>

                {/* Carriers */}
                {carriers.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-2">Carriers detected</p>
                    <div className="flex flex-wrap gap-1.5">
                      {carriers.map(c => (
                        <span key={c} className="text-xs bg-violet-50 text-violet-700 border border-violet-100 px-2.5 py-0.5 rounded-full">{c}</span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Preview rows */}
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-2">Preview</p>
                  <div className="rounded-lg border border-slate-200 overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2 text-left font-medium text-slate-500">Group</th>
                          <th className="px-3 py-2 text-left font-medium text-slate-500">Carrier</th>
                          <th className="px-3 py-2 text-left font-medium text-slate-500">Period</th>
                          <th className="px-3 py-2 text-right font-medium text-slate-500">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detected.slice(0, 6).map((r, i) => (
                          <tr key={i} className="bg-white">
                            <td className="px-3 py-2 text-slate-700 max-w-[100px] truncate">{r.groupName}</td>
                            <td className="px-3 py-2 text-slate-600">{r.carrier}</td>
                            <td className="px-3 py-2 text-slate-500 font-mono">{r.period}</td>
                            <td className="px-3 py-2 text-right font-semibold text-slate-900">{fmt(r.amount)}</td>
                          </tr>
                        ))}
                        {detected.length > 6 && (
                          <tr className="bg-slate-50">
                            <td colSpan={4} className="px-3 py-2 text-center text-slate-400">+{detected.length - 6} more rows</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Warnings */}
                {(skipped > 0 || unmatchedGroups.length > 0) && (
                  <div className="flex gap-2 p-3 bg-amber-50 border border-amber-100 rounded-lg text-xs text-amber-700">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      {skipped > 0 && <p>{skipped} rows skipped (missing carrier, amount, or date).</p>}
                      {unmatchedGroups.length > 0 && (
                        <p>{unmatchedGroups.length} group name(s) not matched — assigned to first available group.</p>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-3 pt-1">
                  <Button variant="outline" size="sm" onClick={reset}>Back</Button>
                  <Button size="sm" className="bg-[#5333FC] hover:bg-[#4528d4] min-w-[120px]" onClick={doImport}>
                    Import {detected.length} Records
                  </Button>
                </div>
              </>
            )}
          </div>
        )}

        {/* ── IMPORTING ── */}
        {step === "importing" && (
          <div className="flex flex-col items-center justify-center py-12 gap-4">
            <div className="w-10 h-10 rounded-full border-2 border-[#5333FC] border-t-transparent animate-spin" />
            <p className="text-sm text-slate-500">Importing {detected.length} records…</p>
          </div>
        )}

        {/* ── DONE ── */}
        {step === "done" && (
          <div className="flex flex-col items-center justify-center py-10 gap-4 text-center">
            <div className="w-14 h-14 rounded-full bg-emerald-50 flex items-center justify-center">
              <CheckCircle2 className="h-7 w-7 text-emerald-600" />
            </div>
            <div>
              <p className="text-lg font-semibold text-slate-900">{importCount.toLocaleString()} records imported</p>
              <p className="text-sm text-slate-500 mt-1">Your commission dashboard has been updated.</p>
            </div>
            <Button size="sm" className="mt-2 bg-[#5333FC] hover:bg-[#4528d4]" onClick={close}>Done</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
