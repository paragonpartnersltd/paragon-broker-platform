import { useState, useMemo } from "react";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useListRenewals } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { CalendarDays, CalendarClock, DollarSign, Users, AlertCircle } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { MetricStrip } from "@/components/ui/metric-strip";
import { ListCard, ListRow, RowIcon, RowMeta, ListEmpty, ListRowSkeleton } from "@/components/ui/list-card";
import { Toolbar, ToolbarSelect } from "@/components/ui/toolbar";
import { cn } from "@/lib/utils";

const WINDOW_OPTIONS = [
  { label: "Next 30 Days",  value: "30" },
  { label: "Next 60 Days",  value: "60" },
  { label: "Next 90 Days",  value: "90" },
  { label: "Next 6 Months", value: "180" },
  { label: "All Upcoming",  value: "all" },
];

const STATUS_OPTIONS = [
  { label: "All Statuses", value: "all" },
  { label: "RFP",          value: "rfp" },
  { label: "Quoting",      value: "quoting" },
  { label: "Proposal",     value: "proposal" },
  { label: "Sold",         value: "sold" },
  { label: "In-Force",     value: "in_force" },
];

const STATUS_LABELS: Record<string, string> = {
  rfp: "RFP", quoting: "Quoting", proposal: "Proposal", sold: "Sold", in_force: "In-Force",
};

function formatCompact(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(0)}K`;
  return `$${value.toLocaleString()}`;
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function daysUntil(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const target = new Date(dateStr); target.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - today.getTime()) / 86_400_000);
}

function daysLabel(days: number | null): string {
  if (days === null) return "—";
  if (days === 0) return "Today";
  if (days < 0) return `${Math.abs(days)}d ago`;
  return `${days}d`;
}

export default function Renewals() {
  usePageTitle("Renewals");
  const [window, setWindow] = useState("90");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const params = window === "all" ? {} : { daysAhead: parseInt(window, 10) };
  const { data: renewals, isLoading } = useListRenewals(params);

  const filtered = useMemo(() => {
    if (!renewals) return [];
    return renewals.filter((r) => {
      const matchesSearch =
        !search ||
        r.employerName.toLowerCase().includes(search.toLowerCase()) ||
        (r.assignedRep?.toLowerCase().includes(search.toLowerCase()) ?? false);
      const matchesStatus = statusFilter === "all" || r.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [renewals, search, statusFilter]);

  const totalPremium  = useMemo(() => filtered.reduce((s, r) => s + r.annualPremium, 0), [filtered]);
  const totalLives    = useMemo(() => filtered.reduce((s, r) => s + (r.totalLives ?? 0), 0), [filtered]);
  const urgentCount   = useMemo(() => filtered.filter((r) => { const d = daysUntil(r.effectiveDate); return d !== null && d <= 30; }).length, [filtered]);

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Overview"
        title="Renewals"
        description="Upcoming renewal pipeline across your book of business"
      />

      <MetricStrip
        loading={isLoading}
        metrics={[
          { label: "Total Renewals",  value: filtered.length.toString() },
          { label: "Premium at Risk", value: formatCompact(totalPremium) },
          { label: "Total Lives",     value: totalLives.toLocaleString() },
          { label: "Due in 30 Days",  value: urgentCount.toString(), urgent: urgentCount > 0 },
        ]}
      />

      <Toolbar
        search={{ value: search, onChange: setSearch, placeholder: "Search by group or rep…" }}
        filters={
          <>
            <ToolbarSelect value={statusFilter} onValueChange={setStatusFilter} options={STATUS_OPTIONS} />
            <ToolbarSelect value={window} onValueChange={setWindow} options={WINDOW_OPTIONS} />
          </>
        }
      />

      {isLoading ? (
        <ListRowSkeleton count={5} />
      ) : filtered.length === 0 ? (
        <ListCard>
          <ListEmpty
            icon={CalendarClock}
            title="No renewals match your filters"
            description="Try adjusting the time window or status filter."
          />
        </ListCard>
      ) : (
        <ListCard>
          {filtered.map((renewal) => {
            const days    = daysUntil(renewal.effectiveDate);
            const isUrgent = days !== null && days <= 30;
            const subtitleParts = [
              formatDate(renewal.effectiveDate),
              renewal.linesOfBusiness,
              renewal.assignedRep,
            ].filter(Boolean);

            return (
              <ListRow
                key={renewal.id}
                leading={<RowIcon icon={CalendarDays} urgent={isUrgent} />}
                title={renewal.employerName}
                badge={<StatusBadge status={renewal.status} label={STATUS_LABELS[renewal.status]} />}
                subtitle={subtitleParts.join(" · ")}
                meta={
                  <div className="flex items-center gap-5">
                    <RowMeta
                      primary={formatCompact(renewal.annualPremium)}
                      secondary={renewal.totalLives ? `${renewal.totalLives.toLocaleString()} lives` : undefined}
                    />
                    <div
                      className={cn(
                        "text-[13px] font-semibold tabular-nums min-w-[44px] text-right",
                        isUrgent ? "text-amber-600" : "text-slate-400"
                      )}
                    >
                      {daysLabel(days)}
                    </div>
                  </div>
                }
                trailing={null}
              />
            );
          })}
        </ListCard>
      )}
    </div>
  );
}
