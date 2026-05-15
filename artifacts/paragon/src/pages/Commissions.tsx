import { useState, useMemo } from "react";
import { usePageTitle } from "@/hooks/usePageTitle";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListCommissions,
  useGetCommissionSummary,
  useCreateCommission,
  useUpdateCommission,
  useDeleteCommission,
  useListGroups,
  getListCommissionsQueryKey,
  getGetCommissionSummaryQueryKey,
} from "@workspace/api-client-react";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from "recharts";
import { Upload, Plus, CheckCircle, Trash2, TrendingUp } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { MetricStrip } from "@/components/ui/metric-strip";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { format, startOfYear, parseISO } from "date-fns";
import { formatCurrency, cn } from "@/lib/utils";
import { CommissionImportDialog } from "@/components/CommissionImportDialog";

const commissionSchema = z.object({
  groupId: z.coerce.number().min(1, "Group is required"),
  carrier: z.string().min(1, "Carrier is required"),
  amount: z.coerce.number().min(0.01, "Amount must be positive"),
  status: z.enum(["earned", "paid", "pending"]),
  period: z.string().min(1, "Period is required"),
});

const STATUS_TONE: Record<string, string> = {
  paid: "bg-emerald-50 text-emerald-700 border-emerald-100",
  pending: "bg-amber-50 text-amber-700 border-amber-100",
  earned: "bg-violet-50 text-violet-700 border-violet-100",
};

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

function fmtAxisTick(val: number) {
  if (val >= 1000) return `$${(val / 1000).toFixed(0)}k`;
  return `$${val}`;
}

export default function Commissions() {
  usePageTitle("Commissions");
  const queryClient = useQueryClient();
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);

  const { data: summary, isLoading: isLoadingSummary } = useGetCommissionSummary();
  const { data: commissions, isLoading: isLoadingList } = useListCommissions();
  const { data: groups } = useListGroups();

  const createCommission = useCreateCommission();
  const updateCommission = useUpdateCommission();
  const deleteCommission = useDeleteCommission();

  const form = useForm<z.infer<typeof commissionSchema>>({
    resolver: zodResolver(commissionSchema),
    defaultValues: { groupId: undefined, carrier: "", amount: undefined, status: "pending", period: format(new Date(), "yyyy-MM") },
  });

  const onSubmit = (data: z.infer<typeof commissionSchema>) => {
    createCommission.mutate({ data }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListCommissionsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetCommissionSummaryQueryKey() });
        setIsCreateOpen(false);
        form.reset();
      },
    });
  };

  const markPaid = (id: number) => {
    updateCommission.mutate({ id, data: { status: "paid", paidAt: new Date().toISOString() } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListCommissionsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetCommissionSummaryQueryKey() });
      },
    });
  };

  const onDelete = (id: number) => setDeleteTargetId(id);

  const confirmDelete = () => {
    if (deleteTargetId == null) return;
    deleteCommission.mutate({ id: deleteTargetId }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListCommissionsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetCommissionSummaryQueryKey() });
        setDeleteTargetId(null);
      },
    });
  };

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: getListCommissionsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetCommissionSummaryQueryKey() });
  };

  // Derived metrics
  const { totalAll, thisMonth, ytd, monthlyTrend, byGroup, byCarrierSorted } = useMemo(() => {
    const list = commissions ?? [];
    const now = new Date();
    const currentMonth = format(now, "yyyy-MM");
    const currentYear = format(now, "yyyy");

    const totalAll = list.reduce((s, c) => s + c.amount, 0);
    const thisMonth = list.filter(c => c.period === currentMonth).reduce((s, c) => s + c.amount, 0);
    const ytd = list.filter(c => c.period?.startsWith(currentYear)).reduce((s, c) => s + c.amount, 0);

    // Monthly trend (last 12 months)
    const monthMap: Record<string, number> = {};
    list.forEach(c => {
      if (c.period?.length >= 7) monthMap[c.period.slice(0, 7)] = (monthMap[c.period.slice(0, 7)] ?? 0) + c.amount;
    });
    const sortedMonths = Object.keys(monthMap).sort();
    const last12 = sortedMonths.slice(-12);
    const monthlyTrend = last12.map(m => {
      const [y, mo] = m.split("-");
      const label = format(new Date(Number(y), Number(mo) - 1, 1), "MMM yy");
      return { month: label, amount: Math.round(monthMap[m]) };
    });

    // By group
    const groupMap: Record<string, number> = {};
    list.forEach(c => { groupMap[c.groupName] = (groupMap[c.groupName] ?? 0) + c.amount; });
    const byGroup = Object.entries(groupMap)
      .map(([name, total]) => ({ name, total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);

    // By carrier sorted
    const byCarrierSorted = [...(summary?.byCarrier ?? [])].sort((a, b) => b.total - a.total);
    const carrierMax = byCarrierSorted[0]?.total ?? 1;
    return { totalAll, thisMonth, ytd, monthlyTrend, byGroup, byCarrierSorted: byCarrierSorted.map(c => ({ ...c, pct: Math.round((c.total / carrierMax) * 100) })) };
  }, [commissions, summary]);

  const PAGE_SIZE = 50;
  const [page, setPage] = useState(0);

  const sortedCommissions = useMemo(() => {
    return [...(commissions ?? [])].sort((a, b) => {
      if (b.period !== a.period) return b.period.localeCompare(a.period);
      return b.id - a.id;
    });
  }, [commissions]);

  const pageRows = sortedCommissions.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const totalPages = Math.ceil(sortedCommissions.length / PAGE_SIZE);

  const isLoading = isLoadingSummary || isLoadingList;

  return (
    <div className="space-y-4">

      <PageHeader
        eyebrow="Operations"
        title="Commissions"
        description="Track and manage commission revenue across all carriers and groups"
        action={
          <div className="flex items-center gap-2">
            <Button variant="outline" className="gap-2" onClick={() => setIsImportOpen(true)}>
              <Upload className="h-4 w-4" /> Import Statement
            </Button>
            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
              <DialogTrigger asChild>
                <Button className="gap-2">
                  <Plus className="h-4 w-4" /> Log Entry
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Log Commission Entry</DialogTitle></DialogHeader>
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                    <FormField control={form.control} name="groupId" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Employer Group</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value?.toString()}>
                          <FormControl><SelectTrigger><SelectValue placeholder="Select a group" /></SelectTrigger></FormControl>
                          <SelectContent>
                            {groups?.map(g => <SelectItem key={g.id} value={g.id.toString()}>{g.name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <div className="grid grid-cols-2 gap-4">
                      <FormField control={form.control} name="carrier" render={({ field }) => (
                        <FormItem><FormLabel>Carrier</FormLabel><FormControl><Input placeholder="BlueCross" {...field} /></FormControl><FormMessage /></FormItem>
                      )} />
                      <FormField control={form.control} name="period" render={({ field }) => (
                        <FormItem><FormLabel>Period</FormLabel><FormControl><Input placeholder="2024-01" {...field} /></FormControl><FormMessage /></FormItem>
                      )} />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <FormField control={form.control} name="amount" render={({ field }) => (
                        <FormItem><FormLabel>Amount ($)</FormLabel><FormControl><Input type="number" step="0.01" placeholder="1500.00" {...field} value={field.value || ""} /></FormControl><FormMessage /></FormItem>
                      )} />
                      <FormField control={form.control} name="status" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Status</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                            <SelectContent>
                              <SelectItem value="earned">Earned</SelectItem>
                              <SelectItem value="pending">Pending</SelectItem>
                              <SelectItem value="paid">Paid</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )} />
                    </div>
                    <DialogFooter>
                      <Button type="submit" disabled={createCommission.isPending}>
                        {createCommission.isPending ? "Saving…" : "Save"}
                      </Button>
                    </DialogFooter>
                  </form>
                </Form>
              </DialogContent>
            </Dialog>
          </div>
        }
      />

      <MetricStrip
        loading={isLoading}
        metrics={[
          { label: "All-Time Revenue", value: fmt(totalAll) },
          { label: "This Month",       value: fmt(thisMonth) },
          { label: "Year to Date",     value: fmt(ytd) },
          { label: "Received",         value: fmt(summary?.totalPaid ?? 0) },
        ]}
      />

      <CommissionImportDialog
        open={isImportOpen}
        onOpenChange={setIsImportOpen}
        groups={groups ?? []}
        onImported={refresh}
      />

      {/* ── TREND CHART ── */}
      <Card className="border-slate-200/60 shadow-sm mb-8">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold text-slate-700 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#5333FC]" /> Monthly Commission Trend
            </CardTitle>
            <span className="text-xs text-slate-400">{monthlyTrend.length} months of data</span>
          </div>
        </CardHeader>
        <CardContent className="pb-4">
          {isLoading ? (
            <Skeleton className="h-48 w-full" />
          ) : monthlyTrend.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-sm text-slate-400">
              Import a statement to see your trend
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={monthlyTrend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="commGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#5333FC" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#5333FC" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={fmtAxisTick} tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} width={52} />
                <Tooltip
                  contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", boxShadow: "0 4px 16px rgba(0,0,0,.06)", fontSize: 12 }}
                  formatter={(v: number) => [fmt(v), "Commission"]}
                />
                <Area type="monotone" dataKey="amount" stroke="#5333FC" strokeWidth={2} fill="url(#commGrad)" dot={false} activeDot={{ r: 4, fill: "#5333FC" }} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* ── MAIN GRID ── */}
      <div className="grid gap-6 lg:grid-cols-5">

        {/* Commission table — 3 cols */}
        <Card className="lg:col-span-3 border-slate-200/60 shadow-sm">
          <CardHeader className="border-b border-slate-100 pb-4">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold text-slate-700">Records</CardTitle>
              {sortedCommissions.length > 0 && (
                <span className="text-xs text-slate-400">
                  {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, sortedCommissions.length)} of {sortedCommissions.length.toLocaleString()}
                </span>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-100">
                  <tr>
                    <th className="px-4 py-3 text-left text-[10px] font-semibold text-slate-400 uppercase tracking-[0.09em]">Group</th>
                    <th className="px-4 py-3 text-left text-[10px] font-semibold text-slate-400 uppercase tracking-[0.09em]">Carrier</th>
                    <th className="px-4 py-3 text-left text-[10px] font-semibold text-slate-400 uppercase tracking-[0.09em]">Period</th>
                    <th className="px-4 py-3 text-left text-[10px] font-semibold text-slate-400 uppercase tracking-[0.09em]">Status</th>
                    <th className="px-4 py-3 text-right text-[10px] font-semibold text-slate-400 uppercase tracking-[0.09em]">Amount</th>
                    <th className="px-4 py-3 w-16" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {isLoadingList
                    ? [1,2,3,4,5].map(i => (
                      <tr key={i}>
                        <td className="px-5 py-3"><Skeleton className="h-4 w-28" /></td>
                        <td className="px-5 py-3"><Skeleton className="h-4 w-20" /></td>
                        <td className="px-5 py-3"><Skeleton className="h-4 w-16" /></td>
                        <td className="px-5 py-3"><Skeleton className="h-5 w-16 rounded-full" /></td>
                        <td className="px-5 py-3"><Skeleton className="h-4 w-16 ml-auto" /></td>
                        <td />
                      </tr>
                    ))
                    : pageRows.length
                      ? pageRows.map(c => (
                        <tr key={c.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="px-4 py-3 text-[13.5px] font-medium text-slate-900 max-w-[140px] truncate">{c.groupName}</td>
                          <td className="px-4 py-3 text-[13px] text-slate-600">{c.carrier}</td>
                          <td className="px-4 py-3 text-[12px] text-slate-500 font-mono">{c.period}</td>
                          <td className="px-4 py-3">
                            <Badge variant="secondary" className={cn("text-[11px] font-normal capitalize", STATUS_TONE[c.status] ?? STATUS_TONE.earned)}>
                              {c.status}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right text-[13.5px] font-semibold text-slate-900 tabular-nums">{formatCurrency(c.amount)}</td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1">
                              {c.status !== "paid" && (
                                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => markPaid(c.id)} title="Mark Paid">
                                  <CheckCircle className="h-3.5 w-3.5 text-emerald-600" />
                                </Button>
                              )}
                              <Button variant="ghost" size="icon" className="h-7 w-7 text-slate-300 hover:text-red-500" onClick={() => onDelete(c.id)}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))
                      : (
                        <tr>
                          <td colSpan={6} className="py-16 text-center text-sm text-slate-400">
                            No records yet — import a statement to get started.
                          </td>
                        </tr>
                      )}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-5 py-3 border-t border-slate-100 bg-slate-50/40">
                <Button
                  variant="ghost" size="sm"
                  className="text-xs text-slate-500 h-7"
                  onClick={() => setPage(p => Math.max(0, p - 1))}
                  disabled={page === 0}
                >
                  ← Previous
                </Button>
                <span className="text-xs text-slate-400">Page {page + 1} of {totalPages}</span>
                <Button
                  variant="ghost" size="sm"
                  className="text-xs text-slate-500 h-7"
                  onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                  disabled={page === totalPages - 1}
                >
                  Next →
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right sidebar — 2 cols */}
        <div className="lg:col-span-2 space-y-6">

          {/* By Carrier */}
          <Card className="border-slate-200/60 shadow-sm">
            <CardHeader className="border-b border-slate-100 pb-4">
              <CardTitle className="text-sm font-semibold text-slate-700">By Carrier</CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-4">
              {isLoadingSummary
                ? [1,2,3].map(i => <Skeleton key={i} className="h-9 w-full" />)
                : byCarrierSorted.length
                  ? byCarrierSorted.map((c, i) => (
                    <div key={i}>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-medium text-slate-700 truncate max-w-[60%]">{c.carrier}</span>
                        <span className="text-xs font-semibold text-slate-900 tabular-nums">{fmt(c.total)}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full rounded-full bg-[#5333FC]" style={{ width: `${c.pct}%` }} />
                      </div>
                    </div>
                  ))
                  : <p className="text-sm text-slate-400 py-4 text-center">No data yet.</p>}
            </CardContent>
          </Card>

          {/* By Group */}
          <Card className="border-slate-200/60 shadow-sm">
            <CardHeader className="border-b border-slate-100 pb-4">
              <CardTitle className="text-sm font-semibold text-slate-700">Top Groups</CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-3">
              {isLoadingList
                ? [1,2,3].map(i => <Skeleton key={i} className="h-8 w-full" />)
                : byGroup.length
                  ? byGroup.map((g, i) => (
                    <div key={i} className="flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs text-slate-400 tabular-nums w-4">{i + 1}</span>
                        <span className="text-xs font-medium text-slate-700 truncate">{g.name}</span>
                      </div>
                      <span className="text-xs font-semibold text-slate-900 tabular-nums shrink-0 ml-2">{fmt(g.total)}</span>
                    </div>
                  ))
                  : <p className="text-sm text-slate-400 py-4 text-center">No data yet.</p>}
            </CardContent>
          </Card>
        </div>
      </div>

      <AlertDialog open={deleteTargetId != null} onOpenChange={open => !open && setDeleteTargetId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete commission record?</AlertDialogTitle>
            <AlertDialogDescription>
              This commission entry will be permanently removed. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
