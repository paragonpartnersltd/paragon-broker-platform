import { useState } from "react";
import { useUser } from "@clerk/react";
import { Link, useLocation } from "wouter";
import {
  useListSalesAnalyses, useCreateSalesAnalysis, useListGroups, useCreateGroup,
  getListSalesAnalysesQueryKey, getListGroupsQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendingUp, Plus, Search, ChevronDown, ChevronUp } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { format } from "date-fns";

const NEW_GROUP_SENTINEL = "__new__";

const groupSchema = z.object({
  name: z.string().min(1, "Group name is required"),
  carrier: z.string().min(1, "Carrier is required"),
  policyNumber: z.string().optional(),
  memberCount: z.coerce.number().optional(),
  renewalDate: z.string().optional(),
});

const salesSchema = z.object({
  groupId: z.coerce.number().min(1, "Group is required"),
  title: z.string().min(1, "Title is required"),
  renewalCarrier: z.string().min(1, "Renewal carrier is required"),
  renewalPremium: z.coerce.number().optional(),
  alternativeCarrier: z.string().optional(),
  alternativePremium: z.coerce.number().optional(),
  memberCount: z.coerce.number().optional(),
  notes: z.string().optional(),
});

export default function Sales() {
  const { user } = useUser();
  const searchParams = new URLSearchParams(window.location.search);
  const initialGroupId = searchParams.get("groupId");

  const { data: analyses, isLoading } = useListSalesAnalyses(
    initialGroupId ? { groupId: parseInt(initialGroupId) } : undefined
  );

  const { data: groups } = useListGroups();
  const createSales = useCreateSalesAnalysis();
  const createGroup = useCreateGroup();
  const queryClient = useQueryClient();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [showNewGroupForm, setShowNewGroupForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const form = useForm<z.infer<typeof salesSchema>>({
    resolver: zodResolver(salesSchema),
    defaultValues: {
      groupId: initialGroupId ? parseInt(initialGroupId) : undefined,
      title: "",
      renewalCarrier: "",
      renewalPremium: undefined,
      alternativeCarrier: "",
      alternativePremium: undefined,
      memberCount: undefined,
      notes: "",
    }
  });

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

  const onSubmit = (data: z.infer<typeof salesSchema>) => {
    createSales.mutate({
      data: {
        ...data,
        renewalPremium: data.renewalPremium || null,
        alternativePremium: data.alternativePremium || null,
        alternativeCarrier: data.alternativeCarrier || null,
        memberCount: data.memberCount || null,
        notes: data.notes || null
      }
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListSalesAnalysesQueryKey() });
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

  const filteredAnalyses = analyses?.filter(a => {
    return a.groupName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.title.toLowerCase().includes(searchTerm.toLowerCase());
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Sales Analysis</h1>
          <p className="text-sm text-slate-500 mt-1">Compare quotes and project renewal savings.</p>
        </div>
        <Dialog open={isCreateOpen} onOpenChange={(open) => {
          setIsCreateOpen(open);
          if (!open) {
            setShowNewGroupForm(false);
            form.reset();
            groupForm.reset();
          }
        }}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" /> New Analysis</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[620px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Create Sales Analysis</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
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
                  <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Analysis Title</FormLabel>
                        <FormControl>
                          <Input placeholder="2024 Renewal Compare" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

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

                <div className="grid grid-cols-2 gap-4 border p-4 rounded-md mt-2">
                  <div className="col-span-2 text-sm font-semibold mb-1">Incumbent / Renewal Plan</div>
                  <FormField
                    control={form.control}
                    name="renewalCarrier"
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
                  <FormField
                    control={form.control}
                    name="renewalPremium"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Annual Premium ($)</FormLabel>
                        <FormControl>
                          <Input type="number" placeholder="500000" {...field} value={field.value || ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4 border p-4 rounded-md">
                  <div className="col-span-2 text-sm font-semibold mb-1">Alternative Plan <span className="font-normal text-muted-foreground">(Optional)</span></div>
                  <FormField
                    control={form.control}
                    name="alternativeCarrier"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Carrier</FormLabel>
                        <FormControl>
                          <Input placeholder="Aetna" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="alternativePremium"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Annual Premium ($)</FormLabel>
                        <FormControl>
                          <Input type="number" placeholder="450000" {...field} value={field.value || ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <DialogFooter className="mt-4">
                  <Button type="submit" disabled={createSales.isPending || showNewGroupForm}>
                    {createSales.isPending ? "Creating..." : "Create Analysis"}
                  </Button>
                </DialogFooter>
                {showNewGroupForm && (
                  <p className="text-xs text-center text-muted-foreground -mt-2">
                    Add and confirm the group above before creating the analysis.
                  </p>
                )}
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      <Card className="border-slate-200/60 shadow-sm">
        <CardHeader className="bg-white pb-4 border-b border-slate-100">
          <div className="flex items-center justify-between gap-4">
            <div>
              <CardTitle className="text-lg font-medium text-slate-800">Analyses</CardTitle>
              <CardDescription>Renewal vs alternative comparisons</CardDescription>
            </div>
            <div className="relative w-full sm:max-w-sm">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                placeholder="Search analyses..."
                className="pl-9"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {[1,2,3,4,5].map(i => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          ) : filteredAnalyses?.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-slate-500 uppercase bg-slate-50/50 border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-4 font-medium">Title</th>
                    <th className="px-6 py-4 font-medium">Group</th>
                    <th className="px-6 py-4 font-medium">Comparison</th>
                    <th className="px-6 py-4 font-medium text-right">Projected Savings</th>
                    <th className="px-6 py-4 font-medium">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAnalyses.map(analysis => (
                    <tr key={analysis.id} className="bg-white hover:bg-slate-50/70 transition-colors">
                      <td className="px-6 py-4 font-medium">
                        <Link href={`/sales/${analysis.id}`} className="flex items-center text-slate-900 hover:underline">
                          <TrendingUp className="h-4 w-4 mr-2 text-slate-400" />
                          {analysis.title}
                        </Link>
                      </td>
                      <td className="px-6 py-4 text-slate-700">{analysis.groupName}</td>
                      <td className="px-6 py-4 text-slate-500 text-sm">
                        {analysis.renewalCarrier} vs {analysis.alternativeCarrier || 'Alternative'}
                      </td>
                      <td className="px-6 py-4 text-right">
                        {analysis.savings !== null && analysis.savings !== undefined ? (
                          <span className={`font-semibold ${analysis.savings > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                            {analysis.savings > 0 ? '+' : ''}{formatCurrency(analysis.savings)}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-slate-500 text-sm">
                        {format(new Date(analysis.createdAt), 'MMM d, yyyy')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-12 text-center text-sm text-slate-500">No sales analyses found.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
