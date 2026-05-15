import { useState } from "react";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useListGroups, useCreateGroup, getListGroupsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Building, Plus } from "lucide-react";
import { format } from "date-fns";
import { PageHeader } from "@/components/ui/page-header";
import { ListCard, ListRow, RowIcon, RowMeta, ListEmpty, ListRowSkeleton } from "@/components/ui/list-card";
import { Toolbar } from "@/components/ui/toolbar";

const groupSchema = z.object({
  name: z.string().min(1, "Group name is required"),
  carrier: z.string().min(1, "Carrier is required"),
  policyNumber: z.string().optional(),
  memberCount: z.coerce.number().optional(),
  renewalDate: z.string().optional(),
});

export default function Groups() {
  usePageTitle("Employer Groups");
  const { data: groups, isLoading } = useListGroups();
  const createGroup = useCreateGroup();
  const queryClient = useQueryClient();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const form = useForm<z.infer<typeof groupSchema>>({
    resolver: zodResolver(groupSchema),
    defaultValues: { name: "", carrier: "", policyNumber: "", memberCount: undefined, renewalDate: "" },
  });

  const onSubmit = (data: z.infer<typeof groupSchema>) => {
    createGroup.mutate(
      {
        data: {
          ...data,
          renewalDate: data.renewalDate ? new Date(data.renewalDate).toISOString() : null,
          policyNumber: data.policyNumber || null,
          memberCount: data.memberCount || null,
        },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListGroupsQueryKey() });
          setIsCreateOpen(false);
          form.reset();
        },
      }
    );
  };

  const filtered = groups?.filter(
    (g) =>
      g.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      g.carrier.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Overview"
        title="Employer Groups"
        description="Manage your clients and their policies"
        action={
          <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Plus className="h-4 w-4" /> Add Group
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add Employer Group</DialogTitle>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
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
                            <Input type="number" placeholder="100" {...field} value={field.value || ""} />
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
                  <DialogFooter>
                    <Button type="submit" disabled={createGroup.isPending}>
                      {createGroup.isPending ? "Saving..." : "Save Group"}
                    </Button>
                  </DialogFooter>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        }
      />

      <Toolbar
        search={{ value: searchTerm, onChange: setSearchTerm, placeholder: "Search groups…" }}
      />

      {isLoading ? (
        <ListRowSkeleton count={5} />
      ) : !filtered?.length ? (
        <ListCard>
          <ListEmpty
            icon={Building}
            title={searchTerm ? "No groups match your search" : "No groups yet"}
            description={
              searchTerm
                ? "Try different search terms."
                : "Add your first employer group to get started."
            }
          />
        </ListCard>
      ) : (
        <ListCard>
          {filtered.map((group) => (
            <ListRow
              key={group.id}
              href={`/groups/${group.id}`}
              leading={<RowIcon icon={Building} />}
              title={group.name}
              subtitle={[group.carrier, group.policyNumber].filter(Boolean).join(" · ")}
              meta={
                group.memberCount || group.renewalDate ? (
                  <RowMeta
                    primary={group.memberCount ? `${group.memberCount} members` : ""}
                    secondary={
                      group.renewalDate
                        ? format(new Date(group.renewalDate), "MMM d, yyyy")
                        : undefined
                    }
                  />
                ) : undefined
              }
            />
          ))}
        </ListCard>
      )}
    </div>
  );
}
