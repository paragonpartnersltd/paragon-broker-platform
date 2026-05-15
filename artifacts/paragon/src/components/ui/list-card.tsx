import { Link } from "wouter";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

// ── Outer container ──────────────────────────────────────────────────────────
export function ListCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("bg-white border border-slate-200/50 rounded-xl overflow-hidden divide-y divide-slate-100/80", className)}>
      {children}
    </div>
  );
}

// ── Empty state inside a ListCard ────────────────────────────────────────────
export function ListEmpty({
  icon: Icon,
  title,
  description,
}: {
  icon: React.ElementType;
  title: string;
  description?: string;
}) {
  return (
    <div className="py-14 flex flex-col items-center text-center">
      <div className="w-9 h-9 rounded-lg bg-slate-50 flex items-center justify-center mb-3">
        <Icon className="h-4 w-4 text-slate-400" />
      </div>
      <p className="text-[13.5px] font-medium text-slate-700">{title}</p>
      {description && (
        <p className="text-[12px] text-slate-400 mt-1 max-w-xs leading-relaxed">{description}</p>
      )}
    </div>
  );
}

// ── Icon container ───────────────────────────────────────────────────────────
export function RowIcon({
  icon: Icon,
  urgent,
  accent,
}: {
  icon: React.ElementType;
  urgent?: boolean;
  accent?: "violet" | "amber" | "emerald" | "blue";
}) {
  const palette = urgent
    ? "bg-amber-50 text-amber-500"
    : accent === "violet"
    ? "bg-violet-50 text-violet-500"
    : accent === "emerald"
    ? "bg-emerald-50 text-emerald-500"
    : accent === "blue"
    ? "bg-blue-50 text-blue-500"
    : "bg-slate-50 text-slate-400";

  return (
    <div className={cn("w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0", palette)}>
      <Icon className="h-[14px] w-[14px]" />
    </div>
  );
}

// ── Right-aligned meta ───────────────────────────────────────────────────────
export function RowMeta({
  primary,
  secondary,
}: {
  primary: React.ReactNode;
  secondary?: React.ReactNode;
}) {
  return (
    <div className="text-right">
      <div className="text-[13px] font-medium text-slate-700 tabular-nums leading-snug">{primary}</div>
      {secondary && (
        <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">{secondary}</div>
      )}
    </div>
  );
}

// ── Individual row ────────────────────────────────────────────────────────────
interface ListRowProps {
  href?: string;
  onClick?: () => void;
  leading?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  meta?: React.ReactNode;
  trailing?: React.ReactNode;
  className?: string;
}

export function ListRow({
  href,
  onClick,
  leading,
  title,
  subtitle,
  badge,
  meta,
  trailing,
  className,
}: ListRowProps) {
  const hasAction = !!(href || onClick);
  const baseClass = cn(
    "flex items-center gap-3 px-3.5 py-2 min-h-[44px] transition-colors group",
    hasAction && "cursor-pointer hover:bg-slate-50/70",
    className
  );

  const inner = (
    <>
      {leading && <div className="shrink-0">{leading}</div>}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap leading-snug">
          <span className="text-[13.5px] font-medium text-slate-900 truncate">{title}</span>
          {badge}
        </div>
        {subtitle !== undefined && subtitle !== null && subtitle !== "" && (
          <div className="text-[12px] text-slate-500 mt-0.5 leading-snug truncate">{subtitle}</div>
        )}
      </div>
      {meta && <div className="shrink-0 hidden sm:block">{meta}</div>}
      {trailing !== undefined
        ? trailing
        : hasAction
        ? (
          <ChevronRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-slate-400 transition-colors shrink-0" />
        )
        : null}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={baseClass}>
        {inner}
      </Link>
    );
  }
  if (onClick) {
    return (
      <div onClick={onClick} className={baseClass} role="button" tabIndex={0}>
        {inner}
      </div>
    );
  }
  return <div className={baseClass}>{inner}</div>;
}

// ── Skeleton loader row ──────────────────────────────────────────────────────
export function ListRowSkeleton({ count = 5 }: { count?: number }) {
  return (
    <ListCard>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-3.5 py-2 min-h-[44px]">
          <div className="w-7 h-7 rounded-lg bg-slate-100 animate-pulse shrink-0" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 bg-slate-100 rounded animate-pulse w-48" />
            <div className="h-2.5 bg-slate-100 rounded animate-pulse w-32" />
          </div>
          <div className="h-3 bg-slate-100 rounded animate-pulse w-20 hidden sm:block" />
        </div>
      ))}
    </ListCard>
  );
}

// ── Aliases (operational vocabulary) ─────────────────────────────────────────
// `OperationalRow` is the named primitive for all list/workflow rows across Paragon OS.
// It is the same component as `ListRow` — use either name.
export const OperationalRow = ListRow;
export const OperationalList = ListCard;
