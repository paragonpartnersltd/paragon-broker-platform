import { cn } from "@/lib/utils";

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function PageHeader({ eyebrow, title, description, action, className }: PageHeaderProps) {
  return (
    <div className={cn("flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2.5 pb-1", className)}>
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-[9.5px] font-semibold text-slate-400/90 uppercase tracking-[0.12em] mb-1">
            {eyebrow}
          </p>
        )}
        <h1 className="text-[19px] font-semibold text-slate-900 tracking-tight leading-tight">
          {title}
        </h1>
        {description && (
          <p className="text-[12.5px] text-slate-500 mt-1 leading-snug max-w-xl">
            {description}
          </p>
        )}
      </div>
      {action && (
        <div className="flex items-center gap-2 flex-shrink-0">{action}</div>
      )}
    </div>
  );
}
