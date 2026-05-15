import { useState } from "react";
import { useSessionTracker } from "@/hooks/useSessionTracker";
import { Link, useLocation } from "wouter";
import { useClerk, useUser } from "@clerk/react";
import {
  LayoutDashboard,
  Users,
  DollarSign,
  Building2,
  BookOpen,
  Send,
  LogOut,
  Menu,
  X,
  CalendarDays,
  UserCog,
  FileSearch,
  UsersRound,
  Presentation,
  Landmark,
  Settings as SettingsIcon,
  HelpCircle,
  ChevronDown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useProfile } from "@/hooks/useProfile";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface AppLayoutProps {
  children: React.ReactNode;
}

type NavItemDef = {
  name: string;
  href: string;
  icon: typeof LayoutDashboard;
  roles: string[];
};

const OVERVIEW_NAV: NavItemDef[] = [
  { name: "Dashboard",      href: "/dashboard",      icon: LayoutDashboard, roles: ["broker", "account_manager", "rep", "admin"] },
  { name: "Groups",         href: "/groups",         icon: Users,           roles: ["broker", "account_manager", "rep", "admin"] },
  { name: "Renewals",       href: "/renewals",       icon: CalendarDays,    roles: ["broker", "account_manager", "rep", "admin"] },
  { name: "RFP Management", href: "/rfp",            icon: Send,            roles: ["broker", "rep", "admin"] },
  { name: "Plan Analysis",  href: "/quotes",         icon: FileSearch,      roles: ["broker", "rep", "admin"] },
  { name: "Benefit Guides", href: "/benefit-guides", icon: BookOpen,        roles: ["broker", "account_manager", "rep", "admin"] },
  { name: "AI Assistant",   href: "/ai",             icon: Presentation,    roles: ["broker", "account_manager", "rep", "admin"] },
];

const OPERATIONS_NAV: NavItemDef[] = [
  { name: "Commissions",  href: "/commissions", icon: DollarSign, roles: ["broker", "rep", "admin"] },
  { name: "Carrier Info", href: "/carriers",    icon: Building2,  roles: ["broker", "rep", "admin"] },
];

const AGENCY_NAV: NavItemDef[] = [
  { name: "Team", href: "/team", icon: UsersRound, roles: ["broker", "admin"] },
];

function NavItem({
  item,
  isActive,
  onClick,
}: {
  item: NavItemDef;
  isActive: boolean;
  onClick?: () => void;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onClick}
      className={cn(
        "relative flex items-center gap-2 px-2.5 py-[7px] rounded-md text-[13px] font-medium transition-all duration-100",
        isActive
          ? "bg-slate-800 text-white"
          : "text-slate-300 hover:text-slate-100 hover:bg-slate-800/60"
      )}
    >
      {isActive && (
        <span className="absolute left-0 top-2 bottom-2 w-[2px] rounded-full bg-[#7B61FF]" />
      )}
      <Icon
        className={cn(
          "h-[15px] w-[15px] flex-shrink-0 transition-colors",
          isActive ? "text-[#7B61FF]" : "text-slate-400"
        )}
      />
      {item.name}
    </Link>
  );
}

function NavSection({
  label,
  items,
  location,
  onClick,
}: {
  label: string;
  items: NavItemDef[];
  location: string;
  onClick?: () => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="space-y-px">
      <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-[0.1em] mb-1.5 px-2.5">
        {label}
      </div>
      {items.map((item) => {
        const isActive =
          location === item.href || location.startsWith(`${item.href}/`);
        return (
          <NavItem key={item.href} item={item} isActive={isActive} onClick={onClick} />
        );
      })}
    </div>
  );
}

export default function AppLayout({ children }: AppLayoutProps) {
  useSessionTracker();
  const [location] = useLocation();
  const { signOut } = useClerk();
  const { user } = useUser();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { data: profile } = useProfile();

  const role = profile?.role;
  const isAdmin = role === "admin";
  const closeMobile = () => setMobileMenuOpen(false);

  const overview   = OVERVIEW_NAV.filter((i) => !role || i.roles.includes(role));
  const operations = OPERATIONS_NAV.filter((i) => !role || i.roles.includes(role));
  const agencyNav  = AGENCY_NAV.filter((i) => !role || i.roles.includes(role));
  const adminNav: NavItemDef[] = isAdmin
    ? [
        { name: "Agencies",        href: "/agencies",    icon: Landmark, roles: [] },
        { name: "User Management", href: "/admin/users", icon: UserCog,  roles: [] },
      ]
    : [];

  const initials = (user?.firstName?.[0] ?? "") + (user?.lastName?.[0] ?? "");
  const roleLabel =
    role === "account_manager" ? "Account Manager" :
    role === "admin"           ? "Admin" :
    role === "rep"             ? "Sales Rep" :
    role === "broker"          ? "Broker" : "";

  const Sidebar = (
    <aside className="w-full md:w-[248px] flex flex-col flex-shrink-0 border-r border-slate-900 bg-slate-900 md:h-screen md:sticky md:top-0">
      {/* Brand */}
      <div className="h-12 flex items-center px-4 flex-shrink-0">
        <img src="/paragon-logo.svg" alt="Paragon" className="h-[18px] w-auto brightness-0 invert opacity-90" />
      </div>

      {/* Nav */}
      <nav className="flex-1 pt-1 pb-3 px-2 space-y-4 overflow-y-auto">
        <NavSection label="Overview"   items={overview}   location={location} onClick={closeMobile} />
        <NavSection label="Operations" items={operations} location={location} onClick={closeMobile} />
        <NavSection label="Agency"     items={agencyNav}  location={location} onClick={closeMobile} />
        {adminNav.length > 0 && (
          <NavSection label="Admin" items={adminNav} location={location} onClick={closeMobile} />
        )}
      </nav>

      {/* Footer links */}
      <div className="px-2 py-2 border-t border-slate-800 space-y-0.5">
        {[
          { href: "/settings", icon: SettingsIcon, label: "Settings" },
          { href: "/help",     icon: HelpCircle,   label: "Help" },
        ].map(({ href, icon: Icon, label }) => (
          <Link
            key={href}
            href={href}
            onClick={closeMobile}
            className={cn(
              "flex items-center gap-2 px-2.5 py-[7px] rounded-md text-[13px] font-medium transition-all",
              location === href
                ? "bg-slate-800 text-white"
                : "text-slate-300 hover:text-slate-100 hover:bg-slate-800/60"
            )}
          >
            <Icon
              className={cn(
                "h-[15px] w-[15px]",
                location === href ? "text-[#7B61FF]" : "text-slate-400"
              )}
            />
            {label}
          </Link>
        ))}
      </div>

      {/* Profile */}
      <div className="p-2 border-t border-slate-800">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-800 transition-colors text-left focus:outline-none focus:ring-2 focus:ring-slate-700"
            >
              <div className="w-6 h-6 rounded-full bg-slate-700 border border-slate-600 flex items-center justify-center text-slate-300 overflow-hidden flex-shrink-0">
                {user?.imageUrl ? (
                  <img src={user.imageUrl} alt={user?.fullName || "User"} className="h-full w-full object-cover" />
                ) : (
                  <span className="text-[10px] font-medium">{initials}</span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[12px] font-medium text-slate-200 truncate leading-tight">
                  {user?.fullName || "—"}
                </div>
                <div className="text-[10.5px] text-slate-500 truncate leading-tight">{roleLabel}</div>
              </div>
              <ChevronDown className="h-3 w-3 text-slate-600 flex-shrink-0" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-52">
            <div className="px-2 py-1.5 text-xs text-slate-400 truncate">
              {user?.primaryEmailAddress?.emailAddress}
            </div>
            <DropdownMenuSeparator />
            <Link href="/settings">
              <DropdownMenuItem onClick={closeMobile} className="cursor-pointer">
                <SettingsIcon className="h-4 w-4 mr-2 text-slate-400" />
                Settings
              </DropdownMenuItem>
            </Link>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => signOut()} className="cursor-pointer text-slate-700">
              <LogOut className="h-4 w-4 mr-2 text-slate-400" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </aside>
  );

  return (
    <div className="min-h-[100dvh] flex flex-col md:flex-row bg-slate-50 font-sans text-slate-900">
      {/* Mobile header */}
      <div className="md:hidden flex items-center justify-between px-4 py-3 bg-white border-b border-slate-200">
        <img src="/paragon-logo.svg" alt="Paragon" className="h-[18px] w-auto" />
        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition-colors"
          aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Sidebar */}
      <div className={cn("md:flex", mobileMenuOpen ? "flex" : "hidden")}>
        {Sidebar}
      </div>

      {/* Main content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <div className="flex-1 overflow-auto px-5 py-5 md:px-8 md:py-6">
          {children}
        </div>
      </main>
    </div>
  );
}
