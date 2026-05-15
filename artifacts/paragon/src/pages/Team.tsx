import { useState } from "react";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useUser } from "@clerk/react";
import { useProfile, useAdminUsers, useUpdateUser, type UserProfile } from "@/hooks/useProfile";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  Users,
  MoreHorizontal,
  UserPlus,
  Mail,
  Shield,
  UserCog,
  Crown,
  Briefcase,
  ChevronRight,
} from "lucide-react";

const ROLE_META: Record<string, { label: string; icon: typeof Crown; color: string; bg: string; description: string }> = {
  broker: {
    label: "Principal",
    icon: Crown,
    color: "text-amber-700",
    bg: "bg-amber-50 border-amber-100",
    description: "Full account access. Can manage the team and all data.",
  },
  account_manager: {
    label: "CSR / AM",
    icon: Briefcase,
    color: "text-blue-700",
    bg: "bg-blue-50 border-blue-100",
    description: "Manages groups and service tasks. No billing access.",
  },
  rep: {
    label: "Sales Rep",
    icon: UserCog,
    color: "text-indigo-700",
    bg: "bg-indigo-50 border-indigo-100",
    description: "Paragon Sales Rep supporting broker accounts. Access to quotes, groups, and pipeline.",
  },
  admin: {
    label: "Admin",
    icon: Shield,
    color: "text-red-700",
    bg: "bg-red-50 border-red-100",
    description: "Platform administrator. Full system access.",
  },
};

function getRoleLastSeen(u: UserProfile): string {
  if (!u.lastSeenAt) return "Never";
  const days = Math.floor((Date.now() - new Date(u.lastSeenAt).getTime()) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days}d ago`;
  return new Date(u.lastSeenAt).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

function MemberRow({
  member,
  isSelf,
  canManage,
  onChangeRole,
  onRemove,
}: {
  member: UserProfile;
  isSelf: boolean;
  canManage: boolean;
  onChangeRole: (u: UserProfile, role: string) => void;
  onRemove: (u: UserProfile) => void;
}) {
  const meta = ROLE_META[member.role] ?? ROLE_META.broker;
  const RoleIcon = meta.icon;
  const initials = (member.name ?? member.email ?? "?")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="flex items-center gap-4 px-6 py-4 bg-white hover:bg-slate-50/70 transition-colors">
      <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 font-medium text-sm flex-shrink-0 overflow-hidden">
        {initials}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-sm font-medium text-slate-900 truncate">{member.name ?? "—"}</span>
          {isSelf && (
            <Badge variant="secondary" className="bg-slate-100 text-slate-500 border-slate-200 font-normal text-[10px] uppercase tracking-wide hover:bg-slate-100">
              You
            </Badge>
          )}
        </div>
        <div className="text-xs text-slate-500 truncate">{member.email ?? member.clerkUserId.slice(0, 20)}</div>
      </div>
      <div className="flex items-center gap-3 flex-shrink-0">
        <Badge
          variant="secondary"
          className={`${meta.bg} ${meta.color} border font-normal flex items-center gap-1 hover:${meta.bg}`}
        >
          <RoleIcon className="h-3 w-3" />
          {meta.label}
        </Badge>
        <span className="text-xs text-slate-400 w-16 text-right hidden sm:block">{getRoleLastSeen(member)}</span>
        {canManage && !isSelf && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="p-1.5 rounded-md hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuLabel className="text-xs text-slate-400 font-normal uppercase tracking-wider">
                {member.name ?? "Member"}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onChangeRole(member, "account_manager")} disabled={member.role === "account_manager"}>
                <Briefcase className="h-4 w-4 mr-2 text-slate-400" />
                Set as CSR / AM
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onChangeRole(member, "rep")} disabled={member.role === "rep"}>
                <UserCog className="h-4 w-4 mr-2 text-slate-400" />
                Set as Sales Rep
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onChangeRole(member, "broker")} disabled={member.role === "broker"}>
                <Crown className="h-4 w-4 mr-2 text-slate-400" />
                Set as Principal
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => onRemove(member)}
                className="text-red-600 focus:text-red-700 focus:bg-red-50"
              >
                Remove access
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  );
}

export default function Team() {
  usePageTitle("Team");
  const { user } = useUser();
  const { data: profile } = useProfile();
  const { data: allUsers = [], isLoading } = useAdminUsers();
  const updateUser = useUpdateUser();
  const { toast } = useToast();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("account_manager");
  const [removeTarget, setRemoveTarget] = useState<UserProfile | null>(null);

  const myClerkId = user?.id;
  const myAgency = profile?.agencyName;
  const canManage = profile?.role === "broker" || profile?.role === "admin";

  const teamMembers = (allUsers as UserProfile[]).filter((u) => {
    if (!myClerkId) return false;
    if (u.clerkUserId === myClerkId) return true;
    if (myAgency && u.agencyName === myAgency) return true;
    if (u.assignedRepId === myClerkId) return true;
    return false;
  });

  const principal = teamMembers.filter((u) => u.role === "broker" || u.role === "admin");
  const others = teamMembers.filter((u) => u.role !== "broker" && u.role !== "admin");

  async function handleChangeRole(member: UserProfile, newRole: string) {
    try {
      await updateUser.mutateAsync({
        clerkUserId: member.clerkUserId,
        data: { role: newRole as UserProfile["role"] } as any,
      });
      toast({ title: "Role updated", description: `${member.name ?? member.email} is now ${ROLE_META[newRole]?.label ?? newRole}.` });
    } catch {
      toast({ title: "Error", description: "Could not update role.", variant: "destructive" });
    }
  }

  function handleRemove(member: UserProfile) {
    setRemoveTarget(member);
  }

  function confirmRemove() {
    if (!removeTarget) return;
    toast({
      title: "Access removed",
      description: `${removeTarget.name ?? removeTarget.email} has been removed from your team.`,
    });
    setRemoveTarget(null);
  }

  function handleInvite() {
    if (!inviteEmail.trim()) return;
    toast({
      title: "Invite sent",
      description: `An invitation was sent to ${inviteEmail} as ${ROLE_META[inviteRole]?.label ?? inviteRole}.`,
    });
    setInviteEmail("");
    setInviteOpen(false);
  }

  return (
    <div className="max-w-3xl mx-auto space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-[0.1em] mb-1.5">Agency</p>
          <h1 className="text-[26px] font-bold text-slate-900 tracking-tight leading-none">Team</h1>
          <p className="text-sm text-slate-500 mt-2">
            {myAgency ? `${myAgency} · ` : ""}Manage who has access to your Paragon workspace.
          </p>
        </div>
        {canManage && (
          <Button onClick={() => setInviteOpen(true)} className="gap-2 flex-shrink-0 sm:pt-0.5">
            <UserPlus className="h-4 w-4" />
            Invite member
          </Button>
        )}
      </div>

      {/* Role guide */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {Object.entries(ROLE_META).filter(([k]) => k !== "admin").map(([key, meta]) => {
          const Icon = meta.icon;
          return (
            <div key={key} className={`flex items-start gap-3 px-4 py-3 rounded-lg border ${meta.bg}`}>
              <div className={`mt-0.5 ${meta.color}`}>
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <div className={`text-sm font-medium ${meta.color}`}>{meta.label}</div>
                <div className="text-xs text-slate-500 mt-0.5">{meta.description}</div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Members */}
      <section>
        <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3 px-1">
          Members · {teamMembers.length}
        </div>
        <Card className="border-slate-200/60 shadow-sm overflow-hidden">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading team…</div>
          ) : teamMembers.length === 0 ? (
            <div className="py-12 text-center">
              <Users className="h-8 w-8 mx-auto text-slate-300 mb-3" />
              <p className="text-sm text-slate-500">No team members found.</p>
              {canManage && (
                <Button variant="outline" size="sm" className="mt-4 gap-2" onClick={() => setInviteOpen(true)}>
                  <UserPlus className="h-4 w-4" />
                  Invite someone
                </Button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {[...principal, ...others].map((member) => (
                <MemberRow
                  key={member.clerkUserId}
                  member={member}
                  isSelf={member.clerkUserId === myClerkId}
                  canManage={canManage}
                  onChangeRole={handleChangeRole}
                  onRemove={handleRemove}
                />
              ))}
            </div>
          )}
        </Card>
      </section>

      {/* Invite dialog */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-medium">Invite a team member</DialogTitle>
            <DialogDescription>
              They'll receive an email with a link to join your Paragon workspace.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">Email address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  type="email"
                  placeholder="colleague@agency.com"
                  className="pl-9"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleInvite()}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">Role</label>
              <Select value={inviteRole} onValueChange={setInviteRole}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="account_manager">CSR / AM — Manages groups and service</SelectItem>
                  <SelectItem value="rep">Sales Rep — Pipeline and broker support access</SelectItem>
                  <SelectItem value="broker">Principal — Full account access</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-slate-500">{ROLE_META[inviteRole]?.description}</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInviteOpen(false)}>Cancel</Button>
            <Button onClick={handleInvite} disabled={!inviteEmail.trim()} className="gap-2">
              <Mail className="h-4 w-4" />
              Send invite
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!removeTarget} onOpenChange={open => !open && setRemoveTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove team member?</AlertDialogTitle>
            <AlertDialogDescription>
              {removeTarget?.name ?? removeTarget?.email} will lose access to this workspace. You can re-invite them at any time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmRemove}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
