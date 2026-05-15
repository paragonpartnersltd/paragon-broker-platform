import { useRepDashboard, useRepPipeline, useRepFlags } from "@/hooks/useProfile";
import { usePageTitle } from "@/hooks/usePageTitle";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Users, FileText, Calendar, Clock } from "lucide-react";
import { format, parseISO } from "date-fns";
import { cn } from "@/lib/utils";

type BrokerSummary = {
  profile: { clerkUserId: string; name: string | null; email: string | null; territory: string | null; lastSeenAt: string | null };
  groupCount: number;
  activeRfpCount: number;
  recentAnalysisCount: number;
  upcomingRenewals: { groupId: number; groupName: string; renewalDate: string; carrier: string; daysUntilRenewal: number; hasActiveRfp: boolean }[];
};

type PipelineMonth = {
  month: string;
  label: string;
  renewals: { groupId: number; groupName: string; brokerName: string | null; carrier: string; renewalDate: string; rfpStatus: string | null }[];
};

type ActivityFlag = {
  brokerClerkId: string;
  brokerName: string | null;
  groupId: number;
  groupName: string;
  carrier: string;
  renewalDate: string;
  daysUntilRenewal: number;
};

function rfpStatusTone(status: string | null) {
  if (!status) return "bg-slate-100 text-slate-600 border-slate-200";
  if (status === "submitted" || status === "complete") return "bg-emerald-50 text-emerald-700 border-emerald-100";
  if (status === "in_progress") return "bg-blue-50 text-blue-700 border-blue-100";
  return "bg-amber-50 text-amber-700 border-amber-100";
}

function rfpStatusLabel(status: string | null) {
  if (!status) return "No RFP";
  if (status === "in_progress") return "In Progress";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function fmtDate(dateStr: string | null | undefined) {
  if (!dateStr) return "—";
  try { return format(parseISO(dateStr), "MMM d, yyyy"); } catch { return dateStr; }
}

function lastSeenLabel(dateStr: string | null) {
  if (!dateStr) return "Never";
  try {
    const d = parseISO(dateStr);
    const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
    if (days === 0) return "Today";
    if (days === 1) return "Yesterday";
    return `${days}d ago`;
  } catch { return "—"; }
}

export default function RepDashboard() {
  usePageTitle("Rep Dashboard");
  const { data: brokers = [], isLoading: loadingBrokers } = useRepDashboard() as { data: BrokerSummary[]; isLoading: boolean };
  const { data: pipeline = [], isLoading: loadingPipeline } = useRepPipeline() as { data: PipelineMonth[]; isLoading: boolean };
  const { data: flags = [], isLoading: loadingFlags } = useRepFlags() as { data: ActivityFlag[]; isLoading: boolean };

  const totalGroups = brokers.reduce((s, b) => s + b.groupCount, 0);
  const totalRfps = brokers.reduce((s, b) => s + b.activeRfpCount, 0);
  const totalRenewals90 = brokers.reduce((s, b) => s + b.upcomingRenewals.length, 0);

  const kpis = [
    { label: "Brokers", value: brokers.length, icon: Users, iconBg: "bg-violet-50", iconColor: "text-violet-600" },
    { label: "Total Groups", value: totalGroups, icon: Calendar, iconBg: "bg-violet-50", iconColor: "text-violet-600" },
    { label: "Active RFPs", value: totalRfps, icon: FileText, iconBg: "bg-orange-50", iconColor: "text-orange-600" },
    { label: "Renewals (90d)", value: totalRenewals90, icon: Clock, iconBg: "bg-amber-50", iconColor: "text-amber-600" },
  ];

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Rep Dashboard</h1>
        <p className="text-sm text-slate-500 mt-1">Your broker book overview</p>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className="border-slate-200/60 shadow-sm">
            <CardContent className="p-6">
              <div className={cn("w-10 h-10 rounded-full flex items-center justify-center mb-4", kpi.iconBg, kpi.iconColor)}>
                <kpi.icon className="h-5 w-5" />
              </div>
              <div className="text-slate-500 text-sm font-medium mb-1">{kpi.label}</div>
              <div className="text-3xl font-semibold tracking-tight">{kpi.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Priority flags */}
      {flags.length > 0 && (
        <Card className="border-slate-200/60 shadow-sm">
          <CardHeader className="bg-white pb-4 border-b border-slate-100">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg font-semibold text-slate-800">Priority Queue</CardTitle>
                <CardDescription>Renewals ≤60 days with no active RFP</CardDescription>
              </div>
              <Badge variant="secondary" className="bg-amber-50 text-amber-700 border-amber-100 hover:bg-amber-50 font-normal">
                {flags.length} {flags.length === 1 ? "item" : "items"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-slate-100">
              {(flags as ActivityFlag[]).map((flag) => (
                <div key={`${flag.brokerClerkId}-${flag.groupId}`} className="px-6 py-3.5 flex items-center justify-between gap-4 text-sm bg-white hover:bg-slate-50/70 transition-colors">
                  <div className="min-w-0">
                    <span className="font-medium text-slate-900">{flag.groupName}</span>
                    <span className="text-slate-500"> · {flag.brokerName ?? "Unknown Broker"} · {flag.carrier}</span>
                  </div>
                  <Badge variant="secondary" className="bg-amber-50 text-amber-700 border-amber-100 hover:bg-amber-50 font-normal shrink-0">
                    {flag.daysUntilRenewal}d — {fmtDate(flag.renewalDate)}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Renewal Pipeline — 12 months */}
      <Card className="border-slate-200/60 shadow-sm">
        <CardHeader className="bg-white pb-4 border-b border-slate-100">
          <CardTitle className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <Calendar className="h-4 w-4 text-slate-500" />
            12-Month Renewal Pipeline
          </CardTitle>
          <CardDescription>Upcoming renewals across your broker book</CardDescription>
        </CardHeader>
        <CardContent className="p-6">
          {loadingPipeline ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading pipeline…</div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {(pipeline as PipelineMonth[]).map((month) => (
                <div key={month.month} className="border border-slate-200/60 rounded-md overflow-hidden">
                  <div className="bg-slate-50/70 px-3 py-2 flex items-center justify-between border-b border-slate-100">
                    <span className="text-xs font-semibold text-slate-700">{month.label}</span>
                    {month.renewals.length > 0 && (
                      <span className="text-xs text-slate-500">{month.renewals.length}</span>
                    )}
                  </div>
                  <div className="divide-y divide-slate-100 min-h-[48px] bg-white">
                    {month.renewals.length === 0 ? (
                      <div className="px-3 py-2 text-xs text-slate-400 italic">No renewals</div>
                    ) : (
                      month.renewals.map((r) => (
                        <div key={`${r.groupId}`} className="px-3 py-2 space-y-1">
                          <p className="text-xs font-medium text-slate-900 leading-snug truncate">{r.groupName}</p>
                          <p className="text-[10px] text-slate-500 truncate">{r.brokerName} · {r.carrier}</p>
                          <span className={`inline-flex items-center text-[10px] px-1.5 py-0.5 rounded border font-medium ${rfpStatusTone(r.rfpStatus)}`}>
                            {rfpStatusLabel(r.rfpStatus)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Broker book table */}
      <Card className="border-slate-200/60 shadow-sm">
        <CardHeader className="bg-white pb-4 border-b border-slate-100">
          <CardTitle className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <Users className="h-4 w-4 text-slate-500" />
            Broker Book
          </CardTitle>
          <CardDescription>All brokers assigned to your account</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {loadingBrokers ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading brokers…</div>
          ) : brokers.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">No brokers assigned yet. Ask your admin to assign brokers to your account.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-slate-500 uppercase bg-slate-50/50 border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-4 font-medium">Broker</th>
                    <th className="px-6 py-4 font-medium text-center">Groups</th>
                    <th className="px-6 py-4 font-medium text-center">Active RFPs</th>
                    <th className="px-6 py-4 font-medium text-center">Analyses (30d)</th>
                    <th className="px-6 py-4 font-medium">Upcoming Renewals</th>
                    <th className="px-6 py-4 font-medium text-right">Last Login</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(brokers as BrokerSummary[]).map((b) => (
                    <tr key={b.profile.clerkUserId} className="bg-white hover:bg-slate-50/70 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-medium text-slate-900">{b.profile.name ?? "Unnamed"}</p>
                        <p className="text-xs text-slate-500">{b.profile.email ?? "—"}</p>
                      </td>
                      <td className="px-6 py-4 text-center text-slate-700">{b.groupCount}</td>
                      <td className="px-6 py-4 text-center">
                        {b.activeRfpCount > 0 ? (
                          <Badge variant="secondary" className="bg-blue-50 text-blue-700 border-blue-100 hover:bg-blue-50 font-normal">{b.activeRfpCount}</Badge>
                        ) : <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-6 py-4 text-center">
                        {b.recentAnalysisCount > 0 ? (
                          <Badge variant="secondary" className="bg-emerald-50 text-emerald-700 border-emerald-100 hover:bg-emerald-50 font-normal">{b.recentAnalysisCount}</Badge>
                        ) : <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-6 py-4">
                        {b.upcomingRenewals.length === 0 ? (
                          <span className="text-slate-400 text-xs">None (90d)</span>
                        ) : (
                          <div className="space-y-0.5">
                            {b.upcomingRenewals.slice(0, 3).map((r) => (
                              <div key={r.groupId} className="flex items-center gap-2 text-xs">
                                <span className={`inline-block w-1.5 h-1.5 rounded-full flex-shrink-0 ${r.hasActiveRfp ? "bg-emerald-500" : r.daysUntilRenewal <= 30 ? "bg-red-500" : "bg-amber-500"}`} />
                                <span className="truncate max-w-[160px] text-slate-700">{r.groupName}</span>
                                <span className="text-slate-500 shrink-0">{r.daysUntilRenewal}d</span>
                              </div>
                            ))}
                            {b.upcomingRenewals.length > 3 && (
                              <p className="text-xs text-slate-500">+{b.upcomingRenewals.length - 3} more</p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right text-xs text-slate-500">{lastSeenLabel(b.profile.lastSeenAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
