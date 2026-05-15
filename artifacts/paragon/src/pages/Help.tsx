import { Card, CardContent } from "@/components/ui/card";
import { usePageTitle } from "@/hooks/usePageTitle";
import { BookOpen, GraduationCap, MessageCircle, Mail, Phone, ExternalLink, LifeBuoy, FileQuestion } from "lucide-react";

function ResourceRow({
  icon: Icon,
  title,
  description,
  cta,
  href,
  comingSoon,
}: {
  icon: typeof BookOpen;
  title: string;
  description: string;
  cta?: string;
  href?: string;
  comingSoon?: boolean;
}) {
  if (comingSoon) {
    return (
      <div className="flex items-start gap-4 px-6 py-5 opacity-60">
        <div className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center text-slate-500 flex-shrink-0">
          <Icon className="h-[18px] w-[18px]" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium text-slate-900 mb-0.5 flex items-center gap-2">
            {title}
            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wide bg-slate-100 px-1.5 py-0.5 rounded">Soon</span>
          </div>
          <div className="text-sm text-slate-500">{description}</div>
        </div>
      </div>
    );
  }

  return (
    <a
      href={href ?? "#"}
      className="flex items-start gap-4 px-6 py-5 hover:bg-slate-50/70 transition-colors group"
    >
      <div className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center text-slate-500 flex-shrink-0">
        <Icon className="h-[18px] w-[18px]" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium text-slate-900 mb-0.5 flex items-center gap-1.5">
          {title}
          <ExternalLink className="h-3 w-3 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity" />
        </div>
        <div className="text-sm text-slate-500">{description}</div>
      </div>
      {cta && (
        <span className="text-xs text-slate-400 group-hover:text-slate-600 transition-colors flex-shrink-0 self-center">{cta}</span>
      )}
    </a>
  );
}

export default function Help() {
  usePageTitle("Help & Resources");
  return (
    <div className="max-w-3xl mx-auto space-y-10">
      <header>
        <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-[0.1em] mb-1.5">Support</p>
        <h1 className="text-[26px] font-bold text-slate-900 tracking-tight leading-none">Help &amp; Resources</h1>
        <p className="text-sm text-slate-500 mt-2">Guides, training, and a real human when you need one.</p>
      </header>

      {/* Learn */}
      <section>
        <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3 px-1">Learn</div>
        <Card className="border-slate-200/60 shadow-sm overflow-hidden">
          <div className="divide-y divide-slate-100">
            <ResourceRow icon={BookOpen} title="Platform guide" description="How Paragon works, end-to-end — from RFP to renewal" comingSoon />
            <ResourceRow icon={GraduationCap} title="Training videos" description="Short walkthroughs of every workflow" comingSoon />
            <ResourceRow icon={FileQuestion} title="FAQ" description="Common questions, answered" comingSoon />
          </div>
        </Card>
      </section>

      {/* Contact */}
      <section>
        <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3 px-1">Contact</div>
        <Card className="border-slate-200/60 shadow-sm">
          <CardContent className="p-6 space-y-4">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600 flex-shrink-0">
                <LifeBuoy className="h-[18px] w-[18px]" />
              </div>
              <div className="flex-1">
                <div className="text-sm font-medium text-slate-900 mb-0.5">Live support</div>
                <div className="text-sm text-slate-500">Monday – Friday · 9:00 AM – 6:00 PM MST</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <a href="mailto:support@paragon.app" className="flex items-center gap-3 px-4 py-3 rounded-md border border-slate-200 hover:bg-slate-50/70 transition-colors">
                <Mail className="h-4 w-4 text-slate-400" />
                <div className="min-w-0">
                  <div className="text-xs text-slate-500">Email</div>
                  <div className="text-sm font-medium text-slate-900 truncate">support@paragon.app</div>
                </div>
              </a>
              <a href="tel:+18005550100" className="flex items-center gap-3 px-4 py-3 rounded-md border border-slate-200 hover:bg-slate-50/70 transition-colors">
                <Phone className="h-4 w-4 text-slate-400" />
                <div className="min-w-0">
                  <div className="text-xs text-slate-500">Phone</div>
                  <div className="text-sm font-medium text-slate-900">1-800-555-0100</div>
                </div>
              </a>
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
