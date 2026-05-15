import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  dashed?: boolean;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  dashed = false,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "bg-white rounded-2xl border border-slate-200/80 py-16 px-6 text-center",
        dashed && "border-dashed",
        className
      )}
    >
      {Icon && (
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-slate-50 mb-4">
          <Icon className="h-6 w-6 text-slate-300" />
        </div>
      )}
      <p className="font-semibold text-slate-700 text-[15px] mb-1">{title}</p>
      {description && (
        <p className="text-sm text-slate-400 max-w-sm mx-auto">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
