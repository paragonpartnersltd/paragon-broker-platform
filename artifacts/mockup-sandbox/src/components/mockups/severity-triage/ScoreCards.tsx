export function ScoreCards() {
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
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-1.5 rounded-full bg-red-500" />
            <div>
              <div className="text-2xl font-bold leading-none text-red-600">{critical}</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">Critical</div>
            </div>
          </div>
          <div className="h-8 w-px bg-border" />
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-1.5 rounded-full bg-amber-400" />
            <div>
              <div className="text-2xl font-bold leading-none text-amber-600">{warning}</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">Warning</div>
            </div>
          </div>
          <div className="h-8 w-px bg-border" />
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-1.5 rounded-full bg-blue-400" />
            <div>
              <div className="text-2xl font-bold leading-none text-blue-600">{info}</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">Info</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
