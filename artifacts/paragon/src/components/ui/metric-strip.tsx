import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface MetricItem {
  label: string;
  value: string | number;
  urgent?: boolean;
  loading?: boolean;
  sub?: string;
}

interface MetricStripProps {
  metrics: MetricItem[];
  loading?: boolean;
  className?: string;
}

export function MetricStrip({ metrics, loading, className }: MetricStripProps) {
  return (
    <div
      className={cn(
        "bg-white border border-slate-200/50 rounded-xl grid divide-x divide-slate-100",
        className
      )}
      style={{ gridTemplateColumns: `repeat(${metrics.length}, minmax(0, 1fr))` }}
    >
      {metrics.map((m) => (
        <div key={m.label} className="px-4 py-3">
          <div className="text-[9.5px] font-semibold text-slate-400/90 uppercase tracking-[0.12em] mb-1.5">
            {m.label}
          </div>
          {loading || m.loading ? (
            <Skeleton className="h-6 w-16" />
          ) : (
            <div
              className={cn(
                "text-[20px] font-semibold tracking-tight leading-none tabular-nums",
                m.urgent ? "text-amber-600" : "text-slate-900"
              )}
            >
              {m.value}
            </div>
          )}
          {m.sub && !loading && !m.loading && (
            <div className="text-[11px] text-slate-400 mt-1">{m.sub}</div>
          )}
        </div>
      ))}
    </div>
  );
}
