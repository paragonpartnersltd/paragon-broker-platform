export function SeverityRows() {
  const critical = 3;
  const warning = 7;
  const info = 12;
  const total = critical + warning + info;

  const rows = [
    { label: "Critical", count: critical, color: "bg-red-500", text: "text-red-700", track: "bg-red-100" },
    { label: "Warning",  count: warning,  color: "bg-amber-400", text: "text-amber-700", track: "bg-amber-100" },
    { label: "Info",     count: info,     color: "bg-blue-400", text: "text-blue-700", track: "bg-blue-100" },
  ];

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-8">
      <div className="w-full max-w-lg border border-border rounded-xl bg-card shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Severity Triage</span>
          <span className="text-xs text-muted-foreground">{total} findings</span>
        </div>
        <div className="flex flex-col gap-2.5">
          {rows.map(({ label, count, color, text, track }) => (
            <div key={label} className="flex items-center gap-3">
              <span className={`w-16 text-xs font-semibold ${text}`}>{label}</span>
              <div className={`flex-1 rounded-full h-2 ${track}`}>
                <div
                  className={`${color} h-2 rounded-full transition-all`}
                  style={{ width: `${(count / total) * 100}%` }}
                />
              </div>
              <span className={`w-5 text-right text-sm font-bold ${text}`}>{count}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
