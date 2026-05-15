import { useState } from "react";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod/v4";
import { format } from "date-fns";
import {
  Clock,
  Zap,
  Plus,
  Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { MetricStrip } from "@/components/ui/metric-strip";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import {
  useTimeSummary,
  useTimeEntries,
  useCreateTimeEntry,
  useDeleteTimeEntry,
  fmtHours,
  fmtHoursLong,
} from "@/hooks/useTimeTracking";
import { useListGroups } from "@workspace/api-client-react";
import { useProfile } from "@/hooks/useProfile";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Form, FormField, FormItem, FormLabel, FormControl, FormMessage,
} from "@/components/ui/form";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const CATEGORY_LABELS: Record<string, string> = {
  support:           "Client Support",
  implementation:    "Implementation",
  renewal_meeting:   "Renewal Meeting",
  compliance:        "Compliance",
  training:          "Training",
  other:             "Other",
};

const CATEGORY_TONES: Record<string, string> = {
  support:         "bg-indigo-50 text-indigo-700",
  implementation:  "bg-emerald-50 text-emerald-700",
  renewal_meeting: "bg-amber-50 text-amber-700",
  compliance:      "bg-rose-50 text-rose-700",
  training:        "bg-sky-50 text-sky-700",
  other:           "bg-slate-100 text-slate-600",
};

const PAGE_COLORS = [
  "#5333FC", "#7c5ff8", "#a48ef5",
  "#c5bcf3", "#dcd8fa", "#ede9fd",
];

const entrySchema = z.object({
  date: z.string().min(1),
  durationMinutes: z.coerce.number().int().min(1),
  category: z.string().min(1),
  groupId: z.string().optional(),
  description: z.string().optional(),
});

function StatCard({ label, value, sub, icon: Icon, loading }: {
  label: string; value: string; sub?: string;
  icon: typeof Clock; loading?: boolean;
}) {
  return (
    <Card className="border-slate-200/60 shadow-sm">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-1">{label}</p>
            {loading
              ? <Skeleton className="h-7 w-24 mt-1" />
              : <p className="text-2xl font-semibold text-slate-900 tracking-tight">{value}</p>}
            {sub && !loading && <p className="text-xs text-slate-400 mt-1">{sub}</p>}
          </div>
          <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0">
            <Icon className="h-4 w-4 text-slate-600" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function TimeTracking() {
  usePageTitle("Time Tracking");
  const { data: summary, isLoading } = useTimeSummary();
  const { data: entries = [] } = useTimeEntries();
  const { data: groups = [] } = useListGroups();
  const { data: profile } = useProfile();
  const createEntry = useCreateTimeEntry();
  const deleteEntry = useDeleteTimeEntry();
  const { toast } = useToast();

  const isAdmin = profile?.role === "admin" || profile?.role === "rep";
  const [logOpen, setLogOpen] = useState(false);

  const form = useForm<z.infer<typeof entrySchema>>({
    resolver: zodResolver(entrySchema),
    defaultValues: {
      date: format(new Date(), "yyyy-MM-dd"),
      durationMinutes: undefined as unknown as number,
      category: "support",
      groupId: "",
      description: "",
    },
  });

  const onSubmit = (data: z.infer<typeof entrySchema>) => {
    const groupId = data.groupId ? parseInt(data.groupId) : undefined;
    const groupName = groupId ? groups.find(g => g.id === groupId)?.name : undefined;
    createEntry.mutate(
      { ...data, groupId, groupName, durationMinutes: data.durationMinutes },
      {
        onSuccess: () => { toast({ title: "Support time logged" }); setLogOpen(false); form.reset(); },
        onError: () => toast({ title: "Error", description: "Could not log entry", variant: "destructive" }),
      }
    );
  };

  const trendData = (summary?.monthlyTrend ?? []).map(m => ({
    month: m.month.slice(0, 7),
    hours: parseFloat((m.seconds / 3600).toFixed(1)),
  }));

  const featureData = (summary?.featureBreakdown ?? [])
    .filter(f => f.seconds > 0)
    .slice(0, 8)
    .map(f => ({
      label: f.label,
      hours: parseFloat((f.seconds / 3600).toFixed(2)),
    }));

  const maxFeatureHours = featureData[0]?.hours ?? 1;

  return (
    <div className="space-y-4">

      <PageHeader
        eyebrow="Analytics"
        title="Time Intelligence"
        description="Track time spent across clients, categories, and workflows"
        action={isAdmin ? (
          <Button className="gap-2" onClick={() => setLogOpen(true)}>
            <Plus className="h-4 w-4" />
            Log Support Time
          </Button>
        ) : undefined}
      />

      <MetricStrip
        loading={isLoading}
        metrics={[
          { label: "All-Time",          value: isLoading ? "—" : fmtHoursLong(summary?.allTimeSeconds ?? 0) },
          { label: "This Month",        value: isLoading ? "—" : fmtHoursLong(summary?.thisMonthSeconds ?? 0) },
          { label: "Year to Date",      value: isLoading ? "—" : fmtHoursLong(summary?.ytdSeconds ?? 0) },
          { label: "Time Saved (Est.)", value: isLoading ? "—" : fmtHoursLong(summary?.allTimeSavingsSeconds ?? 0) },
        ]}
      />

      {/* Charts row */}
      <div className="grid gap-6 md:grid-cols-2 mb-6">

        {/* Monthly trend */}
        <Card className="border-slate-200/60 shadow-sm">
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="text-sm font-semibold text-slate-700">Monthly Usage Trend</CardTitle>
          </CardHeader>
          <CardContent className="pt-5 pb-3 px-4">
            {isLoading
              ? <Skeleton className="h-48 w-full" />
              : trendData.length === 0
                ? <p className="h-48 flex items-center justify-center text-sm text-slate-400">No data yet</p>
                : (
                <ResponsiveContainer width="100%" height={180}>
                  <AreaChart data={trendData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="timeGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#5333FC" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#5333FC" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="month" tick={{ fontSize: 10, fill: "#94a3b8" }} />
                    <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} />
                    <Tooltip
                      contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e2e8f0" }}
                      formatter={(v: number) => [`${v}h`, "Hours"]}
                    />
                    <Area type="monotone" dataKey="hours" stroke="#5333FC" strokeWidth={2} fill="url(#timeGrad)" dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              )}
          </CardContent>
        </Card>

        {/* Feature breakdown */}
        <Card className="border-slate-200/60 shadow-sm">
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="text-sm font-semibold text-slate-700">Time by Feature</CardTitle>
          </CardHeader>
          <CardContent className="pt-5 pb-4 px-5">
            {isLoading
              ? <div className="space-y-3">{[1,2,3,4].map(i => <Skeleton key={i} className="h-7 w-full" />)}</div>
              : featureData.length === 0
                ? <p className="py-8 text-center text-sm text-slate-400">No feature data yet</p>
                : (
                <div className="space-y-3">
                  {featureData.map((f, i) => (
                    <div key={f.label}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-700 font-medium">{f.label}</span>
                        <span className="text-slate-400">{f.hours.toFixed(1)}h</span>
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.round((f.hours / maxFeatureHours) * 100)}%`,
                            backgroundColor: PAGE_COLORS[i % PAGE_COLORS.length],
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
          </CardContent>
        </Card>
      </div>

      {/* Time savings explainer */}
      <Card className="border-slate-200/60 shadow-sm mb-6 bg-slate-50/60">
        <CardContent className="p-5">
          <div className="flex items-start gap-4">
            <div className="w-9 h-9 rounded-lg bg-indigo-50 flex items-center justify-center flex-shrink-0 mt-0.5">
              <Zap className="h-4 w-4 text-indigo-600" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 mb-1">
                Estimated {isLoading ? "—" : fmtHoursLong(summary?.allTimeSavingsSeconds ?? 0)} saved vs. manual processes
              </p>
              <p className="text-xs text-slate-500 leading-relaxed max-w-xl">
                Based on industry benchmarks: plan analysis takes ~3 hours manually vs. ~25 minutes in Paragon;
                membership audits ~4 hours vs. ~45 minutes; RFP management ~2 hours vs. ~15 minutes.
                Time saved is estimated by comparing your actual feature usage against manual baseline rates.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Support time log (admin/rep only) */}
      {isAdmin && (
        <Card className="border-slate-200/60 shadow-sm">
          <CardHeader className="border-b border-slate-100 pb-4">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-sm font-semibold text-slate-700">Support Time Log</CardTitle>
                <p className="text-xs text-slate-400 mt-0.5">Time spent outside the platform supporting broker products</p>
              </div>
              <Button variant="outline" size="sm" className="gap-1.5 text-xs h-8" onClick={() => setLogOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Log Time
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead className="bg-slate-50/60 border-b border-slate-100">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Date</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Client</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Category</th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Notes</th>
                  <th className="px-5 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">Duration</th>
                  <th className="px-5 py-3 w-12" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {entries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-14 text-center text-sm text-slate-400">
                      No support time logged yet.
                    </td>
                  </tr>
                ) : entries.map(e => (
                  <tr key={e.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-5 py-3 text-slate-500 font-mono text-xs">{e.date}</td>
                    <td className="px-5 py-3 text-slate-700 font-medium">{e.groupName ?? "—"}</td>
                    <td className="px-5 py-3">
                      <Badge variant="secondary" className={cn("text-xs font-normal", CATEGORY_TONES[e.category] ?? CATEGORY_TONES.other)}>
                        {CATEGORY_LABELS[e.category] ?? e.category}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-slate-500 text-xs max-w-[200px] truncate">{e.description ?? "—"}</td>
                    <td className="px-5 py-3 text-right font-semibold text-slate-900">
                      {e.durationMinutes >= 60
                        ? `${Math.floor(e.durationMinutes / 60)}h ${e.durationMinutes % 60 > 0 ? `${e.durationMinutes % 60}m` : ""}`
                        : `${e.durationMinutes}m`}
                    </td>
                    <td className="px-5 py-3">
                      <Button
                        variant="ghost" size="icon" className="h-7 w-7 text-slate-300 hover:text-red-500"
                        onClick={() => deleteEntry.mutate(e.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Log Time Dialog */}
      <Dialog open={logOpen} onOpenChange={setLogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Log Support Time</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pt-1">
              <div className="grid grid-cols-2 gap-4">
                <FormField control={form.control} name="date" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Date</FormLabel>
                    <FormControl><Input type="date" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="durationMinutes" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Duration (min)</FormLabel>
                    <FormControl><Input type="number" min={1} placeholder="e.g. 45" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>

              <FormField control={form.control} name="category" render={({ field }) => (
                <FormItem>
                  <FormLabel>Category</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {Object.entries(CATEGORY_LABELS).map(([val, label]) => (
                        <SelectItem key={val} value={val}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="groupId" render={({ field }) => (
                <FormItem>
                  <FormLabel>Client Group <span className="text-slate-400 font-normal">(optional)</span></FormLabel>
                  <Select value={field.value ?? ""} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger><SelectValue placeholder="All clients / general" /></SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="">All clients / general</SelectItem>
                      {groups.filter(g => g.name?.trim()).map(g => (
                        <SelectItem key={g.id} value={String(g.id)}>{g.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="description" render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes <span className="text-slate-400 font-normal">(optional)</span></FormLabel>
                  <FormControl>
                    <Textarea placeholder="What did you work on?" rows={2} className="resize-none" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <DialogFooter className="pt-2">
                <Button type="button" variant="ghost" onClick={() => setLogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={createEntry.isPending} className="bg-slate-900 hover:bg-slate-800 text-white">
                  {createEntry.isPending ? "Saving…" : "Log Time"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

    </div>
  );
}
