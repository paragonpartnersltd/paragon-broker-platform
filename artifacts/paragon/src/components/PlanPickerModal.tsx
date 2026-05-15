import { useState, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Search, CheckCircle2, X } from "lucide-react";
import { ImportedCarrier, ImportedPlan } from "@/lib/excelImport";
import { formatCurrency } from "@/lib/quotesApi";
import { cn } from "@/lib/utils";

type Role = "current" | "alternative1" | "alternative2" | "alternative3" | "alternative4" | "alternative5";

const ALL_PICKER_ROLES: { value: Role; label: string; short: string; color: string }[] = [
  { value: "current",      label: "Current / Renewal", short: "Current", color: "bg-blue-100 text-blue-700 border-blue-200"     },
  { value: "alternative1", label: "Alternative 1",      short: "Alt 1",   color: "bg-emerald-100 text-emerald-700 border-emerald-200" },
  { value: "alternative2", label: "Alternative 2",      short: "Alt 2",   color: "bg-violet-100 text-violet-700 border-violet-200"  },
  { value: "alternative3", label: "Alternative 3",      short: "Alt 3",   color: "bg-amber-100 text-amber-700 border-amber-200"    },
  { value: "alternative4", label: "Alternative 4",      short: "Alt 4",   color: "bg-rose-100 text-rose-700 border-rose-200"      },
  { value: "alternative5", label: "Alternative 5",      short: "Alt 5",   color: "bg-sky-100 text-sky-700 border-sky-200"         },
];

interface Props {
  open: boolean;
  onClose: () => void;
  carriers: ImportedCarrier[];
  availableRoles?: Role[];
  onApply: (selections: Partial<Record<Role, { plan: ImportedPlan; enrollment: ImportedCarrier["enrollment"] }>>) => void;
}

export default function PlanPickerModal({ open, onClose, carriers, availableRoles, onApply }: Props) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [selections, setSelections] = useState<Partial<Record<Role, { plan: ImportedPlan; enrollment: ImportedCarrier["enrollment"] }>>>({});
  const ROLES = availableRoles
    ? ALL_PICKER_ROLES.filter(r => availableRoles.includes(r.value))
    : ALL_PICKER_ROLES;
  const [activeCarrier, setActiveCarrier] = useState(carriers[0]?.name ?? "");

  const currentCarrier = carriers.find(c => c.name === activeCarrier);

  // Get all unique plan types across current carrier
  const planTypes = useMemo(() => {
    if (!currentCarrier) return [];
    const types = [...new Set(currentCarrier.plans.map(p => p.planType))].filter(Boolean).sort();
    return types;
  }, [currentCarrier]);

  const filteredPlans = useMemo(() => {
    if (!currentCarrier) return [];
    return currentCarrier.plans.filter(p => {
      const q = search.toLowerCase();
      const matchSearch = !q || p.planName.toLowerCase().includes(q) || p.deductibleRaw.includes(q) || p.planType.toLowerCase().includes(q);
      const matchType = typeFilter === "all" || p.planType === typeFilter;
      return matchSearch && matchType;
    });
  }, [currentCarrier, search, typeFilter]);

  const selectPlan = (role: Role, plan: ImportedPlan) => {
    const carrier = carriers.find(c => c.plans.includes(plan));
    setSelections(prev => ({ ...prev, [role]: { plan, enrollment: carrier?.enrollment ?? { eo: 0, es: 0, ec: 0, ef: 0 } } }));
  };

  const clearRole = (role: Role) => {
    setSelections(prev => { const n = { ...prev }; delete n[role]; return n; });
  };

  const getRoleForPlan = (plan: ImportedPlan): Role | null => {
    for (const [role, sel] of Object.entries(selections)) {
      if (sel?.plan.planName === plan.planName && sel?.plan.carrier === plan.carrier) return role as Role;
    }
    return null;
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-6xl max-h-[92vh] flex flex-col p-0 gap-0">
        <DialogHeader className="px-5 pt-4 pb-3 border-b">
          <DialogTitle className="text-base font-semibold">Choose Plans from Quote Sheet</DialogTitle>
        </DialogHeader>

        {/* Selection summary strip */}
        <div className="flex gap-3 px-5 py-2.5 bg-slate-50 border-b flex-wrap">
          {ROLES.map(r => {
            const sel = selections[r.value];
            return (
              <div key={r.value} className={cn("flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs min-w-[180px]", r.color)}>
                <span className="font-semibold shrink-0">{r.short}:</span>
                {sel ? (
                  <>
                    <span className="truncate flex-1 max-w-[200px]" title={sel.plan.planName}>{sel.plan.planName}</span>
                    <button onClick={() => clearRole(r.value)} className="shrink-0 hover:opacity-70"><X className="h-3 w-3" /></button>
                  </>
                ) : (
                  <span className="opacity-60 italic">Not selected</span>
                )}
              </div>
            );
          })}
          <div className="ml-auto flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={onClose} className="h-7 text-xs">Cancel</Button>
            <Button size="sm" onClick={() => { onApply(selections); onClose(); }}
              className="h-7 text-xs bg-teal-700 hover:bg-teal-800 text-white"
              disabled={Object.keys(selections).length === 0}>
              <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
              Apply {Object.keys(selections).length > 0 ? `(${Object.keys(selections).length} plan${Object.keys(selections).length > 1 ? "s" : ""})` : ""}
            </Button>
          </div>
        </div>

        {/* Carrier tabs + plans */}
        <div className="flex-1 overflow-hidden flex flex-col">
          <Tabs value={activeCarrier} onValueChange={v => { setActiveCarrier(v); setSearch(""); setTypeFilter("all"); }}
            className="flex-1 flex flex-col overflow-hidden">
            <div className="px-5 pt-2 border-b">
              <TabsList className="h-8">
                {carriers.map(c => (
                  <TabsTrigger key={c.name} value={c.name} className="text-xs px-3">
                    {c.name} <span className="ml-1 text-[10px] text-muted-foreground">({c.plans.length})</span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>

            {carriers.map(carrier => (
              <TabsContent key={carrier.name} value={carrier.name} className="flex-1 overflow-hidden flex flex-col mt-0">
                {/* Enrollment info + filters */}
                <div className="flex items-center gap-3 px-5 py-2 border-b bg-slate-50/60 flex-wrap">
                  <div className="flex gap-2 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">Enrollment:</span>
                    <span>EE Only: <strong>{carrier.enrollment.eo}</strong></span>
                    <span>EE+Sp: <strong>{carrier.enrollment.es}</strong></span>
                    <span>EE+Ch: <strong>{carrier.enrollment.ec}</strong></span>
                    <span>Family: <strong>{carrier.enrollment.ef}</strong></span>
                  </div>
                  <div className="flex gap-2 ml-auto items-center">
                    <div className="flex gap-1 flex-wrap">
                      {["all", ...planTypes].map(t => (
                        <button key={t} onClick={() => setTypeFilter(t)}
                          className={cn("px-2 py-0.5 rounded text-[11px] border font-medium transition-colors",
                            typeFilter === t ? "bg-slate-800 text-white border-slate-800" : "bg-white text-slate-600 border-slate-200 hover:border-slate-400")}>
                          {t === "all" ? "All Types" : t}
                        </button>
                      ))}
                    </div>
                    <div className="relative">
                      <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                      <Input value={search} onChange={e => setSearch(e.target.value)}
                        placeholder="Search plans…" className="h-7 text-xs pl-7 w-52" />
                    </div>
                  </div>
                </div>

                {/* Plan table */}
                <div className="flex-1 overflow-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead className="sticky top-0 bg-slate-100 z-10">
                      <tr>
                        <th className="text-left px-3 py-2 font-semibold text-[11px] text-muted-foreground uppercase tracking-wide min-w-[220px]">Plan Name</th>
                        <th className="text-center px-2 py-2 font-semibold text-[11px] text-muted-foreground uppercase tracking-wide w-14">Type</th>
                        <th className="text-left px-2 py-2 font-semibold text-[11px] text-muted-foreground uppercase tracking-wide w-32">Deductible (S/F)</th>
                        <th className="text-left px-2 py-2 font-semibold text-[11px] text-muted-foreground uppercase tracking-wide w-28">OOP Max (S/F)</th>
                        <th className="text-center px-2 py-2 font-semibold text-[11px] text-muted-foreground uppercase tracking-wide w-16">Coin</th>
                        <th className="text-center px-2 py-2 font-semibold text-[11px] text-muted-foreground uppercase tracking-wide w-14">PCP</th>
                        <th className="text-left px-2 py-2 font-semibold text-[11px] text-muted-foreground uppercase tracking-wide w-36">Rx (T1/T2/T3/T4)</th>
                        <th className="text-right px-2 py-2 font-semibold text-[11px] text-muted-foreground uppercase tracking-wide w-24">EE-Only / mo</th>
                        <th className="text-right px-2 py-2 font-semibold text-[11px] text-muted-foreground uppercase tracking-wide w-24">Total / mo</th>
                        <th className="text-center px-3 py-2 font-semibold text-[11px] text-muted-foreground uppercase tracking-wide w-40">Assign</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPlans.map((plan, i) => {
                        const assignedRole = getRoleForPlan(plan);
                        const roleInfo = assignedRole ? ROLES.find(r => r.value === assignedRole) : null;
                        return (
                          <tr key={i} className={cn("border-b border-slate-100 transition-colors",
                            assignedRole ? "bg-teal-50/60" : i % 2 === 0 ? "bg-white" : "bg-slate-50/40",
                            "hover:bg-blue-50/40")}>
                            <td className="px-3 py-1.5">
                              <div className="flex items-center gap-1.5">
                                {roleInfo && (
                                  <Badge className={cn("text-[9px] px-1 py-0 h-4 shrink-0", roleInfo.color)}>{roleInfo.short}</Badge>
                                )}
                                <span className="font-medium leading-tight">{plan.planName}</span>
                              </div>
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              <span className="bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded text-[10px] font-medium">{plan.planType}</span>
                            </td>
                            <td className="px-2 py-1.5 text-slate-700">{plan.deductibleRaw}</td>
                            <td className="px-2 py-1.5 text-slate-700">{plan.oopMaxRaw}</td>
                            <td className="px-2 py-1.5 text-center text-slate-700">{plan.coinsuranceRaw}</td>
                            <td className="px-2 py-1.5 text-center text-slate-700">{plan.pcp}</td>
                            <td className="px-2 py-1.5 text-slate-700 text-[10px]">{plan.rxRaw}</td>
                            <td className="px-2 py-1.5 text-right font-medium tabular-nums">
                              {plan.eoRate != null ? formatCurrency(plan.eoRate) : "—"}
                            </td>
                            <td className="px-2 py-1.5 text-right font-medium tabular-nums">
                              {plan.totalPremium != null ? formatCurrency(plan.totalPremium) : "—"}
                            </td>
                            <td className="px-3 py-1.5">
                              <div className="flex gap-1 justify-center">
                                {ROLES.map(r => (
                                  <button key={r.value}
                                    onClick={() => assignedRole === r.value ? clearRole(r.value) : selectPlan(r.value, plan)}
                                    className={cn("px-1.5 py-0.5 rounded border text-[10px] font-medium transition-colors whitespace-nowrap",
                                      assignedRole === r.value
                                        ? cn(r.color, "border-current")
                                        : "bg-white text-slate-500 border-slate-200 hover:border-slate-400 hover:text-slate-700")}>
                                    {r.short}
                                  </button>
                                ))}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredPlans.length === 0 && (
                        <tr><td colSpan={10} className="text-center py-10 text-muted-foreground">No plans match your search.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </TabsContent>
            ))}
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
}
