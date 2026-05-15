export function StatPills() {
  const critical = 3;
  const warning = 7;
  const info = 12;
  const total = critical + warning + info;

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-8">
      <div className="w-full max-w-lg border border-border rounded-xl bg-card shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Severity Triage</span>
          <span className="text-xs text-muted-foreground">{total} findings</span>
        </div>
        <div className="flex gap-3">
          <div className="flex-1 flex flex-col items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 py-4 px-3">
            <span className="text-3xl font-bold text-red-600">{critical}</span>
            <span className="text-xs font-semibold uppercase tracking-wider text-red-500">Critical</span>
          </div>
          <div className="flex-1 flex flex-col items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 py-4 px-3">
            <span className="text-3xl font-bold text-amber-600">{warning}</span>
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-500">Warning</span>
          </div>
          <div className="flex-1 flex flex-col items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 py-4 px-3">
            <span className="text-3xl font-bold text-blue-600">{info}</span>
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-500">Info</span>
          </div>
        </div>
      </div>
    </div>
  );
}
