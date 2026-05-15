import { Building2 } from "lucide-react";
import type { UserRole, UserProfile, AgencyBrand } from "@/hooks/useProfile";
import paragonOsLogo from "@assets/OS_1777659055543.png";

interface DashboardHeaderProps {
  role: UserRole;
  firstName?: string | null;
  profile?: UserProfile | null;
}

function getMstHour(): number {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const mstMs = utcMs - 7 * 3_600_000;
  return new Date(mstMs).getHours();
}

function getGreetingPrefix(): string {
  const hour = getMstHour();
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  if (hour >= 17 && hour < 22) return "Good evening";
  return "";
}

function getRoleSubtitle(role: UserRole): string {
  switch (role) {
    case "broker":
      return "Your Book";
    case "rep":
      return "Your Book";
    case "account_manager":
      return "Your Groups";
    case "admin":
      return "Paragon OS";
  }
}

function buildHeadingParts(
  role: UserRole,
  firstName?: string | null,
): { greeting: string; subtitle: string } {
  const name = firstName ?? "";
  const prefix = getGreetingPrefix();
  const subtitle = getRoleSubtitle(role);

  if (!name) {
    return { greeting: prefix || subtitle, subtitle: prefix ? subtitle : "" };
  }

  const greeting = prefix ? `${prefix}, ${name}` : name;
  return { greeting, subtitle };
}

export default function DashboardHeader({ role, firstName, profile }: DashboardHeaderProps) {
  const { greeting, subtitle } = buildHeadingParts(role, firstName);

  // Prefer linked agency record, fall back to denormalized fields
  const logoUrl = profile?.agency?.logoDataUrl ?? profile?.agencyLogoUrl ?? null;
  const agencyName = profile?.agency?.name ?? profile?.agencyName ?? null;
  const brandPrimary = profile?.agency?.brandPrimary ?? null;

  return (
    <div className="flex items-end justify-between">
      <div>
        <h1 className="text-[32px] md:text-[38px] font-medium text-slate-900 tracking-tight leading-none">
          {greeting}
        </h1>
        {subtitle && (
          <p className="text-[15px] text-slate-400 mt-2 font-normal">{subtitle}</p>
        )}
      </div>
      {(logoUrl || paragonOsLogo) && (
        <div className="flex items-center gap-3">
          {agencyName && (
            <span className="text-sm font-medium text-muted-foreground hidden md:block">
              {agencyName}
            </span>
          )}
          <img
            src={paragonOsLogo || logoUrl || undefined}
            alt={agencyName || "Agency"}
            className="h-10 max-w-[180px] object-contain"
          />
        </div>
      )}
      {!logoUrl && agencyName && (
        <div
          className="flex items-center gap-2 px-4 py-2 rounded-lg border"
          style={brandPrimary ? { borderColor: brandPrimary + "40", backgroundColor: brandPrimary + "10" } : undefined}
        >
          <Building2
            className="h-5 w-5"
            style={brandPrimary ? { color: brandPrimary } : { color: "var(--muted-foreground)" }}
          />
          <span
            className="text-sm font-semibold"
            style={brandPrimary ? { color: brandPrimary } : { color: "var(--foreground)" }}
          >
            {agencyName}
          </span>
        </div>
      )}
    </div>
  );
}
