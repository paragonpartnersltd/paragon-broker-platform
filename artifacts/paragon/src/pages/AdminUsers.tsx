import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useAdminUsers, useUpdateUser, type UserProfile } from "@/hooks/useProfile";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Shield, Search } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const API = `${import.meta.env.BASE_URL?.replace(/\/$/, "")}/api`;

interface Agency { id: number; name: string; logoDataUrl: string | null; brandPrimary: string | null; }

const ROLE_LABELS: Record<string, string> = {
  broker: "Broker",
  account_manager: "CSR / AM",
  rep: "Sales Rep",
  admin: "Admin",
};

export default function AdminUsers() {
  usePageTitle("User Management");
  const { data: users = [], isLoading } = useAdminUsers();
  const updateUser = useUpdateUser();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Record<string, { role: string; territory: string; assignedRepId: string; agencyId: string }>>({});

  const { data: agencies = [] } = useQuery<Agency[]>({
    queryKey: ["agencies"],
    queryFn: async () => {
      const res = await fetch(`${API}/agencies`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch agencies");
      return res.json();
    },
  });

  const reps = (users as UserProfile[]).filter((u) => u.role === "rep" || u.role === "admin");

  const filtered = (users as UserProfile[]).filter((u) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (u.name ?? "").toLowerCase().includes(q) || (u.email ?? "").toLowerCase().includes(q) || u.role.includes(q);
  });

  function getEdits(u: UserProfile) {
    return editing[u.clerkUserId] ?? {
      role: u.role,
      territory: u.territory ?? "",
      assignedRepId: u.assignedRepId ?? "",
      agencyId: u.agencyId != null ? String(u.agencyId) : "",
    };
  }

  function setEdit(clerkUserId: string, key: string, value: string) {
    setEditing((prev) => ({ ...prev, [clerkUserId]: { ...getEdits({ clerkUserId } as UserProfile), [key]: value } }));
  }

  async function save(u: UserProfile) {
    const edits = getEdits(u);
    try {
      const agencyId = edits.agencyId ? parseInt(edits.agencyId) : null;
      await updateUser.mutateAsync({
        clerkUserId: u.clerkUserId,
        data: {
          role: edits.role as UserProfile["role"],
          territory: edits.territory || undefined,
          assignedRepId: edits.assignedRepId || null,
          agencyId,
        } as any,
      });
      setEditing((prev) => { const next = { ...prev }; delete next[u.clerkUserId]; return next; });
      toast({ title: "User updated", description: `${u.name ?? u.email} saved.` });
    } catch {
      toast({ title: "Error", description: "Failed to save changes.", variant: "destructive" });
    }
  }

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 flex items-center gap-2">
            <Shield className="h-6 w-6 text-violet-600" />
            User Management
          </h1>
          <p className="text-sm text-slate-500 mt-1">Assign roles, reps, and territories to all Paragon users.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <Card className="border-slate-200/60 shadow-sm">
          <CardContent className="p-6">
            <div className="w-10 h-10 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
              <Shield className="h-5 w-5" />
            </div>
            <div className="text-slate-500 text-sm font-medium mb-1">Total Users</div>
            <div className="text-3xl font-semibold tracking-tight">{users.length}</div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-slate-200/60 shadow-sm">
        <CardHeader className="bg-white pb-4 border-b border-slate-100">
          <div className="flex items-center justify-between gap-4">
            <div>
              <CardTitle className="text-lg font-semibold text-slate-800">All Users</CardTitle>
              <CardDescription>{filtered.length} {filtered.length === 1 ? "user" : "users"}</CardDescription>
            </div>
            <div className="relative w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input placeholder="Search name, email, role…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading users…</div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">No users found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-slate-500 uppercase bg-slate-50/50 border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-4 font-medium">User</th>
                    <th className="px-6 py-4 font-medium">Role</th>
                    <th className="px-6 py-4 font-medium">Agency</th>
                    <th className="px-6 py-4 font-medium">Territory / Info</th>
                    <th className="px-6 py-4 font-medium">Assigned Rep</th>
                    <th className="px-6 py-4 font-medium">Last Seen</th>
                    <th className="px-6 py-4 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((u) => {
                    const edits = getEdits(u);
                    const currentAgencyId = u.agencyId != null ? String(u.agencyId) : "";
                    const dirty = edits.role !== u.role || edits.territory !== (u.territory ?? "") || edits.assignedRepId !== (u.assignedRepId ?? "") || edits.agencyId !== currentAgencyId;

                    const lastSeen = u.lastSeenAt
                      ? (() => {
                          const days = Math.floor((Date.now() - new Date(u.lastSeenAt).getTime()) / 86_400_000);
                          if (days === 0) return "Today";
                          if (days === 1) return "Yesterday";
                          return `${days}d ago`;
                        })()
                      : "Never";

                    return (
                      <tr key={u.clerkUserId} className="bg-white hover:bg-slate-50/70 transition-colors">
                        <td className="px-6 py-4">
                          <p className="font-medium text-slate-900">{u.name ?? "—"}</p>
                          <p className="text-xs text-slate-500">{u.email ?? u.clerkUserId.slice(0, 20)}</p>
                        </td>
                        <td className="px-6 py-4">
                          <Select value={edits.role} onValueChange={(v) => setEdit(u.clerkUserId, "role", v)}>
                            <SelectTrigger className="h-8 w-28 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="broker">Broker</SelectItem>
                              <SelectItem value="account_manager">CSR / AM</SelectItem>
                              <SelectItem value="rep">Sales Rep</SelectItem>
                              <SelectItem value="admin">Admin</SelectItem>
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="px-6 py-4">
                          <Select
                            value={edits.agencyId || "__none__"}
                            onValueChange={(v) => setEdit(u.clerkUserId, "agencyId", v === "__none__" ? "" : v)}
                          >
                            <SelectTrigger className="h-8 w-44 text-xs">
                              <SelectValue placeholder="No agency" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__none__">No agency</SelectItem>
                              {(agencies as Agency[]).map((a) => (
                                <SelectItem key={a.id} value={String(a.id)}>
                                  {a.brandPrimary && (
                                    <span
                                      className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle"
                                      style={{ backgroundColor: a.brandPrimary }}
                                    />
                                  )}
                                  {a.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="px-6 py-4">
                          <Input
                            value={edits.territory}
                            onChange={(e) => setEdit(u.clerkUserId, "territory", e.target.value)}
                            placeholder={edits.role === "rep" ? "e.g. AZ" : "—"}
                            className="h-8 w-32 text-xs"
                          />
                        </td>
                        <td className="px-6 py-4">
                          {(edits.role === "broker" || edits.role === "account_manager") ? (
                            <Select
                              value={edits.assignedRepId || "__none__"}
                              onValueChange={(v) => setEdit(u.clerkUserId, "assignedRepId", v === "__none__" ? "" : v)}
                            >
                              <SelectTrigger className="h-8 w-40 text-xs">
                                <SelectValue placeholder="Unassigned" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__none__">Unassigned</SelectItem>
                                {reps.map((r) => (
                                  <SelectItem key={r.clerkUserId} value={r.clerkUserId}>
                                    {r.name ?? r.email ?? r.clerkUserId.slice(0, 12)}
                                    {r.territory ? ` (${r.territory})` : ""}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <span className="text-slate-400 text-xs">N/A</span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-xs text-slate-500">{lastSeen}</td>
                        <td className="px-6 py-4 text-right">
                          {dirty && (
                            <Button size="sm" className="h-8 text-xs" onClick={() => save(u)} disabled={updateUser.isPending}>
                              Save
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
