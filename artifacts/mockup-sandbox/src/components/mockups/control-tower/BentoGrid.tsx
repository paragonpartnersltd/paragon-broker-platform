import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  BarChart3, 
  Briefcase, 
  FileText, 
  Users, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  ChevronRight,
  TrendingUp,
  TrendingDown,
  Minus,
  LayoutDashboard,
  FileSearch,
  BookOpen,
  ClipboardCheck,
  Percent,
  Building,
  ArrowRight
} from 'lucide-react';

export function BentoGrid() {
  return (
    <div className="flex h-screen w-full bg-slate-50/50 font-sans text-slate-900 overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 border-r border-slate-200 bg-white flex flex-col flex-shrink-0 z-10">
        <div className="h-16 flex items-center px-6 border-b border-slate-100">
          <div className="flex items-center gap-2 text-slate-900">
            <div className="w-8 h-8 bg-slate-900 rounded flex items-center justify-center">
              <span className="text-white font-bold text-lg">P</span>
            </div>
            <span className="font-semibold text-lg tracking-tight">PARAGON</span>
          </div>
        </div>
        
        <div className="flex-1 py-6 px-4 space-y-1 overflow-y-auto">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-4 px-2">Overview</div>
          
          <NavItem icon={<LayoutDashboard size={18} />} label="Dashboard" active />
          <NavItem icon={<Users size={18} />} label="Groups" />
          <NavItem icon={<FileText size={18} />} label="RFP Management" />
          <NavItem icon={<FileSearch size={18} />} label="Plan Analysis" />
          <NavItem icon={<BookOpen size={18} />} label="Benefit Guides" />
          
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mt-8 mb-4 px-2">Operations</div>
          <NavItem icon={<ClipboardCheck size={18} />} label="Membership Audit" />
          <NavItem icon={<Percent size={18} />} label="Commissions" />
          <NavItem icon={<Building size={18} />} label="Carrier Info" />
        </div>
        
        <div className="p-4 border-t border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 font-medium">
              JD
            </div>
            <div>
              <div className="text-sm font-medium">J. Doe</div>
              <div className="text-xs text-slate-500">Managing Partner</div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 h-screen overflow-y-auto bg-slate-50">
        <div className="max-w-[1400px] mx-auto px-6 py-6 h-full flex flex-col">
          
          <header className="mb-4 pb-3 flex justify-between items-center shrink-0 border-b border-slate-200/60">
            <div className="flex items-center gap-4">
              <h1 className="text-2xl font-light tracking-tight text-slate-900">Morning Briefing</h1>
              <span className="text-slate-300">|</span>
              <p className="text-slate-500 text-sm">Strategic overview for your book of business</p>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <span className="text-slate-400">As of</span>
              <span className="font-medium px-2 py-1 bg-white rounded border border-slate-200 shadow-sm text-xs">Today, 08:30 AM</span>
            </div>
          </header>

          {/* 12-Column Bento Grid */}
          <div className="flex-1 min-h-0 grid grid-cols-12 grid-rows-[auto_1fr_1.5fr] gap-3">
            
            {/* ROW 1: KPIs (4 x 3 cols) */}
            <Card className="col-span-3 border-slate-200/60 shadow-sm">
              <CardContent className="p-4 flex flex-col justify-between h-full">
                <div className="flex justify-between items-start mb-2">
                  <div className="text-slate-500 text-sm font-medium flex items-center gap-2">
                    <Briefcase size={16} className="text-blue-500" />
                    Total Book Premium
                  </div>
                  <Badge variant="secondary" className="bg-emerald-50 text-emerald-700 border-emerald-100 flex gap-1 px-1.5 py-0 text-[10px]">
                    <TrendingUp size={10} /> 12% YoY
                  </Badge>
                </div>
                <div className="text-2xl font-semibold tracking-tight">$47.2M</div>
              </CardContent>
            </Card>

            <Card className="col-span-3 border-slate-200/60 shadow-sm">
              <CardContent className="p-4 flex flex-col justify-between h-full">
                <div className="flex justify-between items-start mb-2">
                  <div className="text-slate-500 text-sm font-medium flex items-center gap-2">
                    <Users size={16} className="text-indigo-500" />
                    Active Groups
                  </div>
                  <Badge variant="secondary" className="bg-slate-100 text-slate-600 border-slate-200 px-1.5 py-0 text-[10px]">
                    +8 this Qtr
                  </Badge>
                </div>
                <div className="text-2xl font-semibold tracking-tight">142</div>
              </CardContent>
            </Card>

            <Card className="col-span-3 border-slate-200/60 shadow-sm">
              <CardContent className="p-4 flex flex-col justify-between h-full">
                <div className="flex justify-between items-start mb-2">
                  <div className="text-slate-500 text-sm font-medium flex items-center gap-2">
                    <Percent size={16} className="text-emerald-500" />
                    Commission YTD
                  </div>
                  <span className="text-[10px] font-medium text-slate-500">68% to Target</span>
                </div>
                <div className="text-2xl font-semibold tracking-tight">$1.82M</div>
              </CardContent>
            </Card>

            <Card className="col-span-3 border-slate-200/60 shadow-sm">
              <CardContent className="p-4 flex flex-col justify-between h-full">
                <div className="flex justify-between items-start mb-2">
                  <div className="text-slate-500 text-sm font-medium flex items-center gap-2">
                    <BarChart3 size={16} className="text-orange-500" />
                    Pipeline Value
                  </div>
                  <Badge variant="outline" className="text-slate-500 border-slate-200 font-normal px-1.5 py-0 text-[10px]">
                    18 Active
                  </Badge>
                </div>
                <div className="text-2xl font-semibold tracking-tight">$8.3M</div>
              </CardContent>
            </Card>

            {/* ROW 2: Pipeline (7) + Attention (5) */}
            <Card className="col-span-7 border-slate-200/60 shadow-sm flex flex-col overflow-hidden">
              <CardHeader className="p-4 pb-2 border-b border-slate-100 bg-white shrink-0">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium text-slate-800">Pipeline Progression</CardTitle>
                  <Button variant="ghost" size="sm" className="h-6 text-xs text-blue-600 hover:text-blue-700 px-2">View All</Button>
                </div>
              </CardHeader>
              <CardContent className="p-0 flex-1 flex">
                <div className="flex flex-row w-full divide-x divide-slate-100">
                  <div className="flex-1 p-4 bg-slate-50/50 flex flex-col justify-center">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">RFP Sent</div>
                    <div className="text-xl font-semibold mb-0.5">24</div>
                    <div className="text-xs text-slate-500 mb-2">$12.4M</div>
                    <div className="text-[10px] text-slate-400"><span className="font-medium text-slate-700">75%</span> to Quoting</div>
                  </div>
                  
                  <div className="flex-1 p-4 bg-white flex flex-col justify-center relative">
                    <div className="absolute top-1/2 -left-2.5 -translate-y-1/2 w-5 h-5 bg-white border border-slate-100 rounded-full flex items-center justify-center text-slate-300 z-10 shadow-sm">
                      <ChevronRight size={12} />
                    </div>
                    <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Quoting</div>
                    <div className="text-xl font-semibold mb-0.5">18</div>
                    <div className="text-xs text-slate-500 mb-2">$8.3M</div>
                    <div className="text-[10px] text-slate-400"><span className="font-medium text-slate-700">44%</span> to Proposal</div>
                  </div>
                  
                  <div className="flex-1 p-4 bg-slate-50/50 flex flex-col justify-center relative">
                    <div className="absolute top-1/2 -left-2.5 -translate-y-1/2 w-5 h-5 bg-white border border-slate-100 rounded-full flex items-center justify-center text-slate-300 z-10 shadow-sm">
                      <ChevronRight size={12} />
                    </div>
                    <div className="text-[10px] font-semibold text-blue-600 uppercase tracking-wider mb-1">Proposal</div>
                    <div className="text-xl font-semibold text-blue-900 mb-0.5">8</div>
                    <div className="text-xs text-blue-700/70 mb-2">$4.1M</div>
                    <div className="text-[10px] text-slate-400"><span className="font-medium text-slate-700">Top Priority</span></div>
                  </div>

                  <div className="flex-1 p-4 bg-emerald-50/30 flex flex-col justify-center relative">
                    <div className="absolute top-1/2 -left-2.5 -translate-y-1/2 w-5 h-5 bg-white border border-slate-100 rounded-full flex items-center justify-center text-slate-300 z-10 shadow-sm">
                      <ChevronRight size={12} />
                    </div>
                    <div className="text-[10px] font-semibold text-emerald-600 uppercase tracking-wider mb-1">Sold (YTD)</div>
                    <div className="text-xl font-semibold text-emerald-900 mb-0.5">12</div>
                    <div className="text-xs text-emerald-700/70 mb-2">$6.8M</div>
                    <div className="flex items-center text-[10px] text-emerald-600/70 gap-1 mt-auto">
                      <CheckCircle2 size={12} /> <span className="font-medium">Won</span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="col-span-5 border-slate-200/60 shadow-sm bg-gradient-to-b from-red-50/30 to-white flex flex-col overflow-hidden">
              <CardHeader className="p-4 pb-2 shrink-0">
                <div className="flex items-center gap-2 text-red-600 mb-0.5">
                  <AlertCircle size={16} />
                  <CardTitle className="text-sm font-medium text-slate-900">Attention Required</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="p-4 pt-0 space-y-2 flex-1 overflow-y-auto">
                <div className="p-3 bg-white border border-red-100 rounded-md shadow-sm flex items-center justify-between gap-3">
                  <div className="flex gap-3 items-center">
                    <div className="w-1.5 h-1.5 rounded-full bg-red-500 flex-shrink-0"></div>
                    <div>
                      <div className="text-xs font-medium text-slate-900">Missing Commissions</div>
                      <div className="text-[10px] text-slate-500">2 critical exceptions identified.</div>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" className="h-6 text-[10px] border-red-200 text-red-700 hover:bg-red-50 px-2 shrink-0">Resolve</Button>
                </div>

                <div className="p-3 bg-white border border-amber-100 rounded-md shadow-sm flex items-center justify-between gap-3">
                  <div className="flex gap-3 items-center">
                    <div className="w-1.5 h-1.5 rounded-full bg-amber-500 flex-shrink-0"></div>
                    <div>
                      <div className="text-xs font-medium text-slate-900">Upcoming Renewals</div>
                      <div className="text-[10px] text-slate-500">3 groups missing proposals (14d).</div>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" className="h-6 text-[10px] border-amber-200 text-amber-700 hover:bg-amber-50 px-2 shrink-0">View</Button>
                </div>

                <div className="p-3 bg-white border border-slate-200 rounded-md shadow-sm flex items-center justify-between gap-3">
                  <div className="flex gap-3 items-center">
                    <div className="w-1.5 h-1.5 rounded-full bg-slate-400 flex-shrink-0"></div>
                    <div>
                      <div className="text-xs font-medium text-slate-900">Stale Data Feed</div>
                      <div className="text-[10px] text-slate-500">Carrier Connect AI 3 days behind.</div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* ROW 3: Carrier (7) + Renewals (5) */}
            <Card className="col-span-7 border-slate-200/60 shadow-sm flex flex-col overflow-hidden">
              <CardHeader className="p-4 pb-2 border-b border-slate-100 bg-white shrink-0">
                <CardTitle className="text-sm font-medium text-slate-800">Carrier Performance</CardTitle>
              </CardHeader>
              <CardContent className="p-0 flex-1 overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-[10px] text-slate-500 uppercase bg-slate-50/50 border-b border-slate-100 sticky top-0">
                    <tr>
                      <th className="px-4 py-2 font-medium">Carrier</th>
                      <th className="px-4 py-2 font-medium text-right">Groups</th>
                      <th className="px-4 py-2 font-medium text-right">Premium</th>
                      <th className="px-4 py-2 font-medium text-center">Hit Ratio</th>
                      <th className="px-4 py-2 font-medium text-center">Trend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr className="bg-white hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-2 font-medium text-slate-900 flex items-center gap-2">
                        <div className="w-6 h-6 rounded bg-blue-100 flex items-center justify-center text-blue-700 font-bold text-[9px]">BC</div>
                        BlueCross
                      </td>
                      <td className="px-4 py-2 text-right">38</td>
                      <td className="px-4 py-2 text-right font-medium text-slate-900">$14.2M</td>
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-2 justify-end">
                          <span className="text-emerald-600 font-medium w-6 text-right">72%</span>
                          <div className="w-12 h-1 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-emerald-500 rounded-full" style={{ width: '72%' }}></div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2 text-center"><TrendingUp size={14} className="mx-auto text-emerald-500" /></td>
                    </tr>
                    <tr className="bg-white hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-2 font-medium text-slate-900 flex items-center gap-2">
                        <div className="w-6 h-6 rounded bg-red-100 flex items-center justify-center text-red-700 font-bold text-[9px]">AE</div>
                        Aetna
                      </td>
                      <td className="px-4 py-2 text-right">29</td>
                      <td className="px-4 py-2 text-right font-medium text-slate-900">$11.8M</td>
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-2 justify-end">
                          <span className="text-slate-700 font-medium w-6 text-right">65%</span>
                          <div className="w-12 h-1 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-slate-400 rounded-full" style={{ width: '65%' }}></div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2 text-center"><Minus size={14} className="mx-auto text-slate-400" /></td>
                    </tr>
                    <tr className="bg-white hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-2 font-medium text-slate-900 flex items-center gap-2">
                        <div className="w-6 h-6 rounded bg-green-100 flex items-center justify-center text-green-700 font-bold text-[9px]">CI</div>
                        Cigna
                      </td>
                      <td className="px-4 py-2 text-right">22</td>
                      <td className="px-4 py-2 text-right font-medium text-slate-900">$8.4M</td>
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-2 justify-end">
                          <span className="text-amber-600 font-medium w-6 text-right">58%</span>
                          <div className="w-12 h-1 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-amber-400 rounded-full" style={{ width: '58%' }}></div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2 text-center"><TrendingDown size={14} className="mx-auto text-amber-500" /></td>
                    </tr>
                    <tr className="bg-white hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-2 font-medium text-slate-900 flex items-center gap-2">
                        <div className="w-6 h-6 rounded bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-800 font-bold text-[9px]">UH</div>
                        UHC
                      </td>
                      <td className="px-4 py-2 text-right">18</td>
                      <td className="px-4 py-2 text-right font-medium text-slate-900">$6.2M</td>
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-2 justify-end">
                          <span className="text-emerald-600 font-medium w-6 text-right">52%</span>
                          <div className="w-12 h-1 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-emerald-500 rounded-full" style={{ width: '52%' }}></div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2 text-center"><TrendingUp size={14} className="mx-auto text-emerald-500" /></td>
                    </tr>
                    <tr className="bg-white hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-2 font-medium text-slate-900 flex items-center gap-2">
                        <div className="w-6 h-6 rounded bg-slate-100 flex items-center justify-center text-slate-700 font-bold text-[9px]">GU</div>
                        Guardian
                      </td>
                      <td className="px-4 py-2 text-right">15</td>
                      <td className="px-4 py-2 text-right font-medium text-slate-900">$4.1M</td>
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-2 justify-end">
                          <span className="text-slate-700 font-medium w-6 text-right">48%</span>
                          <div className="w-12 h-1 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-slate-400 rounded-full" style={{ width: '48%' }}></div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2 text-center"><Minus size={14} className="mx-auto text-slate-400" /></td>
                    </tr>
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <Card className="col-span-5 border-slate-200/60 shadow-sm flex flex-col overflow-hidden">
              <CardHeader className="p-4 pb-2 border-b border-slate-100 shrink-0">
                <div className="flex justify-between items-center">
                  <CardTitle className="text-sm font-medium text-slate-800">Next 30 Days</CardTitle>
                  <Badge variant="secondary" className="bg-slate-100 text-slate-600 px-1.5 py-0 text-[10px]">4 Renewals</Badge>
                </div>
              </CardHeader>
              <CardContent className="p-0 flex-1 overflow-y-auto">
                <div className="divide-y divide-slate-100">
                  <RenewalItem 
                    name="Acme Corp" 
                    carrier="BlueCross" 
                    date="Apr 28" 
                    premium="$2.1M" 
                    daysLeft={12}
                  />
                  <RenewalItem 
                    name="TechStart Inc" 
                    carrier="Aetna" 
                    date="May 3" 
                    premium="$890K" 
                    daysLeft={17}
                  />
                  <RenewalItem 
                    name="DataFlow LLC" 
                    carrier="Cigna" 
                    date="May 12" 
                    premium="$1.4M" 
                    daysLeft={26}
                  />
                  <RenewalItem 
                    name="RetailMax" 
                    carrier="Guardian" 
                    date="May 18" 
                    premium="$650K" 
                    daysLeft={32}
                  />
                </div>
              </CardContent>
            </Card>

          </div>
        </div>
      </main>
    </div>
  );
}

// Helper Components
function NavItem({ icon, label, active = false }: { icon: React.ReactNode, label: string, active?: boolean }) {
  return (
    <a 
      href="#" 
      className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
        active 
          ? "bg-slate-100 text-slate-900" 
          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
      }`}
    >
      <div className={`${active ? "text-slate-900" : "text-slate-400"}`}>
        {icon}
      </div>
      {label}
    </a>
  );
}

function RenewalItem({ name, carrier, date, premium, daysLeft }: { name: string, carrier: string, date: string, premium: string, daysLeft: number }) {
  const isUrgent = daysLeft <= 14;
  
  return (
    <div className="p-3 hover:bg-slate-50 transition-colors flex items-center justify-between group">
      <div className="flex items-center gap-3">
        <div className={`flex flex-col items-center justify-center w-10 h-10 rounded border shrink-0 ${isUrgent ? 'bg-red-50 border-red-100' : 'bg-white border-slate-200'}`}>
          <span className={`text-[9px] uppercase font-bold ${isUrgent ? 'text-red-500' : 'text-slate-400'}`}>{date.split(' ')[0]}</span>
          <span className={`text-sm font-bold leading-none ${isUrgent ? 'text-red-700' : 'text-slate-700'}`}>{date.split(' ')[1]}</span>
        </div>
        <div>
          <div className="text-xs font-semibold text-slate-900">{name}</div>
          <div className="text-[10px] text-slate-500 flex items-center gap-1.5">
            <span>{carrier}</span>
            <span className="w-1 h-1 rounded-full bg-slate-300"></span>
            <span className="font-medium text-slate-700">{premium}</span>
          </div>
        </div>
      </div>
      <div className="flex items-center gap-3">
        {isUrgent && (
          <Badge variant="outline" className="text-red-600 border-red-200 bg-red-50 px-1.5 py-0 text-[9px]">
            Action Req
          </Badge>
        )}
        <Button variant="ghost" size="sm" className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 transition-opacity rounded-full">
          <ArrowRight size={12} className="text-slate-400" />
        </Button>
      </div>
    </div>
  );
}
