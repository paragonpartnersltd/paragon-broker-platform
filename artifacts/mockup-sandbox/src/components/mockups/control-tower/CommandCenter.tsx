import React from "react";
import { 
  BarChart3, 
  Briefcase, 
  CheckCircle2, 
  ChevronRight, 
  AlertTriangle, 
  Clock, 
  Activity, 
  Users, 
  FileText, 
  ShieldCheck, 
  PieChart, 
  TrendingUp, 
  LayoutDashboard, 
  DollarSign
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";

const SIDEBAR_ITEMS = [
  { name: "Dashboard", icon: LayoutDashboard, active: true },
  { name: "Groups", icon: Users, active: false },
  { name: "RFP Management", icon: FileText, active: false },
  { name: "Plan Analysis", icon: PieChart, active: false },
  { name: "Benefit Guides", icon: ShieldCheck, active: false },
  { name: "Membership Audit", icon: CheckCircle2, active: false },
  { name: "Commissions", icon: DollarSign, active: false },
  { name: "Carrier Info", icon: Briefcase, active: false },
];

const KPIS = [
  { label: "Total Book Premium", value: "$47.2M", trend: "+4.2%" },
  { label: "Active Groups", value: "142", trend: "+2" },
  { label: "Pipeline Value", value: "$8.3M", trend: "+1.1M" },
  { label: "Commission YTD", value: "$1.82M", trend: "+8.4%" },
  { label: "Open Exceptions", value: "7", trend: "-2" },
  { label: "Avg Response Time", value: "3.2 days", trend: "-0.4d" },
];

const PIPELINE_STAGES = [
  { stage: "RFP Sent", count: 24, value: "$12.4M", percent: 100 },
  { stage: "Quoting", count: 18, value: "$8.3M", percent: 75 },
  { stage: "Proposal", count: 8, value: "$4.1M", percent: 45 },
  { stage: "Sold", count: 12, value: "$6.8M", percent: 60 },
  { stage: "In-Force", count: 142, value: "$47.2M", percent: 100 },
];

const CARRIER_LEADERBOARD = [
  { name: "BlueCross", won: 38, premium: "$14.2M", premiumNum: 14.2, hitRatio: "72%", response: "2.1d" },
  { name: "Aetna", won: 29, premium: "$11.8M", premiumNum: 11.8, hitRatio: "65%", response: "3.4d" },
  { name: "Cigna", won: 22, premium: "$8.4M", premiumNum: 8.4, hitRatio: "58%", response: "4.1d" },
  { name: "UHC", won: 18, premium: "$6.2M", premiumNum: 6.2, hitRatio: "52%", response: "5.2d" },
  { name: "Guardian", won: 15, premium: "$4.1M", premiumNum: 4.1, hitRatio: "48%", response: "3.8d" },
];

const EXCEPTIONS = [
  { message: "Missing Q4 commission — Aetna / Acme Corp", severity: "critical" },
  { message: "Premium mismatch $420/mo — BlueCross / TechStart", severity: "warning" },
  { message: "Stale feed: Carrier Connect AI (3 days)", severity: "warning" },
  { message: "Enrollment gap: 2 members — Cigna / DataFlow", severity: "info" },
  { message: "Unmatched policy — Guardian / RetailMax", severity: "critical" },
];

const RENEWALS = [
  { group: "TechStart", date: "Oct 1", premium: "$1.2M", carrier: "BlueCross", status: "Quoting" },
  { group: "Acme Corp", date: "Oct 15", premium: "$2.4M", carrier: "Aetna", status: "Proposal" },
  { group: "DataFlow", date: "Nov 1", premium: "$850K", carrier: "Cigna", status: "Gathering" },
  { group: "RetailMax", date: "Nov 1", premium: "$3.1M", carrier: "UHC", status: "Review" },
];

export function CommandCenter() {
  return (
    <div className="flex h-screen w-full bg-slate-50 text-slate-700 overflow-hidden font-sans">
      {/* Sidebar */}
      <div className="w-64 bg-slate-100 border-r border-slate-200 flex flex-col flex-shrink-0">
        <div className="h-14 flex items-center px-6 border-b border-slate-200">
          <span className="text-xl font-bold tracking-widest text-slate-900">PARAGON</span>
        </div>
        <div className="flex-1 py-4 flex flex-col gap-1 px-3">
          {SIDEBAR_ITEMS.map((item) => (
            <button
              key={item.name}
              className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                item.active 
                ? "bg-white text-emerald-600 shadow-sm" 
                  : "text-slate-500 hover:text-slate-900 hover:bg-white/80"
              }`}
            >
              <item.icon className={`h-4 w-4 ${item.active ? "text-emerald-600" : "text-slate-400"}`} />
              {item.name}
            </button>
          ))}
        </div>
        <div className="p-4 border-t border-slate-200 text-xs text-slate-500">
          v2.4.1 (Stable)
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 bg-slate-50 overflow-hidden">
        {/* Top Header */}
        <header className="h-14 bg-white border-b border-slate-200 flex items-center justify-between px-6 flex-shrink-0">
          <h1 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <Activity className="h-5 w-5 text-emerald-500" />
            Control Tower
          </h1>
        </header>

        {/* Dashboard Content */}
        <ScrollArea className="flex-1">
          <div className="p-6 space-y-6">
            
            {/* KPI Strip */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              {KPIS.map((kpi) => (
                <Card key={kpi.label} className="bg-white border-slate-200 rounded-lg shadow-sm">
                  <CardContent className="p-4 flex flex-col gap-1">
                    <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">{kpi.label}</span>
                    <div className="flex items-end justify-between">
                      <span className="text-2xl font-bold text-slate-900">{kpi.value}</span>
                        <span className={`text-xs font-medium ${kpi.trend.startsWith('+') && !kpi.trend.includes('d') ? 'text-emerald-600' : kpi.trend.startsWith('-') && !kpi.trend.includes('d') ? 'text-emerald-600' : 'text-slate-500'}`}>
                        {kpi.trend}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Main 3-Column Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Left Column: Pipeline Funnel */}
              <div className="lg:col-span-3 flex flex-col gap-4">
                <div className="flex items-center gap-2 mb-2">
                  <BarChart3 className="h-4 w-4 text-slate-400" />
                  <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wider">Pipeline Flow</h2>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col gap-5 flex-1 shadow-sm">
                  {PIPELINE_STAGES.map((stage, i) => (
                    <div key={stage.stage} className="relative">
                      <div className="flex justify-between items-baseline mb-1.5 z-10 relative">
                        <span className="text-sm font-medium text-slate-700">{stage.stage}</span>
                        <div className="text-right">
                          <span className="text-sm font-bold text-white mr-2">{stage.count}</span>
                          <span className="text-xs text-slate-500">{stage.value}</span>
                        </div>
                      </div>
                      <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-emerald-500/80 rounded-full transition-all" 
                          style={{ width: `${stage.percent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Middle Column: Carrier Leaderboard */}
              <div className="lg:col-span-5 flex flex-col gap-4">
                <div className="flex items-center gap-2 mb-2">
                  <TrendingUp className="h-4 w-4 text-slate-400" />
                  <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wider">Carrier Performance</h2>
                </div>
                <Card className="bg-white border-slate-200 flex-1 overflow-hidden shadow-sm">
                  <Table>
                    <TableHeader className="bg-slate-50 border-b border-slate-200">
                      <TableRow className="hover:bg-transparent border-none">
                        <TableHead className="text-xs font-semibold text-slate-500 h-10">Carrier</TableHead>
                        <TableHead className="text-xs font-semibold text-slate-500 h-10 text-right">Won</TableHead>
                        <TableHead className="text-xs font-semibold text-slate-500 h-10">Premium</TableHead>
                        <TableHead className="text-xs font-semibold text-slate-500 h-10 text-right">Hit Ratio</TableHead>
                        <TableHead className="text-xs font-semibold text-slate-500 h-10 text-right">Avg Resp</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {CARRIER_LEADERBOARD.map((carrier) => (
                        <TableRow key={carrier.name} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                          <TableCell className="font-medium text-slate-700 py-3">{carrier.name}</TableCell>
                          <TableCell className="text-right text-slate-600 py-3">{carrier.won}</TableCell>
                          <TableCell className="py-3">
                            <div className="flex items-center gap-2">
                              <span className="text-sm text-slate-700 w-14">{carrier.premium}</span>
                              <div className="w-16 h-1.5 bg-slate-200 rounded-full overflow-hidden hidden xl:block">
                                <div 
                                  className="h-full bg-blue-500 rounded-full" 
                                  style={{ width: `${(carrier.premiumNum / 14.2) * 100}%` }}
                                />
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-right text-slate-600 py-3">{carrier.hitRatio}</TableCell>
                          <TableCell className="text-right text-slate-500 py-3">{carrier.response}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Card>
              </div>

              {/* Right Column: Exception Queue */}
              <div className="lg:col-span-4 flex flex-col gap-4">
                <div className="flex items-center gap-2 mb-2">
                  <AlertTriangle className="h-4 w-4 text-slate-400" />
                  <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wider">Action Queue</h2>
                  <Badge variant="secondary" className="ml-auto bg-slate-100 text-slate-600 hover:bg-slate-200 text-[10px] px-1.5 py-0 h-5 border-none">
                    {EXCEPTIONS.length} alerts
                  </Badge>
                </div>
                <Card className="bg-white border-slate-200 flex-1 flex flex-col overflow-hidden shadow-sm">
                  <ScrollArea className="flex-1">
                    <div className="flex flex-col">
                      {EXCEPTIONS.map((exc, i) => (
                        <div 
                          key={i} 
                          className="flex items-start gap-3 p-3.5 border-b border-slate-100 hover:bg-slate-50 transition-colors group cursor-pointer"
                        >
                          <div className={`mt-0.5 rounded-full p-1 flex-shrink-0
                            ${exc.severity === 'critical' ? 'bg-red-50 text-red-500' : 
                              exc.severity === 'warning' ? 'bg-amber-50 text-amber-500' : 
                              'bg-blue-50 text-blue-500'}
                          `}>
                            {exc.severity === 'critical' ? <AlertTriangle className="h-3.5 w-3.5" /> : 
                             exc.severity === 'warning' ? <Clock className="h-3.5 w-3.5" /> : 
                             <Activity className="h-3.5 w-3.5" />}
                          </div>
                          <p className="text-sm text-slate-700 leading-snug flex-1 group-hover:text-slate-900 transition-colors">
                            {exc.message}
                          </p>
                          <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-slate-500 opacity-0 group-hover:opacity-100 transition-all flex-shrink-0" />
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </Card>
              </div>
            </div>

            {/* Bottom Strip: Upcoming Renewals */}
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-slate-400" />
                  <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wider">Upcoming Renewals (30 Days)</h2>
                </div>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {RENEWALS.map((renewal) => (
                  <Card key={renewal.group} className="bg-white border-slate-200 hover:border-slate-300 transition-colors cursor-pointer group shadow-sm">
                    <CardContent className="p-4 flex flex-col gap-3">
                      <div className="flex justify-between items-start">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-600 transition-colors">{renewal.group}</h3>
                          <p className="text-xs text-slate-500 mt-0.5">{renewal.carrier}</p>
                        </div>
                        <Badge variant="outline" className="border-slate-200 text-slate-600 bg-slate-50 text-[10px] h-5 px-1.5 font-medium">
                          {renewal.date}
                        </Badge>
                      </div>
                      <div className="flex justify-between items-end mt-1">
                        <span className="text-sm font-semibold text-slate-800">{renewal.premium}</span>
                        <span className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                          <span className={`h-1.5 w-1.5 rounded-full ${
                            renewal.status === 'Quoting' ? 'bg-blue-400' :
                            renewal.status === 'Proposal' ? 'bg-purple-400' :
                            renewal.status === 'Review' ? 'bg-amber-400' :
                            'bg-slate-400'
                          }`} />
                          {renewal.status}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
            
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}

export default CommandCenter;
