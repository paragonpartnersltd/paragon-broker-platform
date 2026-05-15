import { useState } from "react";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useUser } from "@clerk/react";
import { Link, useLocation } from "wouter";
import {
  useListAudits, useCreateAudit, useListGroups, useCreateGroup,
  useDeleteAudit,
  getListAuditsQueryKey, getListGroupsQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Skeleton } from "@/components/ui/skeleton";
import { FileCheck, Plus, Search, Filter, ChevronDown, ChevronRight, Layers } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from "@/components/ui/context-menu";
import { formatCurrency } from "@/lib/utils";
import { format } from "date-fns";
import { Checkbox } from "@/components/ui/checkbox";

const NEW_GROUP_SENTINEL = "__new__";

const LINE_OPTIONS = [
  { value: "medical", label: "Medical" },
  { value: "dental", label: "Dental" },
  { value: "vision", label: "Vision" },
  { value: "basic_life", label: "Basic Life / AD&D" },
  { value: "vol_life", label: "Voluntary Life" },
  { value: "std", label: "Short-Term Disability" },
  { value: "ltd", label: "Long-Term Disability" },
  { value: "accident", label: "Accident" },
  { value: "critical_illness", label: "Critical Illness" },
  { value: "hospital", label: "Hospital Indemnity" },
  { value: "other", label: "Other" },
] as const;

const LINE_LABEL_MAP: Record<string, string> = Object.fromEntries(
  LINE_OPTIONS.map((l) => [l.value, l.label]),
);

const groupSchema = z.object({
  name: z.string().min(1, "Group name is required"),
  carrier: z.string().min(1, "Carrier is required"),
  policyNumber: z.string().optional(),
  memberCount: z.coerce.number().optional(),
  renewalDate: z.string().optional(),
});

const lineInputSchema = z.object({
  lineOfCoverage: z.string().min(1),
  carrier: z.string().min(1, "Carrier is required for each line"),
});

const auditSchema = z.object({
  groupId: z.coerce.number().min(1, "Group is required"),
  period: z.string().min(1, "Period is required"),
  type: z.enum(["membership", "sales"]),
  notes: z.string().optional(),
  lines: z.array(lineInputSchema).min(1, "Add at least one line of coverage"),
});

export default function Audit() {
  usePageTitle("Membership Audits");
  const { user } = useUser();
  const [loc] = useLocation();
  const searchParams = new URLSearchParams(window.location.search);
  const initialGroupId = searchParams.get("groupId");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const { data: audits, isLoading } = useListAudits(
    initialGroupId ? { groupId: parseInt(initialGroupId) } : undefined
  );

  const { data: groups } = useListGroups();
  const createAudit = useCreateAudit();
  const createGroup = useCreateGroup();
  const deleteAudit = useDeleteAudit();
  const queryClient = useQueryClient();

  const [deleteTarget, setDeleteTarget] = useState<{ id: number; groupName: string } | null>(null);
  const [renameTarget, setRenameTarget] = useState<{ id: number; groupId: number; groupName: string } | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const handleRename = (audit: { id: number; groupId: number; groupName: string }) => {
    setRenameTarget(audit);
    setRenameValue(audit.groupName);
  };

  const confirmRename = async () => {
    if (!renameTarget || !renameValue.trim() || renameValue.trim() === renameTarget.groupName) {
      setRenameTarget(null);
      return;
    }
    await fetch(`/api/groups/${renameTarget.groupId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: renameValue.trim() }),
    });
    queryClient.invalidateQueries({ queryKey: getListAuditsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListGroupsQueryKey() });
    setRenameTarget(null);
  };

  const handleDelete = (audit: { id: number; groupName: string }) => {
    setDeleteTarget(audit);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    deleteAudit.mutate({ id: deleteTarget.id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListAuditsQueryKey() });
        setDeleteTarget(null);
      },
    });
  };
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [showNewGroupForm, setShowNewGroupForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  const form = useForm<z.infer<typeof auditSchema>>({
    resolver: zodResolver(auditSchema),
    defaultValues: {
      groupId: initialGroupId ? parseInt(initialGroupId) : undefined,
      period: format(new Date(), "yyyy-MM"),
      type: "membership",
      notes: "",
      lines: [{ lineOfCoverage: "medical", carrier: "" }],
    }
  });

  const watchedLines = form.watch("lines") ?? [];
  const selectedGroupId = form.watch("groupId");
  const selectedGroup = groups?.find((g) => g.id === selectedGroupId);

  const toggleLine = (lineValue: string) => {
    const current = form.getValues("lines") ?? [];
    const exists = current.findIndex((l) => l.lineOfCoverage === lineValue);
    if (exists >= 0) {
      const next = current.filter((_, i) => i !== exists);
      form.setValue("lines", next, { shouldValidate: true });
    } else {
      form.setValue(
        "lines",
        [...current, { lineOfCoverage: lineValue, carrier: selectedGroup?.carrier ?? "" }],
        { shouldValidate: true },
      );
    }
  };

  const updateLineCarrier = (lineValue: string, carrier: string) => {
    const current = form.getValues("lines") ?? [];
    form.setValue(
      "lines",
      current.map((l) => (l.lineOfCoverage === lineValue ? { ...l, carrier } : l)),
      { shouldValidate: true },
    );
  };

  const groupForm = useForm<z.infer<typeof groupSchema>>({
    resolver: zodResolver(groupSchema),
    defaultValues: {
      name: "",
      carrier: "",
      policyNumber: "",
      memberCount: undefined,
      renewalDate: "",
    }
  });

  const onSubmit = (data: z.infer<typeof auditSchema>) => {
    // Single line → create as standalone audit (no package wrapper)
    // Multiple lines → create a package with children
    const payload = data.lines.length === 1
      ? {
          groupId: data.groupId,
          period: data.period,
          type: data.type,
          notes: data.notes,
          lineOfCoverage: data.lines[0].lineOfCoverage,
          carrier: data.lines[0].carrier,
        }
      : {
          groupId: data.groupId,
          period: data.period,
          type: data.type,
          notes: data.notes,
          lines: data.lines,
        };
    createAudit.mutate({ data: payload as any }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListAuditsQueryKey() });
        setIsCreateOpen(false);
        setShowNewGroupForm(false);
        form.reset();
        groupForm.reset();
      }
    });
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

  const handleGroupSelectChange = (value: string) => {
    if (value === NEW_GROUP_SENTINEL) {
      setShowNewGroupForm(true);
      form.setValue("groupId", 0 as any);
    } else {
      setShowNewGroupForm(false);
      form.setValue("groupId", parseInt(value));
    }
  };

  const filteredAudits = audits?.filter(a => {
    const matchesSearch = a.groupName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.carrier.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === "all" || a.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Operations"
        title="Membership Audits"
        description="Review group rosters and identify overbilling."
        action={
          <Dialog open={isCreateOpen} onOpenChange={(open) => {
            setIsCreateOpen(open);
            if (!open) {
              setShowNewGroupForm(false);
              form.reset();
              groupForm.reset();
            }
          }}>
          <DialogTrigger asChild>
            <Button className="gap-2"><Plus className="h-4 w-4" /> New Audit</Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Create New Audit</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="groupId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Employer Group</FormLabel>
                      <Select
                        onValueChange={handleGroupSelectChange}
                        value={showNewGroupForm ? NEW_GROUP_SENTINEL : field.value?.toString() || ""}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select or create a group" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {groups?.map(g => (
                            <SelectItem key={g.id} value={g.id.toString()}>{g.name}</SelectItem>
                          ))}
                          {groups && groups.length > 0 && (
                            <Separator className="my-1" />
                          )}
                          <SelectItem value={NEW_GROUP_SENTINEL}>
                            <span className="flex items-center gap-1.5 text-primary font-medium">
                              <Plus className="h-3.5 w-3.5" /> Create new group
                            </span>
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {showNewGroupForm && (
                  <div className="border border-dashed border-primary/40 rounded-lg p-4 bg-primary/[0.03] space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-primary">New Employer Group</p>
                      <button
                        type="button"
                        onClick={() => {
                          setShowNewGroupForm(false);
                          form.setValue("groupId", 0 as any);
                          groupForm.reset();
                        }}
                        className="text-xs text-muted-foreground hover:text-foreground"
                      >
                        Cancel
                      </button>
                    </div>
                    <Form {...groupForm}>
                      <div className="grid grid-cols-2 gap-3">
                        <FormField
                          control={groupForm.control}
                          name="name"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs">Group Name *</FormLabel>
                              <FormControl>
                                <Input placeholder="Acme Corp" className="h-8 text-sm" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={groupForm.control}
                          name="carrier"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs">Current Carrier *</FormLabel>
                              <FormControl>
                                <Input placeholder="BlueCross" className="h-8 text-sm" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={groupForm.control}
                          name="policyNumber"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs">Policy Number</FormLabel>
                              <FormControl>
                                <Input placeholder="POL-123456" className="h-8 text-sm" {...field} />
                              </FormControl>
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={groupForm.control}
                          name="memberCount"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs">Member Count</FormLabel>
                              <FormControl>
                                <Input type="number" placeholder="150" className="h-8 text-sm" {...field} value={field.value || ''} />
                              </FormControl>
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={groupForm.control}
                          name="renewalDate"
                          render={({ field }) => (
                            <FormItem className="col-span-2">
                              <FormLabel className="text-xs">Renewal Date</FormLabel>
                              <FormControl>
                                <Input type="date" className="h-8 text-sm" {...field} />
                              </FormControl>
                            </FormItem>
                          )}
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="mt-2 border-primary/40 text-primary hover:bg-primary/10"
                        disabled={createGroup.isPending}
                        onClick={groupForm.handleSubmit(onCreateGroup)}
                      >
                        {createGroup.isPending ? "Adding group..." : "Add Group & Continue"}
                      </Button>
                    </Form>
                  </div>
                )}

                <FormField
                  control={form.control}
                  name="period"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Billing Period (YYYY-MM)</FormLabel>
                      <FormControl>
                        <Input placeholder="2023-10" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Audit Type</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="membership">Membership / Roster</SelectItem>
                          <SelectItem value="sales">Sales / Quote</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="space-y-2">
                  <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                    Lines of Coverage
                  </label>
                  <p className="text-xs text-muted-foreground">
                    Select the lines included in this audit. Each line gets its own invoice + analysis with carrier-specific prompts. Select more than one to bundle them under a single audit package.
                  </p>
                  <div className="border rounded-lg divide-y">
                    {LINE_OPTIONS.map((line) => {
                      const selected = watchedLines.find((l) => l.lineOfCoverage === line.value);
                      return (
                        <div key={line.value} className="flex items-center gap-3 p-2.5">
                          <Checkbox
                            id={`line-${line.value}`}
                            checked={!!selected}
                            onCheckedChange={() => toggleLine(line.value)}
                          />
                          <label
                            htmlFor={`line-${line.value}`}
                            className="text-sm font-medium cursor-pointer flex-1"
                          >
                            {line.label}
                          </label>
                          {selected && (
                            <Input
                              placeholder="Carrier (e.g. Aetna)"
                              className="h-8 text-sm max-w-[180px]"
                              value={selected.carrier}
                              onChange={(e) => updateLineCarrier(line.value, e.target.value)}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {form.formState.errors.lines && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.lines.message as string}
                    </p>
                  )}
                </div>

                <DialogFooter>
                  <Button type="submit" disabled={createAudit.isPending || showNewGroupForm}>
                    {createAudit.isPending ? "Creating..." : "Start Audit"}
                  </Button>
                </DialogFooter>
                {showNewGroupForm && (
                  <p className="text-xs text-center text-muted-foreground -mt-2">
                    Add and confirm the group above before starting the audit.
                  </p>
                )}
              </form>
            </Form>
          </DialogContent>
        </Dialog>
        }
      />

      <Card className="border-slate-200/60 shadow-sm">
        <CardHeader className="bg-white pb-4 border-b border-slate-100">
          <div className="flex flex-col sm:flex-row gap-4 justify-between">
            <div>
              <CardTitle className="text-lg font-medium text-slate-800">Audits</CardTitle>
              <CardDescription>Roster and billing reviews</CardDescription>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative w-full sm:max-w-sm">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  placeholder="Search audits..."
                  className="pl-9"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-slate-400" />
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="Filter by status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="flagged">Flagged Issues</SelectItem>
                    <SelectItem value="complete">Complete</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-slate-500 uppercase bg-slate-50/50 border-b border-slate-100">
                <tr>
                  <th className="px-6 py-4 font-medium">Group</th>
                  <th className="px-6 py-4 font-medium">Period</th>
                  <th className="px-6 py-4 font-medium">Status</th>
                  <th className="px-6 py-4 font-medium text-right">Findings</th>
                  <th className="px-6 py-4 font-medium text-right">Overbilled</th>
                  <th className="px-6 py-4 font-medium">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  [1, 2, 3, 4, 5].map(i => (
                    <tr key={i} className="bg-white">
                      <td className="px-6 py-4"><Skeleton className="h-4 w-32" /></td>
                      <td className="px-6 py-4"><Skeleton className="h-4 w-16" /></td>
                      <td className="px-6 py-4"><Skeleton className="h-6 w-20 rounded-full" /></td>
                      <td className="px-6 py-4"><Skeleton className="h-4 w-8 ml-auto" /></td>
                      <td className="px-6 py-4"><Skeleton className="h-4 w-16 ml-auto" /></td>
                      <td className="px-6 py-4"><Skeleton className="h-4 w-24" /></td>
                    </tr>
                  ))
                ) : filteredAudits?.length ? (
                  filteredAudits.flatMap(audit => {
                    const isPackage = audit.isPackage && (audit.lineAudits?.length ?? 0) > 0;
                    const isOpen = expanded.has(audit.id);
                    const statusClass = (s: string) =>
                      s === 'complete' ? 'bg-emerald-50 text-emerald-700 border-emerald-100 hover:bg-emerald-50' :
                      s === 'pending'  ? 'bg-amber-50 text-amber-700 border-amber-100 hover:bg-amber-50' :
                      s === 'flagged'  ? 'bg-red-50 text-red-700 border-red-100 hover:bg-red-50' :
                      'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-100';
                    const rows = [
                      <ContextMenu key={audit.id}>
                        <ContextMenuTrigger asChild>
                          <tr className="bg-white hover:bg-slate-50/70 transition-colors group cursor-context-menu">
                            <td className="px-6 py-4 font-medium">
                              <div className="flex items-center">
                                {isPackage ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setExpanded((prev) => {
                                        const next = new Set(prev);
                                        if (next.has(audit.id)) next.delete(audit.id);
                                        else next.add(audit.id);
                                        return next;
                                      });
                                    }}
                                    className="mr-1 p-0.5 hover:bg-slate-100 rounded"
                                    data-testid={`expand-audit-${audit.id}`}
                                  >
                                    {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                  </button>
                                ) : (
                                  <span className="w-5" />
                                )}
                                <Link href={`/audit/${audit.id}`} className="flex items-center text-slate-900 hover:underline">
                                  {isPackage ? (
                                    <Layers className="h-4 w-4 mr-2 text-slate-400" />
                                  ) : (
                                    <FileCheck className="h-4 w-4 mr-2 text-slate-400" />
                                  )}
                                  {audit.groupName}
                                </Link>
                              </div>
                              <div className="text-xs text-slate-500 ml-10">
                                {isPackage
                                  ? `${audit.lineAudits.length} lines · ${audit.lineAudits.map(l => LINE_LABEL_MAP[l.lineOfCoverage ?? ""] ?? l.lineOfCoverage).join(", ")}`
                                  : audit.lineOfCoverage
                                    ? `${LINE_LABEL_MAP[audit.lineOfCoverage] ?? audit.lineOfCoverage} · ${audit.carrier}`
                                    : audit.carrier}
                              </div>
                            </td>
                            <td className="px-6 py-4 text-sm text-slate-600">{audit.period}</td>
                            <td className="px-6 py-4">
                              <Badge variant="secondary" className={`font-normal ${statusClass(audit.status)}`}>
                                {audit.status}
                              </Badge>
                            </td>
                            <td className="px-6 py-4 text-right font-medium text-slate-900">{audit.findingsCount}</td>
                            <td className="px-6 py-4 text-right font-semibold text-red-600">
                              {audit.overbillingAmount > 0 ? formatCurrency(audit.overbillingAmount) : '—'}
                            </td>
                            <td className="px-6 py-4 text-slate-500 text-sm">
                              {format(new Date(audit.createdAt), 'MMM d, yyyy')}
                            </td>
                          </tr>
                        </ContextMenuTrigger>
                        <ContextMenuContent className="w-44">
                          <ContextMenuItem onClick={() => window.location.href = `/audit/${audit.id}`}>
                            Open Audit
                          </ContextMenuItem>
                          <ContextMenuItem onClick={() => handleRename(audit)}>
                            Rename
                          </ContextMenuItem>
                          <ContextMenuSeparator />
                          <ContextMenuItem
                            onClick={() => handleDelete(audit)}
                            className="text-red-600 focus:text-red-700 focus:bg-red-50"
                          >
                            Delete
                          </ContextMenuItem>
                        </ContextMenuContent>
                      </ContextMenu>
                    ];

                    if (isPackage && isOpen) {
                      audit.lineAudits.forEach((child) => {
                        rows.push(
                          <tr key={`${audit.id}-${child.id}`} className="bg-slate-50/40 hover:bg-slate-50/70 transition-colors">
                            <td className="px-6 py-4 font-medium pl-14">
                              <Link href={`/audit/${child.id}`} className="flex items-center text-slate-900 hover:underline text-sm">
                                <FileCheck className="h-3.5 w-3.5 mr-2 text-slate-400" />
                                {LINE_LABEL_MAP[child.lineOfCoverage ?? ""] ?? child.lineOfCoverage}
                              </Link>
                              <div className="text-xs text-slate-500 ml-5">{child.carrier}</div>
                            </td>
                            <td className="px-6 py-4 font-mono text-sm text-slate-500">{child.period}</td>
                            <td className="px-6 py-4">
                              <Badge variant="secondary" className={`font-normal ${statusClass(child.status)}`}>
                                {child.status}
                              </Badge>
                            </td>
                            <td className="px-6 py-4 text-right text-sm text-slate-700">{child.findingsCount}</td>
                            <td className="px-6 py-4 text-right text-sm font-medium text-red-600">
                              {child.overbillingAmount > 0 ? formatCurrency(child.overbillingAmount) : '—'}
                            </td>
                            <td className="px-6 py-4 text-slate-500 text-xs">
                              {format(new Date(child.createdAt), 'MMM d, yyyy')}
                            </td>
                          </tr>
                        );
                      });
                    }

                    return rows;
                  })
                ) : (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-sm text-slate-500">No audits found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={open => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete audit?</AlertDialogTitle>
            <AlertDialogDescription>
              The audit for &ldquo;{deleteTarget?.groupName}&rdquo; will be permanently deleted. This cannot be undone.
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

      {/* Rename group dialog */}
      <Dialog open={!!renameTarget} onOpenChange={open => !open && setRenameTarget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename group</DialogTitle>
            <DialogDescription>Enter a new name for this employer group.</DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Label htmlFor="audit-rename-input" className="sr-only">Group name</Label>
            <Input
              id="audit-rename-input"
              value={renameValue}
              onChange={e => setRenameValue(e.target.value)}
              onKeyDown={e => e.key === "Enter" && confirmRename()}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameTarget(null)}>Cancel</Button>
            <Button onClick={confirmRename} disabled={!renameValue.trim()}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
