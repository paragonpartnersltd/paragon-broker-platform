import {
  useGetControlTowerSummary,
  useGetCarrierLeaderboard,
  useGetControlTowerExceptions,
  useGetControlTowerRenewals,
  useSeedControlTowerData,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  Briefcase,
  Users,
  Percent,
  AlertCircle,
  FileText,
  Clock,
  TrendingUp,
  TrendingDown,
  Minus,
  Database,
  Activity,
  AlertTriangle,
  ChevronRight,
  ClipboardList,
  CalendarClock,
  Copy,
  Eye,
  Check,
  Trash2,
  BellOff,
  Mail,
  ExternalLink,
} from "lucide-react";
import { useUser } from "@clerk/react";
import { useProfile, type UserRole } from "@/hooks/useProfile";
import DashboardHeader from "@/components/DashboardHeader";
import { useState } from "react";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useToast } from "@/hooks/use-toast";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";

function formatCompact(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(0)}K`;
  return `$${value.toLocaleString()}`;
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "N/A";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function daysUntil(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const d = new Date(dateStr).getTime();
  const now = Date.now();
  return Math.ceil((d - now) / (1000 * 60 * 60 * 24));
}

const STAGE_LABELS: Record<string, string> = {
  rfp: "RFP Sent",
  quoting: "Quoting",
  proposal: "Proposal",
  sold: "Sold",
  in_force: "In-Force",
};

// ── Carrier badge: 2-letter colored square ────────────────────────────────────
const CARRIER_THEME: Record<string, { bg: string; text: string; bar: string; barText: string }> = {
  bluecross: { bg: "bg-blue-100",  text: "text-blue-700",   bar: "bg-blue-500",   barText: "text-blue-700" },
  bcbs:      { bg: "bg-blue-100",  text: "text-blue-700",   bar: "bg-blue-500",   barText: "text-blue-700" },
  aetna:     { bg: "bg-red-100",   text: "text-red-700",    bar: "bg-slate-400",  barText: "text-slate-700" },
  cigna:     { bg: "bg-green-100", text: "text-green-700",  bar: "bg-amber-400",  barText: "text-amber-700" },
  uhc:       { bg: "bg-blue-50",   text: "text-blue-800",   bar: "bg-emerald-500", barText: "text-emerald-700" },
  united:    { bg: "bg-blue-50",   text: "text-blue-800",   bar: "bg-emerald-500", barText: "text-emerald-700" },
  guardian:  { bg: "bg-slate-100", text: "text-slate-700",  bar: "bg-slate-400",  barText: "text-slate-700" },
  humana:    { bg: "bg-emerald-100", text: "text-emerald-700", bar: "bg-emerald-500", barText: "text-emerald-700" },
  default:   { bg: "bg-slate-100", text: "text-slate-700",  bar: "bg-slate-400",  barText: "text-slate-700" },
};

function carrierTheme(name: string) {
  const k = name.toLowerCase().replace(/\s+/g, "");
  for (const [key, theme] of Object.entries(CARRIER_THEME)) {
    if (k.includes(key)) return theme;
  }
  return CARRIER_THEME.default;
}

function carrierInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

// ── KPI definitions ───────────────────────────────────────────────────────────
type KpiDef = {
  key: string;
  label: string;
  value: string;
  icon: typeof Briefcase;
  iconBg: string;
  iconColor: string;
  badge?: { text: string; tone: "emerald" | "slate" | "red" | "amber"; icon?: typeof TrendingUp };
};

const KPI_REGISTRY: Record<string, Omit<KpiDef, "value" | "badge">> = {
  premium:    { key: "premium",    label: "Total Book Premium",  icon: Briefcase,     iconBg: "bg-violet-50",  iconColor: "text-violet-600" },
  groups:     { key: "groups",     label: "Active Groups",       icon: Users,         iconBg: "bg-indigo-50",  iconColor: "text-indigo-600" },
  renewals:   { key: "renewals",   label: "Renewals — 30 Days",  icon: CalendarClock, iconBg: "bg-amber-50",   iconColor: "text-amber-600" },
  rfps:       { key: "rfps",       label: "Open RFPs",           icon: FileText,      iconBg: "bg-orange-50",  iconColor: "text-orange-600" },
  commission: { key: "commission", label: "Commission YTD",      icon: Percent,       iconBg: "bg-emerald-50", iconColor: "text-emerald-600" },
  actions:    { key: "actions",    label: "Open Actions",        icon: AlertCircle,   iconBg: "bg-red-50",     iconColor: "text-red-600" },
};

function buildKpis(
  role: UserRole,
  summary: {
    totalPremium: number;
    activeCases: number;
    pipelineValue: number;
    commissionYTD: number;
    openExceptions: number;
    pipelineCaseCount: number;
    renewals30: number;
    openRfps: number;
  } | null | undefined,
): KpiDef[] {
  if (!summary) return [];

  const make = (key: keyof typeof KPI_REGISTRY, value: string, badge?: KpiDef["badge"]): KpiDef => ({
    ...KPI_REGISTRY[key],
    value,
    badge,
  });

  switch (role) {
    case "broker":
      return [
        make("premium",    formatCompact(summary.totalPremium)),
        make("groups",     String(summary.activeCases),   summary.pipelineCaseCount > 0 ? { text: `+${summary.pipelineCaseCount} in pipeline`, tone: "slate" } : undefined),
        make("renewals",   String(summary.renewals30)),
        make("rfps",       String(summary.openRfps)),
        make("commission", formatCompact(summary.commissionYTD)),
        make("actions",    String(summary.openExceptions), summary.openExceptions > 0 ? { text: "Needs review", tone: "red" } : undefined),
      ];
    case "account_manager":
      return [
        make("groups",   String(summary.activeCases)),
        make("renewals", String(summary.renewals30)),
        make("rfps",     String(summary.openRfps)),
        make("actions",  String(summary.openExceptions), summary.openExceptions > 0 ? { text: "Needs review", tone: "red" } : undefined),
      ];
    case "rep":
    case "admin":
      return [
        make("premium",    formatCompact(summary.totalPremium)),
        make("groups",     String(summary.activeCases),   summary.pipelineCaseCount > 0 ? { text: `+${summary.pipelineCaseCount} in pipeline`, tone: "slate" } : undefined),
        make("renewals",   String(summary.renewals30)),
        make("rfps",       String(summary.openRfps)),
        make("commission", formatCompact(summary.commissionYTD)),
        make("actions",    String(summary.openExceptions), summary.openExceptions > 0 ? { text: "Needs review", tone: "red" } : undefined),
      ];
  }
}

function sectionVisible(section: string, role: UserRole): boolean {
  const visibility: Record<string, UserRole[]> = {
    carriers: ["broker", "rep", "admin"],
    actions: ["broker", "account_manager", "rep", "admin"],
    renewals: ["broker", "account_manager", "rep", "admin"],
  };
  return (visibility[section] ?? []).includes(role);
}

// ── KPI Stat Strip ────────────────────────────────────────────────────────────
function KpiStrip({
  kpis,
  loading,
  onAction,
}: {
  kpis: KpiDef[];
  loading: boolean;
  onAction: (action: string, label: string, value: string) => void;
}) {
  const accentColor: Record<string, string> = {
    red:     "text-red-500",
    amber:   "text-amber-500",
    emerald: "text-emerald-500",
    slate:   "text-slate-400",
  };

  return (
    <Card className="border-slate-200/60 shadow-sm">
      <CardContent className="p-0">
        <div className={`grid grid-cols-2 sm:grid-cols-3 ${kpis.length <= 4 ? "lg:grid-cols-4" : "lg:grid-cols-6"} divide-x divide-y divide-slate-100`}>
          {loading
            ? Array.from({ length: kpis.length || 4 }).map((_, i) => (
                <div key={i} className="px-6 py-5 space-y-2">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-7 w-16" />
                </div>
              ))
            : kpis.map((kpi) => (
                <ContextMenu key={kpi.key}>
                  <ContextMenuTrigger asChild>
                    <button
                      type="button"
                      className="px-6 py-5 text-left hover:bg-slate-50/60 transition-colors focus:outline-none"
                    >
                      <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
                        {kpi.label}
                      </div>
                      <div className="text-2xl md:text-3xl font-serif font-light text-slate-900 tracking-tight">
                        {kpi.value}
                      </div>
                      {kpi.badge && (
                        <div className={`text-xs mt-1.5 font-medium ${accentColor[kpi.badge.tone] ?? "text-slate-400"}`}>
                          {kpi.badge.text}
                        </div>
                      )}
                    </button>
                  </ContextMenuTrigger>
                  <ContextMenuContent className="w-56">
                    <ContextMenuLabel className="text-xs text-slate-400 font-normal uppercase tracking-wider">{kpi.label}</ContextMenuLabel>
                    <ContextMenuSeparator />
                    <ContextMenuItem onClick={() => onAction("view", kpi.label, kpi.value)}>
                      <Eye className="h-4 w-4 mr-2 text-slate-400" />
                      View related items
                    </ContextMenuItem>
                    <ContextMenuItem onClick={() => onAction("copy", kpi.label, kpi.value)}>
                      <Copy className="h-4 w-4 mr-2 text-slate-400" />
                      Copy value
                    </ContextMenuItem>
                  </ContextMenuContent>
                </ContextMenu>
              ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ── Service Queue (broker + account_manager) ──────────────────────────────────
type QueueItem = {
  id: string;
  type: "exception" | "renewal";
  priority: "critical" | "warning" | "info";
  title: string;
  detail: string;
  meta?: string;
  onDismiss: () => void;
  onSnooze?: () => void;
};

function ServiceQueueRow({ item }: { item: QueueItem }) {
  const dotClass = item.priority === "critical" ? "bg-red-400" : item.priority === "warning" ? "bg-amber-400" : "bg-slate-300";
  const tagClass = item.type === "renewal"
    ? "bg-amber-50 text-amber-700 border-amber-100"
    : item.priority === "critical"
      ? "bg-red-50 text-red-700 border-red-100"
      : "bg-slate-50 text-slate-600 border-slate-200";
  const tagLabel = item.type === "renewal" ? "Renewal" : item.priority === "critical" ? "Critical" : "Alert";

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className="flex items-center gap-4 px-6 py-3.5 hover:bg-slate-50/60 transition-colors cursor-pointer group">
          <div className={`w-1.5 h-1.5 rounded-full ${dotClass} flex-shrink-0`} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-0.5">
              <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium border ${tagClass}`}>
                {tagLabel}
              </span>
              <span className="text-sm font-medium text-slate-900 truncate">{item.title}</span>
            </div>
            <div className="text-xs text-slate-500 truncate">{item.detail}</div>
          </div>
          {item.meta && (
            <span className={`text-xs font-medium flex-shrink-0 ${item.priority === "critical" ? "text-red-500" : item.priority === "warning" ? "text-amber-500" : "text-slate-400"}`}>
              {item.meta}
            </span>
          )}
          <ChevronRight className="h-3.5 w-3.5 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" />
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        <ContextMenuLabel className="text-xs text-slate-400 font-normal uppercase tracking-wider truncate">{item.title}</ContextMenuLabel>
        <ContextMenuSeparator />
        <ContextMenuItem onClick={() => {}}>
          <Eye className="h-4 w-4 mr-2 text-slate-400" />
          {item.type === "renewal" ? "Open group" : "View details"}
        </ContextMenuItem>
        {item.type === "exception" && (
          <ContextMenuItem onClick={item.onDismiss}>
            <Check className="h-4 w-4 mr-2 text-slate-400" />
            Mark as resolved
          </ContextMenuItem>
        )}
        {item.onSnooze && (
          <ContextMenuItem onClick={item.onSnooze}>
            <BellOff className="h-4 w-4 mr-2 text-slate-400" />
            {item.type === "renewal" ? "Snooze 7 days" : "Snooze 24 hours"}
          </ContextMenuItem>
        )}
        <ContextMenuSeparator />
        <ContextMenuItem onClick={item.onDismiss} className="text-red-600 focus:text-red-700 focus:bg-red-50">
          <Trash2 className="h-4 w-4 mr-2" />
          Dismiss
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

// ── Renewal row ──────────────────────────────────────────────────────────────
function RenewalRow({
  name,
  carrier,
  date,
  premium,
  daysLeft,
  onAction,
}: {
  name: string;
  carrier: string;
  date: string;
  premium: string;
  daysLeft: number | null;
  onAction: (action: "view" | "remind" | "snooze" | "copy" | "dismiss") => void;
}) {
  const urgencyClass = daysLeft != null && daysLeft <= 14
    ? "text-red-600"
    : daysLeft != null && daysLeft <= 30
      ? "text-amber-600"
      : "text-slate-500";
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className="flex items-center justify-between px-5 py-3.5 hover:bg-slate-50/50 transition-colors cursor-pointer group">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-900 truncate">{name}</div>
            <div className="text-xs text-slate-500 mt-0.5">{carrier}</div>
          </div>
          <div className="text-right ml-4">
            <div className="text-sm font-medium text-slate-900">{premium}</div>
            <div className={`text-xs font-medium mt-0.5 ${urgencyClass}`}>
              {date}{daysLeft != null && ` · ${daysLeft}d`}
            </div>
          </div>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        <ContextMenuLabel className="text-xs text-slate-400 font-normal uppercase tracking-wider truncate">{name}</ContextMenuLabel>
        <ContextMenuSeparator />
        <ContextMenuItem onClick={() => onAction("view")}>
          <Eye className="h-4 w-4 mr-2 text-slate-400" />
          Open group
        </ContextMenuItem>
        <ContextMenuItem onClick={() => onAction("remind")}>
          <Mail className="h-4 w-4 mr-2 text-slate-400" />
          Send renewal reminder
        </ContextMenuItem>
        <ContextMenuItem onClick={() => onAction("snooze")}>
          <BellOff className="h-4 w-4 mr-2 text-slate-400" />
          Snooze 7 days
        </ContextMenuItem>
        <ContextMenuItem onClick={() => onAction("copy")}>
          <Copy className="h-4 w-4 mr-2 text-slate-400" />
          Copy group name
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onClick={() => onAction("dismiss")} className="text-red-600 focus:text-red-700 focus:bg-red-50">
          <Trash2 className="h-4 w-4 mr-2" />
          Dismiss from dashboard
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

export default function Dashboard() {
  usePageTitle("Dashboard");
  const { user } = useUser();
  const { data: profile } = useProfile();
  const role: UserRole = profile?.role ?? "broker";
  const { toast } = useToast();
  const [dismissedExceptions, setDismissedExceptions] = useState<Set<string>>(new Set());
  const [dismissedRenewals, setDismissedRenewals] = useState<Set<string>>(new Set());

  const copyToClipboard = (text: string, what: string) => {
    navigator.clipboard?.writeText(text).then(
      () => toast({ title: "Copied", description: `${what} copied to clipboard.` }),
      () => toast({ title: "Copy failed", description: "Could not access clipboard.", variant: "destructive" }),
    );
  };

  const queryClient = useQueryClient();
  const { data: summary, isLoading: loadingSummary } = useGetControlTowerSummary();
  const { data: carriers, isLoading: loadingCarriers } = useGetCarrierLeaderboard();
  const { data: exceptionsRaw, isLoading: loadingExceptions } = useGetControlTowerExceptions();
  const { data: renewalsRaw, isLoading: loadingRenewals } = useGetControlTowerRenewals();
  const exceptions = exceptionsRaw?.filter((e) => !dismissedExceptions.has(String(e.id)));
  const renewals = renewalsRaw?.filter((r) => !dismissedRenewals.has(String(r.id)));

  const seedMutation = useSeedControlTowerData({
    mutation: { onSuccess: () => queryClient.invalidateQueries() },
  });

  const hasData = summary && (summary.activeCases > 0 || summary.pipelineCaseCount > 0);
  const isLoading = loadingSummary || loadingCarriers || loadingExceptions || loadingRenewals;

  const maxCarrierPremium = carriers ? Math.max(...carriers.map((c) => c.totalPremium), 1) : 1;

  const kpis = buildKpis(role, summary);

  const showCarriers = sectionVisible("carriers", role);
  const showActions = sectionVisible("actions", role);
  const showRenewals = sectionVisible("renewals", role);

  const showServiceQueue = role === "broker" || role === "account_manager";
  const renewalsTitle = role === "account_manager" ? "Renewals to Coordinate" : "Upcoming Renewals";

  // Build unified service queue items (broker + account_manager)
  const queueItems: QueueItem[] = [];
  if (showServiceQueue) {
    (exceptions ?? []).forEach((exc) => {
      queueItems.push({
        id: `exc-${exc.id}`,
        type: "exception",
        priority: (exc.severity === "critical" || exc.severity === "warning") ? exc.severity : "info",
        title: exc.groupName ?? "Exception",
        detail: exc.description,
        onDismiss: () => {
          setDismissedExceptions((prev) => new Set(prev).add(String(exc.id)));
          toast({ title: "Dismissed", description: "Removed from queue." });
        },
        onSnooze: () => {
          setDismissedExceptions((prev) => new Set(prev).add(String(exc.id)));
          toast({ title: "Snoozed", description: "Hidden for 24 hours." });
        },
      });
    });
    (renewals ?? [])
      .filter((r) => {
        const d = daysUntil(r.effectiveDate);
        return d !== null && d <= 45;
      })
      .forEach((r) => {
        const d = daysUntil(r.effectiveDate);
        queueItems.push({
          id: `ren-${r.id}`,
          type: "renewal",
          priority: d != null && d <= 14 ? "critical" : d != null && d <= 30 ? "warning" : "info",
          title: r.employerName,
          detail: `Renewal effective ${formatDate(r.effectiveDate)} · ${r.totalLives ?? 0} lives`,
          meta: d != null ? `${d}d` : undefined,
          onDismiss: () => {
            setDismissedRenewals((prev) => new Set(prev).add(String(r.id)));
            toast({ title: "Dismissed", description: `${r.employerName} removed from view.` });
          },
          onSnooze: () => {
            setDismissedRenewals((prev) => new Set(prev).add(String(r.id)));
            toast({ title: "Snoozed", description: "Hidden for 7 days." });
          },
        });
      });
    queueItems.sort((a, b) => {
      const p = { critical: 0, warning: 1, info: 2 };
      return p[a.priority] - p[b.priority];
    });
  }

  if (!isLoading && !hasData) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-6">
        <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center">
          <Database className="h-8 w-8 text-slate-400" />
        </div>
        <DashboardHeader role={role} firstName={user?.firstName} profile={profile} />
        <p className="text-sm text-slate-500 max-w-md text-center">
          No data yet. Seed demo data to see the dashboard in action with sample cases, policies, and exceptions.
        </p>
        {(role === "admin" || role === "broker") && (
          <Button onClick={() => seedMutation.mutate()} disabled={seedMutation.isPending} className="gap-2">
            <Database className="h-4 w-4" />
            {seedMutation.isPending ? "Seeding..." : "Seed Demo Data"}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <DashboardHeader role={role} firstName={user?.firstName} profile={profile} />

      {/* KPI Strip — borderless grid, large numbers */}
      <div className={`grid ${kpis.length <= 4 ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"} gap-0`}>
        {loadingSummary
          ? Array.from({ length: kpis.length || 4 }).map((_, i) => (
              <div key={i} className="px-6 py-6 space-y-3">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-9 w-24" />
              </div>
            ))
          : kpis.map((kpi, idx) => (
              <div key={kpi.key} className={`px-6 py-6 ${idx > 0 ? "border-l border-slate-200/60" : ""}`}>
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-[0.12em] mb-2.5">{kpi.label}</div>
                <div className="text-[36px] leading-none font-bold text-slate-900 tracking-tight">{kpi.value}</div>
                {kpi.badge && (
                  <div className={`mt-2 text-xs font-medium ${
                    kpi.badge.tone === "critical" ? "text-red-500" :
                    kpi.badge.tone === "warning"  ? "text-amber-500" :
                    "text-slate-400"
                  }`}>
                    {kpi.badge.label}
                  </div>
                )}
              </div>
            ))}
      </div>

      {/* Main two-column area */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Carrier Performance */}
        {showCarriers && (
          <Card className="lg:col-span-2 border-slate-200/60 shadow-sm">
            <CardHeader className="bg-white pb-4 border-b border-slate-100">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-lg font-semibold text-slate-800">Carrier Performance</CardTitle>
                  <CardDescription>Win rates and volume by carrier</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {loadingCarriers ? (
                <div className="p-6 space-y-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full" />
                  ))}
                </div>
              ) : carriers && carriers.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-slate-500 uppercase bg-slate-50/50 border-b border-slate-100">
                      <tr>
                        <th className="px-6 py-4 font-medium">Carrier</th>
                        <th className="px-6 py-4 font-medium text-right">Groups Won</th>
                        <th className="px-6 py-4 font-medium text-right">Premium</th>
                        <th className="px-6 py-4 font-medium text-right">Hit Ratio</th>
                        <th className="px-6 py-4 font-medium text-center">Trend</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {carriers.map((c) => {
                        const theme = carrierTheme(c.carrier);
                        const initials = carrierInitials(c.carrier);
                        const ratio = Math.min(100, Math.round((c.totalPremium / maxCarrierPremium) * 100));
                        const trendUp = c.pctChange > 0;
                        const trendDown = c.pctChange < 0;
                        return (
                          <ContextMenu key={c.carrier}>
                            <ContextMenuTrigger asChild>
                              <tr className="bg-white hover:bg-slate-50/70 transition-colors cursor-default">
                                <td className="px-6 py-4">
                                  <div className="flex items-center gap-3 font-medium text-slate-900">
                                    <div className={`w-8 h-8 rounded ${theme.bg} flex items-center justify-center ${theme.text} font-bold text-xs`}>
                                      {initials}
                                    </div>
                                    {c.carrier}
                                  </div>
                                </td>
                                <td className="px-6 py-4 text-right text-slate-700">{c.casesWon}</td>
                                <td className="px-6 py-4 text-right font-medium text-slate-900">{formatCompact(c.totalPremium)}</td>
                                <td className="px-6 py-4">
                                  <div className="flex items-center gap-2 justify-end">
                                    <span className={`font-medium ${theme.barText}`}>{ratio}%</span>
                                    <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                      <div className={`h-full ${theme.bar} rounded-full`} style={{ width: `${ratio}%` }} />
                                    </div>
                                  </div>
                                </td>
                                <td className="px-6 py-4 text-center">
                                  {trendUp ? <TrendingUp size={16} className="mx-auto text-emerald-500" /> :
                                   trendDown ? <TrendingDown size={16} className="mx-auto text-amber-500" /> :
                                   <Minus size={16} className="mx-auto text-slate-400" />}
                                </td>
                              </tr>
                            </ContextMenuTrigger>
                            <ContextMenuContent className="w-56">
                              <ContextMenuLabel className="text-xs text-slate-400 font-normal uppercase tracking-wider">{c.carrier}</ContextMenuLabel>
                              <ContextMenuSeparator />
                              <ContextMenuItem onClick={() => toast({ title: c.carrier, description: "Carrier detail page coming soon." })}>
                                <ExternalLink className="h-4 w-4 mr-2 text-slate-400" />
                                View carrier
                              </ContextMenuItem>
                              <ContextMenuItem onClick={() => toast({ title: c.carrier, description: `Filtering groups by ${c.carrier}…` })}>
                                <Eye className="h-4 w-4 mr-2 text-slate-400" />
                                See groups on this carrier
                              </ContextMenuItem>
                              <ContextMenuItem onClick={() => copyToClipboard(c.carrier, "Carrier name")}>
                                <Copy className="h-4 w-4 mr-2 text-slate-400" />
                                Copy carrier name
                              </ContextMenuItem>
                              <ContextMenuItem onClick={() => copyToClipboard(formatCompact(c.totalPremium), "Premium")}>
                                <Copy className="h-4 w-4 mr-2 text-slate-400" />
                                Copy premium total
                              </ContextMenuItem>
                            </ContextMenuContent>
                          </ContextMenu>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="py-12 text-center text-sm text-slate-500">No carrier data yet.</div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Right: Attention Required */}
        {showActions && (
          <Card className={`border-slate-200/60 shadow-sm bg-gradient-to-b from-red-50/30 to-white ${!showCarriers ? "lg:col-span-3" : ""}`}>
            <CardHeader className="pb-4">
              <div className="flex items-center gap-2 text-red-600 mb-1">
                {role === "account_manager" ? <ClipboardList size={18} /> : <AlertCircle size={18} />}
                <CardTitle className="text-lg font-medium text-slate-900">{role === "account_manager" ? "Service Queue" : "Attention Required"}</CardTitle>
              </div>
              <CardDescription>
                {role === "account_manager" ? "Service items awaiting action" : "Prioritized items needing review"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {loadingExceptions ? (
                Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)
              ) : exceptions && exceptions.length > 0 ? (
                exceptions.slice(0, 5).map((exc) => {
                  const borderClass = exc.severity === "critical" ? "border-red-100"
                    : exc.severity === "warning" ? "border-amber-100"
                    : "border-slate-200";
                  const dotClass = exc.severity === "critical" ? "bg-red-500"
                    : exc.severity === "warning" ? "bg-amber-500"
                    : "bg-slate-400";
                  const dismiss = () => {
                    setDismissedExceptions((prev) => new Set(prev).add(String(exc.id)));
                    toast({ title: "Dismissed", description: "Item removed from the queue." });
                  };
                  return (
                    <ContextMenu key={exc.id}>
                      <ContextMenuTrigger asChild>
                        <div className={`p-4 bg-white border ${borderClass} rounded-lg shadow-sm group cursor-pointer hover:shadow transition-shadow`}>
                          <div className="flex gap-3">
                            <div className={`w-2 h-2 rounded-full ${dotClass} mt-2 flex-shrink-0`} />
                            <div className="flex-1 min-w-0">
                              <div className="text-sm text-slate-900 leading-snug">{exc.description}</div>
                            </div>
                            <ChevronRight className="h-4 w-4 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 mt-1" />
                          </div>
                        </div>
                      </ContextMenuTrigger>
                      <ContextMenuContent className="w-56">
                        <ContextMenuLabel className="text-xs text-slate-400 font-normal uppercase tracking-wider">
                          {exc.severity === "critical" ? "Critical" : exc.severity === "warning" ? "Warning" : "Info"}
                        </ContextMenuLabel>
                        <ContextMenuSeparator />
                        <ContextMenuItem onClick={() => toast({ title: "Open", description: "Detail view coming soon." })}>
                          <Eye className="h-4 w-4 mr-2 text-slate-400" />
                          View details
                        </ContextMenuItem>
                        <ContextMenuItem onClick={() => { dismiss(); toast({ title: "Marked resolved", description: "We'll archive this item." }); }}>
                          <Check className="h-4 w-4 mr-2 text-slate-400" />
                          Mark as resolved
                        </ContextMenuItem>
                        <ContextMenuItem onClick={() => { dismiss(); toast({ title: "Snoozed", description: "Hidden for 24 hours." }); }}>
                          <BellOff className="h-4 w-4 mr-2 text-slate-400" />
                          Snooze 24 hours
                        </ContextMenuItem>
                        <ContextMenuItem onClick={() => copyToClipboard(exc.description, "Description")}>
                          <Copy className="h-4 w-4 mr-2 text-slate-400" />
                          Copy description
                        </ContextMenuItem>
                        <ContextMenuSeparator />
                        <ContextMenuItem onClick={dismiss} className="text-red-600 focus:text-red-700 focus:bg-red-50">
                          <Trash2 className="h-4 w-4 mr-2" />
                          Delete
                        </ContextMenuItem>
                      </ContextMenuContent>
                    </ContextMenu>
                  );
                })
              ) : (
                <div className="p-6 text-center text-sm text-slate-500">
                  {role === "account_manager" ? "No pending service items." : "All clear — no open exceptions."}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Bottom: Upcoming Renewals */}
      {showRenewals && (
        <Card className="border-slate-200/60 shadow-sm">
          <CardHeader className="bg-white pb-4 border-b border-slate-100">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg font-semibold text-slate-800">{renewalsTitle}</CardTitle>
                <CardDescription>Next 30 days</CardDescription>
              </div>
              {renewals && (
                <Badge variant="secondary" className="bg-slate-100 text-slate-600 hover:bg-slate-100 font-normal">
                  {renewals.length} {renewals.length === 1 ? "Renewal" : "Renewals"}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {loadingRenewals ? (
              <div className="p-6 space-y-3">
                {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
              </div>
            ) : renewals && renewals.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {renewals.map((r) => (
                  <RenewalRow
                    key={r.id}
                    name={r.employerName}
                    carrier={`${r.totalLives ? `${r.totalLives} lives` : ""}${r.status ? ` · ${STAGE_LABELS[r.status] || r.status}` : ""}`}
                    date={formatDate(r.effectiveDate)}
                    premium={role !== "account_manager" ? formatCompact(r.annualPremium) : `${r.totalLives ?? 0} enrolled`}
                    daysLeft={daysUntil(r.effectiveDate)}
                    onAction={(action) => {
                      if (action === "view") toast({ title: r.employerName, description: "Group page coming soon." });
                      else if (action === "remind") toast({ title: "Reminder queued", description: `Renewal reminder for ${r.employerName}.` });
                      else if (action === "snooze") {
                        setDismissedRenewals((prev) => new Set(prev).add(String(r.id)));
                        toast({ title: "Snoozed", description: `Hidden for 7 days.` });
                      } else if (action === "copy") copyToClipboard(r.employerName, "Group name");
                      else if (action === "dismiss") {
                        setDismissedRenewals((prev) => new Set(prev).add(String(r.id)));
                        toast({ title: "Dismissed", description: `${r.employerName} removed from view.` });
                      }
                    }}
                  />
                ))}
              </div>
            ) : (
              <div className="py-12 text-center text-sm text-slate-500">No upcoming renewals in the next 30 days.</div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
