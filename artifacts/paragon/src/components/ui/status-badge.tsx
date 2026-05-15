import { cn } from "@/lib/utils";

type StatusVariant =
  | "draft"
  | "pending"
  | "under_review"
  | "in_review"
  | "sent"
  | "submitted"
  | "responded"
  | "active"
  | "sold"
  | "paid"
  | "completed"
  | "closed"
  | "published"
  | "not_renewing"
  | "disputed"
  | "carrier_review"
  | "pending_review"
  | "in_force"
  | "rfp"
  | "quoting"
  | "proposal"
  | string;

const STATUS_STYLES: Record<string, string> = {
  draft:          "bg-slate-100 text-slate-600 border-slate-200",
  pending:        "bg-amber-50  text-amber-700  border-amber-200",
  pending_review: "bg-amber-50  text-amber-700  border-amber-200",
  under_review:   "bg-blue-50   text-blue-700   border-blue-200",
  in_review:      "bg-blue-50   text-blue-700   border-blue-200",
  carrier_review: "bg-blue-50   text-blue-700   border-blue-200",
  sent:           "bg-violet-50 text-violet-700 border-violet-200",
  submitted:      "bg-violet-50 text-violet-700 border-violet-200",
  rfp:            "bg-violet-50 text-violet-700 border-violet-200",
  quoting:        "bg-sky-50    text-sky-700    border-sky-200",
  proposal:       "bg-indigo-50 text-indigo-700 border-indigo-200",
  responded:      "bg-teal-50   text-teal-700   border-teal-200",
  active:         "bg-emerald-50 text-emerald-700 border-emerald-200",
  sold:           "bg-emerald-50 text-emerald-700 border-emerald-200",
  paid:           "bg-emerald-50 text-emerald-700 border-emerald-200",
  completed:      "bg-emerald-50 text-emerald-700 border-emerald-200",
  in_force:       "bg-emerald-50 text-emerald-700 border-emerald-200",
  published:      "bg-emerald-50 text-emerald-700 border-emerald-200",
  not_renewing:   "bg-rose-50   text-rose-700   border-rose-200",
  disputed:       "bg-rose-50   text-rose-700   border-rose-200",
  closed:         "bg-slate-100 text-slate-500  border-slate-200",
};

const STATUS_LABELS: Record<string, string> = {
  draft:          "Draft",
  pending:        "Pending",
  pending_review: "Pending Review",
  under_review:   "In Review",
  in_review:      "In Review",
  carrier_review: "Carrier Review",
  sent:           "Sent",
  submitted:      "Submitted",
  rfp:            "RFP Sent",
  quoting:        "Quoting",
  proposal:       "Proposal",
  responded:      "Responded",
  active:         "Active",
  sold:           "Sold",
  paid:           "Paid",
  completed:      "Completed",
  in_force:       "In-Force",
  published:      "Published",
  not_renewing:   "Not Renewing",
  disputed:       "Disputed",
  closed:         "Closed",
};

interface StatusBadgeProps {
  status: StatusVariant;
  label?: string;
  className?: string;
}

export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  const style = STATUS_STYLES[status] ?? "bg-slate-100 text-slate-600 border-slate-200";
  const displayLabel = label ?? STATUS_LABELS[status] ?? status;

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold border leading-none",
        style,
        className
      )}
    >
      {displayLabel}
    </span>
  );
}
