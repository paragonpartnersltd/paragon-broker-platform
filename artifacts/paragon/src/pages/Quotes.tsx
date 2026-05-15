import { useState, useEffect, useMemo } from "react";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useUser } from "@clerk/react";
import { useLocation } from "wouter";
import { useListGroups, getListGroupsQueryKey, useCreateGroup } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Checkbox } from "@/components/ui/checkbox";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Plus, Search, Trash2, ExternalLink, Pencil, MoreHorizontal, X, FileSearch } from "lucide-react";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from "@/components/ui/context-menu";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { quotesApi, QuoteAnalysis, COVERAGE_TYPES } from "@/lib/quotesApi";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { ListCard, ListRow, RowMeta, ListEmpty, ListRowSkeleton } from "@/components/ui/list-card";
import { Toolbar, ToolbarSelect } from "@/components/ui/toolbar";
import { StatusBadge } from "@/components/ui/status-badge";

const NEW_GROUP_SENTINEL = "__new__";

// ── Status config ──────────────────────────────────────────────────────────
const STATUS_LABELS: Record<string, string> = {
  draft:        "Draft",
  under_review: "In Review",
  sent:         "Sent",
  sold:         "Sold",
};

const STATUS_BAR_COLOR: Record<string, string> = {
  draft:        "#F59E0B",
  under_review: "#3B82F6",
  sent:         "#6366F1",
  sold:         "#10B981",
};

function statusPill(s: string): { label: string; style?: React.CSSProperties; cls?: string } {
  const label = STATUS_LABELS[s] ?? "Draft";
  if (s === "draft")        return { label, style: { backgroundColor: "#FAEEDA", color: "#854F0B", borderColor: "#F0D5B0" } };
  if (s === "under_review") return { label, cls: "bg-blue-50 text-blue-600 border-blue-200" };
  if (s === "sent")         return { label, cls: "bg-indigo-50 text-indigo-600 border-indigo-200" };
  if (s === "sold")         return { label, cls: "bg-emerald-50 text-emerald-700 border-emerald-200" };
  return { label, style: { backgroundColor: "#FAEEDA", color: "#854F0B", borderColor: "#F0D5B0" } };
}

// ── Coverage type labels ───────────────────────────────────────────────────
const CT_LABELS: Record<string, string> = {
  medical:      "Medical",
  dental:       "Dental",
  vision:       "Vision",
  life:         "Life",
  std:          "STD",
  ltd:          "LTD",
  vol_life:     "Vol Life",
  vol_ci:       "Critical Illness",
  vol_accident: "Accident",
  vol_hospital: "Hospital",
};

function benefitLinesText(cts: string[] | null | undefined): string {
  if (!cts?.length) return "—";
  const labels = cts.slice(0, 3).map(ct => CT_LABELS[ct] ?? ct.replace(/_/g, " "));
  const overflow = cts.length - 3;
  return labels.join(" · ") + (overflow > 0 ? ` · +${overflow}` : "");
}

function fmtDate(d: string | null | undefined): string {
  if (!d) return "—";
  try { return format(new Date(d + "T00:00:00"), "MMM d, yyyy"); } catch { return d; }
}

function stripGroupPrefix(title: string, groupName: string): string {
  const stripped = title.toLowerCase().startsWith(groupName.toLowerCase())
    ? title.slice(groupName.length).replace(/^[\s\-–—·,]+/, "")
    : title;
  return stripped || title;
}

// ── Filter / sort options ──────────────────────────────────────────────────
const STATUS_OPTIONS = [
  { value: "all",          label: "All status"  },
  { value: "draft",        label: "Draft"        },
  { value: "under_review", label: "In Review"    },
  { value: "sent",         label: "Sent"         },
  { value: "sold",         label: "Sold"         },
];

const BENEFIT_OPTIONS = [
  { value: "all",     label: "All lines" },
  { value: "medical", label: "Medical"   },
  { value: "dental",  label: "Dental"    },
  { value: "vision",  label: "Vision"    },
  { value: "life",    label: "Life"      },
];

const SORT_OPTIONS = [
  { value: "effectiveDate", label: "Sort: Effective date ↑" },
  { value: "createdAtDesc", label: "Sort: Date created ↓"   },
  { value: "groupName",     label: "Sort: Group name A–Z"   },
];

type SortKey = "effectiveDate" | "createdAtDesc" | "groupName";

function readLS<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}
function writeLS(key: string, val: unknown) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

// ── Form schemas ───────────────────────────────────────────────────────────
const groupSchema = z.object({
  name: z.string().min(1, "Required"),
  carrier: z.string().min(1, "Required"),
  policyNumber: z.string().optional(),
  memberCount: z.coerce.number().optional(),
  renewalDate: z.string().optional(),
});

const createSchema = z.object({
  groupId: z.coerce.number().min(1, "Group is required"),
  title: z.string().min(1, "Title is required"),
  effectiveDate: z.string().optional(),
  coverageTypes: z.array(z.string()).min(1, "Select at least one coverage"),
  brokerName: z.string().optional(),
  brokerageName: z.string().optional(),
  noCurrentCarrier: z.boolean().default(false),
});

// ── Main page ──────────────────────────────────────────────────────────────
export default function Quotes() {
  usePageTitle("Plan Analysis");
  const [, navigate] = useLocation();
  const { user } = useUser();
  const { data: groups } = useListGroups();
  const createGroup = useCreateGroup();
  const queryClient = useQueryClient();

  // data
  const [analyses, setAnalyses] = useState<QuoteAnalysis[]>([]);
  const [loading, setLoading] = useState(true);

  // dialog
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [showNewGroupForm, setShowNewGroupForm] = useState(false);

  // filter / sort state — persisted
  const [searchTerm,    setSearchTerm]    = useState("");
  const [statusFilter,  setStatusFilter]  = useState<string>(() => readLS("pq-status",  "all"));
  const [benefitFilter, setBenefitFilter] = useState<string>(() => readLS("pq-benefit", "all"));
  const [sortBy,        setSortBy]        = useState<SortKey>(() => readLS("pq-sort",   "effectiveDate"));

  useEffect(() => { writeLS("pq-status",  statusFilter);  }, [statusFilter]);
  useEffect(() => { writeLS("pq-benefit", benefitFilter); }, [benefitFilter]);
  useEffect(() => { writeLS("pq-sort",    sortBy);        }, [sortBy]);

  // selection
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  // crud
  const [deleting,       setDeleting]       = useState<number | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);
  const [renameTarget,   setRenameTarget]   = useState<QuoteAnalysis | null>(null);
  const [renameValue,    setRenameValue]    = useState("");

  useEffect(() => {
    quotesApi.list().then(setAnalyses).finally(() => setLoading(false));
  }, []);

  // ── Filtering + sorting ──────────────────────────────────────────────────
  const filtered = useMemo(() => {
    let result = analyses;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      result = result.filter(a =>
        a.title.toLowerCase().includes(q) ||
        a.groupName.toLowerCase().includes(q) ||
        (a.brokerName ?? "").toLowerCase().includes(q)
      );
    }
    if (statusFilter !== "all") {
      result = result.filter(a => (a.status ?? "draft") === statusFilter);
    }
    if (benefitFilter !== "all") {
      result = result.filter(a => (a.coverageTypes ?? []).includes(benefitFilter));
    }
    return [...result].sort((a, b) => {
      if (sortBy === "effectiveDate") {
        const da = a.effectiveDate ? new Date(a.effectiveDate).getTime() : Infinity;
        const db = b.effectiveDate ? new Date(b.effectiveDate).getTime() : Infinity;
        return da - db;
      }
      if (sortBy === "createdAtDesc") {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      return a.groupName.localeCompare(b.groupName);
    });
  }, [analyses, searchTerm, statusFilter, benefitFilter, sortBy]);

  const hasActiveFilters = statusFilter !== "all" || benefitFilter !== "all";
  const clearFilters = () => { setStatusFilter("all"); setBenefitFilter("all"); };

  // ── Forms ────────────────────────────────────────────────────────────────
  const form = useForm<z.infer<typeof createSchema>>({
    resolver: zodResolver(createSchema),
    defaultValues: { groupId: undefined as any, title: "", effectiveDate: "", coverageTypes: [], brokerName: "", brokerageName: "", noCurrentCarrier: false },
  });
  const groupForm = useForm<z.infer<typeof groupSchema>>({
    resolver: zodResolver(groupSchema),
    defaultValues: { name: "", carrier: "", policyNumber: "", memberCount: undefined, renewalDate: "" },
  });
  const selectedCoverages = form.watch("coverageTypes");

  const onSubmit = async (data: z.infer<typeof createSchema>) => {
    const group = groups?.find(g => g.id === data.groupId);
    const analysis = await quotesApi.create({
      groupId: data.groupId,
      groupName: group?.name ?? "Unknown Group",
      title: data.title,
      effectiveDate: data.effectiveDate || undefined,
      coverageTypes: data.coverageTypes,
      brokerName: data.brokerName || user?.fullName || user?.firstName || undefined,
      brokerageName: data.brokerageName || undefined,
      analystName: [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.fullName || undefined,
      noCurrentCarrier: data.noCurrentCarrier || false,
    });
    setIsCreateOpen(false);
    form.reset();
    navigate(`/quotes/${analysis.id}`);
  };

  const onCreateGroup = (data: z.infer<typeof groupSchema>) => {
    createGroup.mutate({
      data: {
        ...data,
        renewalDate: data.renewalDate ? new Date(data.renewalDate).toISOString() : null,
        policyNumber: data.policyNumber || null,
        memberCount: data.memberCount || null,
      }
    }, {
      onSuccess: (newGroup) => {
        queryClient.invalidateQueries({ queryKey: getListGroupsQueryKey() });
        form.setValue("groupId", newGroup.id);
        setShowNewGroupForm(false);
        groupForm.reset();
      }
    });
  };

  // ── Delete ───────────────────────────────────────────────────────────────
  const handleDelete = (id: number, e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    setDeleteTargetId(id);
  };
  const confirmDelete = async () => {
    if (deleteTargetId == null) return;
    setDeleting(deleteTargetId);
    await quotesApi.delete(deleteTargetId);
    setAnalyses(prev => prev.filter(a => a.id !== deleteTargetId));
    setSelectedIds(prev => { const n = new Set(prev); n.delete(deleteTargetId!); return n; });
    setDeleting(null);
    setDeleteTargetId(null);
  };

  // ── Rename ───────────────────────────────────────────────────────────────
  const renameAnalysis = (a: QuoteAnalysis, e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    setRenameTarget(a); setRenameValue(a.title);
  };
  const confirmRename = async () => {
    if (!renameTarget) return;
    const trimmed = renameValue.trim();
    if (trimmed && trimmed !== renameTarget.title) {
      await quotesApi.update(renameTarget.id, { title: trimmed });
      setAnalyses(prev => prev.map(x => x.id === renameTarget.id ? { ...x, title: trimmed } : x));
    }
    setRenameTarget(null);
  };

  // ── Toggle row selection ─────────────────────────────────────────────────
  const toggleSelect = (id: number, checked: boolean) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (checked) next.add(id); else next.delete(id);
      return next;
    });
  };

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">

      <PageHeader
        eyebrow="Overview"
        title="Plan Analysis"
        description="Compare carrier quotes, run AI recommendations, and generate benefit guides"
        action={
          <Dialog open={isCreateOpen} onOpenChange={(open) => {
            setIsCreateOpen(open);
            if (!open) { setShowNewGroupForm(false); form.reset(); groupForm.reset(); }
          }}>
          <DialogTrigger asChild>
            <Button className="gap-2">
              <Plus className="h-4 w-4" /> New Analysis
            </Button>
          </DialogTrigger>

          {/* Create dialog — unchanged logic */}
          <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Create Plan Analysis</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField control={form.control} name="groupId" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Employer Group</FormLabel>
                      <Select
                        onValueChange={(v) => {
                          if (v === NEW_GROUP_SENTINEL) { setShowNewGroupForm(true); form.setValue("groupId", 0 as any); }
                          else { setShowNewGroupForm(false); form.setValue("groupId", parseInt(v)); }
                        }}
                        value={showNewGroupForm ? NEW_GROUP_SENTINEL : field.value?.toString() || ""}
                      >
                        <FormControl><SelectTrigger><SelectValue placeholder="Select or create" /></SelectTrigger></FormControl>
                        <SelectContent>
                          {groups?.map(g => <SelectItem key={g.id} value={g.id.toString()}>{g.name}</SelectItem>)}
                          {groups && groups.length > 0 && <Separator className="my-1" />}
                          <SelectItem value={NEW_GROUP_SENTINEL}>
                            <span className="flex items-center gap-1.5 text-primary font-medium">
                              <Plus className="h-3.5 w-3.5" /> Create new group
                            </span>
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="title" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Analysis Title</FormLabel>
                      <FormControl><Input placeholder="2025 Ancillary Renewal" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>

                {showNewGroupForm && (
                  <div className="border border-dashed border-primary/40 rounded-lg p-4 bg-primary/[0.03] space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-primary">New Employer Group</p>
                      <button type="button" onClick={() => { setShowNewGroupForm(false); form.setValue("groupId", 0 as any); groupForm.reset(); }} className="text-xs text-muted-foreground hover:text-foreground">Cancel</button>
                    </div>
                    <Form {...groupForm}>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <FormField control={groupForm.control} name="name" render={({ field }) => (
                          <FormItem><FormLabel className="text-xs">Group Name *</FormLabel><FormControl><Input placeholder="Acme Corp" className="h-8 text-sm" {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={groupForm.control} name="carrier" render={({ field }) => (
                          <FormItem><FormLabel className="text-xs">Current Carrier *</FormLabel><FormControl><Input placeholder="BlueCross" className="h-8 text-sm" {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                      </div>
                      <Button type="button" size="sm" variant="outline" className="mt-2 border-primary/40 text-primary hover:bg-primary/10" disabled={createGroup.isPending} onClick={groupForm.handleSubmit(onCreateGroup)}>
                        {createGroup.isPending ? "Adding..." : "Add Group & Continue"}
                      </Button>
                    </Form>
                  </div>
                )}

                <FormField control={form.control} name="effectiveDate" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Effective Date</FormLabel>
                    <FormControl><Input type="date" {...field} /></FormControl>
                  </FormItem>
                )} />

                <FormField control={form.control} name="noCurrentCarrier" render={({ field }) => (
                  <FormItem className="flex items-start gap-3 rounded-md border px-4 py-3 bg-muted/30">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={field.onChange} className="mt-0.5" />
                    </FormControl>
                    <div className="leading-snug">
                      <FormLabel className="text-sm font-medium cursor-pointer">No current carrier (new account)</FormLabel>
                      <p className="text-xs text-muted-foreground mt-0.5">All plan columns will show as Proposed 1, 2, 3… with no current or renewal rate inputs.</p>
                    </div>
                  </FormItem>
                )} />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField control={form.control} name="brokerName" render={({ field }) => (
                    <FormItem><FormLabel>Broker Name</FormLabel><FormControl><Input placeholder="Jane Smith" {...field} /></FormControl></FormItem>
                  )} />
                  <FormField control={form.control} name="brokerageName" render={({ field }) => (
                    <FormItem><FormLabel>Brokerage / Firm</FormLabel><FormControl><Input placeholder="Acme Benefits LLC" {...field} /></FormControl></FormItem>
                  )} />
                </div>

                <FormField control={form.control} name="coverageTypes" render={() => (
                  <FormItem>
                    <FormLabel>Coverage Lines to Compare</FormLabel>
                    <div className="grid grid-cols-2 gap-2 mt-1">
                      {COVERAGE_TYPES.map(ct => (
                        <div key={ct.value} className="flex items-center space-x-2">
                          <Checkbox
                            id={ct.value}
                            checked={selectedCoverages.includes(ct.value)}
                            onCheckedChange={(checked) => {
                              const current = form.getValues("coverageTypes");
                              form.setValue("coverageTypes", checked ? [...current, ct.value] : current.filter(v => v !== ct.value));
                            }}
                          />
                          <label htmlFor={ct.value} className="text-sm cursor-pointer">{ct.label}</label>
                        </div>
                      ))}
                    </div>
                    <FormMessage />
                  </FormItem>
                )} />

                <DialogFooter>
                  <Button type="submit" disabled={showNewGroupForm || form.formState.isSubmitting}>
                    {form.formState.isSubmitting ? "Creating..." : "Create & Open"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
        }
      />

      {/* ── Toolbar — or bulk action bar when rows are selected ── */}
      {selectedIds.size > 0 ? (
        <div className="flex items-center gap-3 h-9 px-3 rounded-xl border border-violet-200 bg-violet-50/60">
          <span className="text-[13px] font-medium text-[#5333FC]">
            {selectedIds.size} selected
          </span>
          <div className="w-px h-4 bg-violet-200" />
          <button
            className="text-[13px] text-slate-600 hover:text-rose-600 transition-colors"
            onClick={() => setDeleteTargetId(Array.from(selectedIds)[0])}
          >
            Delete
          </button>
          <div className="flex-1" />
          <button
            className="text-[13px] text-slate-500 hover:text-slate-800 transition-colors"
            onClick={() => setSelectedIds(new Set())}
          >
            Cancel
          </button>
        </div>
      ) : (
        <Toolbar
          search={{ value: searchTerm, onChange: setSearchTerm, placeholder: "Search by group or title…" }}
          filters={
            <>
              <ToolbarSelect value={statusFilter}  onValueChange={setStatusFilter}  options={STATUS_OPTIONS}  />
              <ToolbarSelect value={benefitFilter} onValueChange={setBenefitFilter} options={BENEFIT_OPTIONS} />
              <ToolbarSelect value={sortBy}        onValueChange={(v) => setSortBy(v as SortKey)} options={SORT_OPTIONS} className="min-w-[200px]" />
            </>
          }
        />
      )}

      {/* ── Active filter chips ── */}
      {hasActiveFilters && (
        <div className="flex items-center gap-2 flex-wrap -mt-2">
          {statusFilter !== "all" && (
            <button
              onClick={() => setStatusFilter("all")}
              className="inline-flex items-center gap-1 text-[12px] font-normal px-2.5 py-1 rounded-full border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 transition-colors"
            >
              Status: {STATUS_LABELS[statusFilter] ?? statusFilter}
              <X className="h-3 w-3 text-slate-400" />
            </button>
          )}
          {benefitFilter !== "all" && (
            <button
              onClick={() => setBenefitFilter("all")}
              className="inline-flex items-center gap-1 text-[12px] font-normal px-2.5 py-1 rounded-full border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 transition-colors"
            >
              Benefit line: {CT_LABELS[benefitFilter] ?? benefitFilter}
              <X className="h-3 w-3 text-slate-400" />
            </button>
          )}
          <button onClick={clearFilters} className="text-[12px] text-slate-400 hover:text-slate-600 transition-colors underline-offset-2 hover:underline">
            Clear all
          </button>
        </div>
      )}

      {/* ── Analysis list ── */}
      {loading ? (
        <ListRowSkeleton count={5} />
      ) : analyses.length === 0 ? (
        <ListCard>
          <ListEmpty
            icon={FileSearch}
            title="Create your first Plan Analysis"
            description="Upload carrier quotes, compare benefit lines, and get AI-powered recommendations."
          />
        </ListCard>
      ) : filtered.length === 0 ? (
        <ListCard>
          <ListEmpty
            icon={Search}
            title="No analyses match your filters"
            description="Try clearing your search or filter selections."
          />
        </ListCard>
      ) : (
        <ListCard>
          {filtered.map(a => {
            const isSelected = selectedIds.has(a.id);
            return (
              <ContextMenu key={a.id}>
                <ContextMenuTrigger asChild>
                  <ListRow
                    onClick={() => navigate(`/quotes/${a.id}`)}
                    className={cn(isSelected && "bg-violet-50/50 hover:bg-violet-50/70")}
                    leading={
                      <div onClick={e => e.stopPropagation()}>
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={(checked) => toggleSelect(a.id, !!checked)}
                          className={cn(
                            "transition-opacity duration-150",
                            isSelected ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                          )}
                        />
                      </div>
                    }
                    title={
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[13.5px] font-medium text-slate-900 truncate">{a.groupName}</span>
                        <span className="text-slate-300 shrink-0">·</span>
                        <span className="text-[13px] text-slate-500 truncate font-normal">
                          {stripGroupPrefix(a.title, a.groupName)}
                        </span>
                      </span>
                    }
                    badge={<StatusBadge status={a.status ?? "draft"} label={STATUS_LABELS[a.status ?? "draft"]} />}
                    subtitle={benefitLinesText(a.coverageTypes)}
                    meta={
                      <RowMeta
                        primary={fmtDate(a.effectiveDate)}
                        secondary={a.brokerName || undefined}
                      />
                    }
                    trailing={
                      <div className="shrink-0 flex items-center gap-0.5" onClick={e => e.stopPropagation()}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button className="h-7 w-7 inline-flex items-center justify-center rounded text-slate-300 hover:text-slate-600 hover:bg-slate-100 transition-colors opacity-0 group-hover:opacity-100">
                              <MoreHorizontal className="h-4 w-4" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44">
                            <DropdownMenuItem onClick={() => navigate(`/quotes/${a.id}`)}>
                              <ExternalLink className="mr-2 h-4 w-4" /> Open
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={(e) => renameAnalysis(a, e as any)}>
                              <Pencil className="mr-2 h-4 w-4" /> Rename
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive focus:bg-destructive/10"
                              onClick={(e) => handleDelete(a.id, e as any)}
                            >
                              <Trash2 className="mr-2 h-4 w-4" /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    }
                  />
                </ContextMenuTrigger>
                <ContextMenuContent>
                  <ContextMenuItem onClick={() => navigate(`/quotes/${a.id}`)}>
                    <ExternalLink className="mr-2 h-4 w-4" /> Open
                  </ContextMenuItem>
                  <ContextMenuItem onClick={(e) => renameAnalysis(a, e as any)}>
                    <Pencil className="mr-2 h-4 w-4" /> Rename
                  </ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    className="text-destructive focus:text-destructive focus:bg-destructive/10"
                    disabled={deleting === a.id}
                    onClick={(e) => handleDelete(a.id, e as any)}
                  >
                    <Trash2 className="mr-2 h-4 w-4" /> Delete
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
            );
          })}
        </ListCard>
      )}

      {/* ── Rename dialog ── */}
      <AlertDialog open={!!renameTarget} onOpenChange={open => !open && setRenameTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rename analysis</AlertDialogTitle>
          </AlertDialogHeader>
          <div className="py-2">
            <Label className="text-sm text-slate-600 mb-1.5 block">New title</Label>
            <Input
              value={renameValue}
              onChange={e => setRenameValue(e.target.value)}
              onKeyDown={e => e.key === "Enter" && confirmRename()}
              autoFocus
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmRename}>Save</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Delete confirmation ── */}
      <AlertDialog open={deleteTargetId != null} onOpenChange={open => !open && setDeleteTargetId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete plan analysis?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the analysis and all uploaded plan data. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              disabled={deleting != null}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting != null ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
}
