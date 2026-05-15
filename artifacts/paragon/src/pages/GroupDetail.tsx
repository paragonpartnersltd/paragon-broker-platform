import { useState } from "react";
import { useRoute, Link } from "wouter";
import { 
  useGetGroup, 
  useListAudits, 
  useListSalesAnalyses,
  useUpdateGroup,
  useDeleteGroup,
  getGetGroupQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { 
  Building, 
  Calendar, 
  Users, 
  FileText, 
  FileCheck, 
  TrendingUp, 
  ArrowLeft,
  MoreVertical,
  Pencil,
  Trash2
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatCurrency } from "@/lib/utils";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

const groupSchema = z.object({
  name: z.string().min(1, "Group name is required"),
  carrier: z.string().min(1, "Carrier is required"),
  policyNumber: z.string().optional(),
  memberCount: z.coerce.number().optional(),
  renewalDate: z.string().optional(),
  state: z.string().optional(),
  county: z.string().optional(),
  industry: z.string().optional(),
});

function statusBadgeClasses(status: string) {
  switch (status) {
    case "complete":
      return "bg-emerald-50 text-emerald-700 border-emerald-100 hover:bg-emerald-50";
    case "pending":
      return "bg-amber-50 text-amber-700 border-amber-100 hover:bg-amber-50";
    case "flagged":
      return "bg-red-50 text-red-700 border-red-100 hover:bg-red-50";
    default:
      return "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-100";
  }
}

export default function GroupDetail() {
  const [, params] = useRoute("/groups/:id");
  const groupId = parseInt(params?.id || "0");
  const queryClient = useQueryClient();

  const { data: group, isLoading: isLoadingGroup } = useGetGroup(groupId, { query: { enabled: !!groupId } });
  const { data: audits, isLoading: isLoadingAudits } = useListAudits({ groupId }, { query: { enabled: !!groupId } });
  const { data: salesAnalyses, isLoading: isLoadingSales } = useListSalesAnalyses({ groupId }, { query: { enabled: !!groupId } });
  
  const updateGroup = useUpdateGroup();
  const deleteGroup = useDeleteGroup();

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const form = useForm<z.infer<typeof groupSchema>>({
    resolver: zodResolver(groupSchema),
    values: {
      name: group?.name || "",
      carrier: group?.carrier || "",
      policyNumber: group?.policyNumber || "",
      memberCount: group?.memberCount || undefined,
      renewalDate: group?.renewalDate ? group.renewalDate.split('T')[0] : "",
      state: group?.state || "",
      county: group?.county || "",
      industry: group?.industry || "",
    }
  });

  const onEdit = (data: z.infer<typeof groupSchema>) => {
    updateGroup.mutate({ 
      id: groupId, 
      data: {
        ...data,
        renewalDate: data.renewalDate ? new Date(data.renewalDate).toISOString() : null,
        policyNumber: data.policyNumber || null,
        memberCount: data.memberCount || null,
        state: data.state || null,
        county: data.county || null,
        industry: data.industry || null,
      } 
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetGroupQueryKey(groupId) });
        setIsEditOpen(false);
      }
    });
  };

  const onDelete = () => {
    deleteGroup.mutate({ id: groupId }, {
      onSuccess: () => {
        window.location.href = "/groups";
      }
    });
  };

  if (isLoadingGroup) {
    return (
      <div className="space-y-8">
        <Skeleton className="h-32 w-full" />
        <div className="grid gap-6 md:grid-cols-3">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!group) {
    return <div className="py-12 text-center text-sm text-slate-500">Group not found</div>;
  }

  return (
    <div className="space-y-8">
      {/* Hero header card */}
      <Card className="border-slate-200/60 shadow-sm">
        <CardContent className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-4 min-w-0">
              <Link href="/groups">
                <Button variant="ghost" size="icon" className="mt-1"><ArrowLeft className="h-4 w-4" /></Button>
              </Link>
              <div className="min-w-0">
                <h1 className="text-2xl font-semibold text-slate-800 truncate">{group.name}</h1>
                <p className="text-sm text-slate-500 mt-1 flex items-center flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Building className="h-4 w-4" /> {group.carrier}
                  </span>
                  {group.policyNumber && (
                    <Badge variant="secondary" className="bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-100 font-normal font-mono text-xs">
                      {group.policyNumber}
                    </Badge>
                  )}
                  {group.industry && (
                    <Badge variant="secondary" className="bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-100 font-normal">
                      {group.industry}
                    </Badge>
                  )}
                  {(group.state || group.county) && (
                    <Badge variant="secondary" className="bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-100 font-normal">
                      {[group.county, group.state].filter(Boolean).join(", ")}
                    </Badge>
                  )}
                </p>
              </div>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon"><MoreVertical className="h-4 w-4" /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setIsEditOpen(true)}>
                  <Pencil className="h-4 w-4 mr-2" /> Edit Group
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setIsDeleteOpen(true)} className="text-destructive">
                  <Trash2 className="h-4 w-4 mr-2" /> Delete Group
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardContent>
      </Card>

      {/* KPI strip */}
      <Card className="border-slate-200/60 shadow-sm">
        <CardContent className="p-0">
          <div className="grid grid-cols-1 md:grid-cols-3 divide-x divide-y divide-slate-100">
              <div className="px-6 py-5">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">Members</div>
                <div className="text-2xl font-semibold text-slate-900 tracking-tight">{group.memberCount || "—"}</div>
              </div>
              <div className="px-6 py-5">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">Renewal Date</div>
                <div className="text-2xl font-semibold text-slate-900 tracking-tight">
                  {group.renewalDate ? format(new Date(group.renewalDate), 'MMM d, yyyy') : "—"}
                </div>
              </div>
              <div className="px-6 py-5">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">Active Policy</div>
                <div className="text-2xl font-semibold text-slate-900 tracking-tight truncate">{group.carrier}</div>
              </div>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="audits" className="w-full">
        <TabsList>
          <TabsTrigger value="audits">Membership Audits</TabsTrigger>
          <TabsTrigger value="sales">Sales Analyses</TabsTrigger>
        </TabsList>

        <TabsContent value="audits" className="mt-4">
          <Card className="border-slate-200/60 shadow-sm">
            <CardHeader className="bg-white pb-4 border-b border-slate-100">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-lg font-semibold text-slate-800">Audits</CardTitle>
                  <CardDescription>Roster and billing reviews for this group.</CardDescription>
                </div>
                <Link href={`/audit?groupId=${group.id}`}>
                  <Button variant="outline" size="sm"><FileCheck className="h-4 w-4 mr-2"/> View All Audits</Button>
                </Link>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {isLoadingAudits ? (
                <div className="p-6 space-y-3">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : audits?.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-slate-500 uppercase bg-slate-50/50 border-b border-slate-100">
                      <tr>
                        <th className="px-6 py-4 font-medium">Period</th>
                        <th className="px-6 py-4 font-medium">Carrier</th>
                        <th className="px-6 py-4 font-medium text-right">Findings</th>
                        <th className="px-6 py-4 font-medium text-right">Overbilling</th>
                        <th className="px-6 py-4 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {audits.map(audit => (
                        <tr
                          key={audit.id}
                          className="bg-white hover:bg-slate-50/70 transition-colors cursor-pointer"
                          onClick={() => { window.location.href = `/audit/${audit.id}`; }}
                        >
                          <td className="px-6 py-4 font-medium text-slate-900">{audit.period} Audit</td>
                          <td className="px-6 py-4 text-slate-700">{audit.carrier}</td>
                          <td className="px-6 py-4 text-right text-slate-700">{audit.findingsCount}</td>
                          <td className="px-6 py-4 text-right font-medium text-slate-900">{formatCurrency(audit.overbillingAmount)}</td>
                          <td className="px-6 py-4 text-right">
                            <Badge variant="secondary" className={`${statusBadgeClasses(audit.status)} font-normal`}>
                              {audit.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="py-12 text-center text-sm text-slate-500">No audits found for this group.</div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="sales" className="mt-4">
          <Card className="border-slate-200/60 shadow-sm">
            <CardHeader className="bg-white pb-4 border-b border-slate-100">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-lg font-semibold text-slate-800">Sales Analyses</CardTitle>
                  <CardDescription>Quote comparisons and renewal projections.</CardDescription>
                </div>
                <Link href={`/sales?groupId=${group.id}`}>
                  <Button variant="outline" size="sm"><TrendingUp className="h-4 w-4 mr-2"/> View All Analyses</Button>
                </Link>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {isLoadingSales ? (
                <div className="p-6 space-y-3">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : salesAnalyses?.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-slate-500 uppercase bg-slate-50/50 border-b border-slate-100">
                      <tr>
                        <th className="px-6 py-4 font-medium">Title</th>
                        <th className="px-6 py-4 font-medium">Comparison</th>
                        <th className="px-6 py-4 font-medium text-right">Est. Savings</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {salesAnalyses.map(analysis => (
                        <tr
                          key={analysis.id}
                          className="bg-white hover:bg-slate-50/70 transition-colors cursor-pointer"
                          onClick={() => { window.location.href = `/sales/${analysis.id}`; }}
                        >
                          <td className="px-6 py-4 font-medium text-slate-900">{analysis.title}</td>
                          <td className="px-6 py-4 text-slate-700">
                            {analysis.renewalCarrier} vs {analysis.alternativeCarrier || "Alternative"}
                          </td>
                          <td className="px-6 py-4 text-right font-medium text-emerald-600">
                            {formatCurrency(analysis.savings || 0)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="py-12 text-center text-sm text-slate-500">No sales analyses found for this group.</div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Edit Dialog */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Group</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onEdit)} className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Group Name</FormLabel>
                    <FormControl>
                      <Input placeholder="Acme Corp" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="carrier"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Carrier</FormLabel>
                    <FormControl>
                      <Input placeholder="BlueCross" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="policyNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Policy Number</FormLabel>
                      <FormControl>
                        <Input placeholder="POL-123" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="memberCount"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Member Count</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="100" {...field} value={field.value || ''} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="renewalDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Renewal Date</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="state"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>State</FormLabel>
                      <FormControl>
                        <Input placeholder="AZ" maxLength={2} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="county"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>County</FormLabel>
                      <FormControl>
                        <Input placeholder="Maricopa" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="industry"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Industry</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Construction" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="flex justify-end">
                <Button type="submit" disabled={updateGroup.isPending}>
                  {updateGroup.isPending ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the group
              and all associated audits, findings, and sales analyses.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {deleteGroup.isPending ? "Deleting..." : "Delete Group"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
