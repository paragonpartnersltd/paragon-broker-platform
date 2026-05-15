import { useUser, useClerk } from "@clerk/react";
import { usePageTitle } from "@/hooks/usePageTitle";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useProfile } from "@/hooks/useProfile";
import { ShieldCheck, KeyRound, ChevronRight, UsersRound } from "lucide-react";

function SettingRow({
  icon: Icon,
  title,
  description,
  onClick,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={
        onClick
          ? "w-full flex items-center gap-4 px-6 py-5 hover:bg-slate-50/70 transition-colors text-left"
          : "w-full flex items-center gap-4 px-6 py-5 text-left opacity-60 cursor-default"
      }
    >
      <div className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center text-slate-500 flex-shrink-0">
        <Icon className="h-[18px] w-[18px]" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium text-slate-900 mb-0.5">{title}</div>
        <div className="text-sm text-slate-500">{description}</div>
      </div>
      <ChevronRight className="h-4 w-4 text-slate-300 flex-shrink-0" />
    </button>
  );
}

export default function Settings() {
  usePageTitle("Settings");
  const { user } = useUser();
  const { openUserProfile } = useClerk();
  const { data: profile } = useProfile();

  return (
    <div className="max-w-3xl mx-auto space-y-10">
      <header>
        <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-[0.1em] mb-1.5">Account</p>
        <h1 className="text-[26px] font-bold text-slate-900 tracking-tight leading-none">Settings</h1>
        <p className="text-sm text-slate-500 mt-2">Manage your account, agency, and preferences.</p>
      </header>

      {/* Account */}
      <section>
        <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3 px-1">Account</div>
        <Card className="border-slate-200/60 shadow-sm overflow-hidden">
          <CardContent className="p-6 flex items-center gap-4 border-b border-slate-100">
            <div className="w-14 h-14 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden text-slate-600 font-medium">
              {user?.imageUrl ? (
                <img src={user.imageUrl} alt={user?.fullName || "User"} className="h-full w-full object-cover" />
              ) : (
                <span>{(user?.firstName?.[0] ?? "") + (user?.lastName?.[0] ?? "")}</span>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-base font-medium text-slate-900 truncate">{user?.fullName || "—"}</div>
              <div className="text-sm text-slate-500 truncate">{user?.primaryEmailAddress?.emailAddress}</div>
            </div>
            <Button variant="outline" size="sm" onClick={() => openUserProfile()}>Edit profile</Button>
          </CardContent>
          <div className="divide-y divide-slate-100">
            <SettingRow
              icon={KeyRound}
              title="Password & sign-in"
              description="Update your password or set up two-factor authentication"
              onClick={() => openUserProfile()}
            />
            <SettingRow
              icon={ShieldCheck}
              title="Sessions & devices"
              description="See where you're signed in"
              onClick={() => openUserProfile()}
            />
          </div>
        </Card>
      </section>

      {/* Agency */}
      {(profile?.role === "broker" || profile?.role === "admin") && (
        <section>
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3 px-1">Agency</div>
          <Card className="border-slate-200/60 shadow-sm overflow-hidden">
            <div className="divide-y divide-slate-100">
              <a href="/team" className="w-full flex items-center gap-4 px-6 py-5 hover:bg-slate-50/70 transition-colors text-left">
                <div className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center text-slate-500 flex-shrink-0">
                  <UsersRound className="h-[18px] w-[18px]" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-slate-900 mb-0.5">Team &amp; Access</div>
                  <div className="text-sm text-slate-500">Invite members, assign roles, manage who can access your workspace</div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-300 flex-shrink-0" />
              </a>
            </div>
          </Card>
        </section>
      )}

      <div className="pt-4 text-center text-xs text-slate-400">
        Paragon · v1.0
      </div>
    </div>
  );
}
