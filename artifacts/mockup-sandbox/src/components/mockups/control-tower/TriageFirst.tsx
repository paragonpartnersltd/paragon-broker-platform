import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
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
  Activity,
  ArrowRight
} from 'lucide-react';

function NavItem({ icon, label, active = false }: { icon: React.ReactNode, label: string, active?: boolean }) {
  return (
    <button className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors ${active ? 'bg-slate-100 text-slate-900 font-medium' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}>
      <span className={active ? 'text-slate-900' : 'text-slate-400'}>{icon}</span>
      {label}
    </button>
  );
}

function RenewalItemH({ name, carrier, date, premium, daysLeft }: { name: string, carrier: string, date: string, premium: string, daysLeft: number }) {
  return (
    <div className="flex-1 bg-white border border-slate-200/60 rounded-lg p-3 flex items-center justify-between shadow-sm min-w-[240px]">
      <div>
        <div className="font-medium text-slate-900 text-sm">{name}</div>
        <div className="text-xs text-slate-500 flex items-center gap-1">
          <span>{carrier}</span>
          <span className="text-slate-300">•</span>
          <span>{premium}</span>
        </div>
      </div>
      <div className="text-right">
        <div className="text-sm font-medium text-slate-900">{date}</div>
        <div className={`text-xs ${daysLeft <= 14 ? 'text-amber-600 font-medium' : 'text-slate-500'}`}>
          {daysLeft} days
        </div>
      </div>
    </div>
  );
}

export function TriageFirst() {
  return (
    <div className="flex h-screen w-full bg-slate-50/50 font-sans text-slate-900 overflow-hidden">
      {/* Sidebar - Identical to ExecutiveBrief */}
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
      <main className="flex-1 flex flex-col overflow-hidden bg-slate-50">
        <div className="flex-1 overflow-y-auto p-8 flex flex-col">
          
          <header className="mb-6 flex justify-between items-end flex-shrink-0">
            <div>
              <h1 className="text-3xl font-light tracking-tight text-slate-900 mb-1">Morning Briefing</h1>
              <p className="text-slate-500 text-sm">Strategic overview for your book of business</p>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <span className="text-slate-400">As of</span>
              <span className="font-medium px-2 py-1 bg-white rounded border border-slate-200 shadow-sm">Today, 08:30 AM</span>
            </div>
          </header>

          <div className="flex-1 grid grid-cols-12 gap-6 min-h-0">
            {/* Left Pane: Attention Required (Dominant) ~5/12 width */}
            <div className="col-span-12 lg:col-span-5 flex flex-col h-full">
              <Card className="border-red-200 shadow-md bg-white flex flex-col h-full relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-1 bg-red-500"></div>
                <CardHeader className="pb-4 bg-red-50/30 border-b border-red-50">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-red-700">
                      <AlertCircle size={20} />
                      <CardTitle className="text-xl font-semibold">Attention Required</CardTitle>
                    </div>
                    <Badge className="bg-red-100 text-red-700 hover:bg-red-100 border-none font-bold">3 Action Items</Badge>
                  </div>
                  <CardDescription className="text-slate-600">Items needing immediate review to unblock workflows.</CardDescription>
                </CardHeader>
                <CardContent className="flex-1 p-5 space-y-4 overflow-y-auto bg-slate-50/30">
                  
                  {/* Large Attention Items */}
                  <div className="p-5 bg-white border border-red-100 rounded-xl shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
                    <div className="absolute left-0 top-0 bottom-0 w-1 bg-red-500"></div>
                    <div className="flex justify-between items-start mb-2">
                      <div className="text-base font-semibold text-slate-900">Missing Commissions</div>
                      <Badge variant="outline" className="text-red-600 border-red-200 bg-red-50">High</Badge>
                    </div>
                    <p className="text-slate-600 text-sm mb-4">2 critical exceptions identified in current cycle.</p>
                    <div className="flex items-center gap-3">
                      <Button size="sm" className="bg-red-600 hover:bg-red-700 text-white">Resolve Exceptions</Button>
                      <Button variant="ghost" size="sm" className="text-slate-500 hover:text-slate-700">Dismiss</Button>
                    </div>
                  </div>

                  <div className="p-5 bg-white border border-amber-100 rounded-xl shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
                    <div className="absolute left-0 top-0 bottom-0 w-1 bg-amber-400"></div>
                    <div className="flex justify-between items-start mb-2">
                      <div className="text-base font-semibold text-slate-900">Upcoming Renewals</div>
                      <Badge variant="outline" className="text-amber-600 border-amber-200 bg-amber-50">Medium</Badge>
                    </div>
                    <p className="text-slate-600 text-sm mb-4">3 groups renewing in next 14 days without proposal attached.</p>
                    <div className="flex items-center gap-3">
                      <Button size="sm" className="bg-amber-100 text-amber-800 hover:bg-amber-200">View Groups</Button>
                      <Button variant="ghost" size="sm" className="text-slate-500 hover:text-slate-700">Dismiss</Button>
                    </div>
                  </div>

                  <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
                    <div className="absolute left-0 top-0 bottom-0 w-1 bg-slate-400"></div>
                    <div className="flex justify-between items-start mb-2">
                      <div className="text-base font-semibold text-slate-900">Stale Data Feed</div>
                      <Badge variant="outline" className="text-slate-600 border-slate-200 bg-slate-50">Low</Badge>
                    </div>
                    <p className="text-slate-600 text-sm mb-4">Carrier Connect AI is 3 days behind on sync.</p>
                    <div className="flex items-center gap-3">
                      <Button size="sm" variant="outline" className="border-slate-300">Check Status</Button>
                    </div>
                  </div>

                </CardContent>
              </Card>
            </div>

            {/* Right Pane: KPIs, Pipeline, Carrier (~7/12 width) */}
            <div className="col-span-12 lg:col-span-7 flex flex-col gap-6 min-h-0">
              
              {/* Compact KPI Strip */}
              <Card className="border-slate-200/60 shadow-sm flex-shrink-0">
                <div className="flex flex-col sm:flex-row divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
                  <div className="flex-1 p-4 flex flex-col justify-center">
                    <div className="text-xs font-medium text-slate-500 mb-1 flex items-center justify-between">
                      Total Book Premium
                      <span className="text-emerald-600 text-[10px] font-semibold bg-emerald-50 px-1.5 py-0.5 rounded flex items-center gap-0.5"><TrendingUp size={10} /> 12% YoY</span>
                    </div>
                    <div className="text-2xl font-bold tracking-tight text-slate-900">$47.2M</div>
                  </div>
                  <div className="flex-1 p-4 flex flex-col justify-center">
                    <div className="text-xs font-medium text-slate-500 mb-1 flex items-center justify-between">
                      Active Groups
                      <span className="text-slate-600 text-[10px] font-semibold bg-slate-100 px-1.5 py-0.5 rounded">+8 Qtr</span>
                    </div>
                    <div className="text-2xl font-bold tracking-tight text-slate-900">142</div>
                  </div>
                  <div className="flex-1 p-4 flex flex-col justify-center">
                    <div className="text-xs font-medium text-slate-500 mb-1 flex items-center justify-between">
                      Commission YTD
                      <span className="text-slate-500 text-[10px] font-medium">68% Target</span>
                    </div>
                    <div className="text-2xl font-bold tracking-tight text-slate-900">$1.82M</div>
                  </div>
                  <div className="flex-1 p-4 flex flex-col justify-center">
                    <div className="text-xs font-medium text-slate-500 mb-1 flex items-center justify-between">
                      Pipeline Value
                      <span className="text-slate-500 text-[10px] font-medium border border-slate-200 px-1.5 py-0.5 rounded">18 Active</span>
                    </div>
                    <div className="text-2xl font-bold tracking-tight text-slate-900">$8.3M</div>
                  </div>
                </div>
              </Card>

              {/* Stacked: Pipeline Progression */}
              <Card className="border-slate-200/60 shadow-sm flex-shrink-0">
                <CardHeader className="bg-white py-3 px-5 border-b border-slate-100">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base font-medium text-slate-800">Pipeline Progression</CardTitle>
                    <Button variant="ghost" size="sm" className="text-blue-600 hover:text-blue-700 h-7 text-xs">View All</Button>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="flex flex-col sm:flex-row divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
                    <div className="flex-1 p-4 bg-slate-50/50">
                      <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">RFP Sent</div>
                      <div className="flex justify-between items-end">
                        <div>
                          <div className="text-xl font-semibold leading-none">24</div>
                          <div className="text-xs text-slate-500 mt-1">$12.4M</div>
                        </div>
                        <div className="text-[10px] text-slate-500 font-medium bg-white px-1.5 py-0.5 rounded border border-slate-200 shadow-sm">75% to Q</div>
                      </div>
                    </div>
                    <div className="flex-1 p-4 bg-white relative">
                      <div className="hidden sm:block absolute top-1/2 -left-2.5 -translate-y-1/2 w-5 h-5 bg-white border border-slate-100 rounded-full flex items-center justify-center text-slate-300 z-10 shadow-sm">
                        <ChevronRight size={12} />
                      </div>
                      <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Quoting</div>
                      <div className="flex justify-between items-end">
                        <div>
                          <div className="text-xl font-semibold leading-none">18</div>
                          <div className="text-xs text-slate-500 mt-1">$8.3M</div>
                        </div>
                        <div className="text-[10px] text-slate-500 font-medium bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200">44% to P</div>
                      </div>
                    </div>
                    <div className="flex-1 p-4 bg-blue-50/40 relative">
                      <div className="hidden sm:block absolute top-1/2 -left-2.5 -translate-y-1/2 w-5 h-5 bg-white border border-slate-100 rounded-full flex items-center justify-center text-slate-300 z-10 shadow-sm">
                        <ChevronRight size={12} />
                      </div>
                      <div className="text-[10px] font-bold text-blue-600 uppercase tracking-wider mb-2">Proposal</div>
                      <div className="flex justify-between items-end">
                        <div>
                          <div className="text-xl font-semibold leading-none text-blue-900">8</div>
                          <div className="text-xs text-blue-700/70 mt-1">$4.1M</div>
                        </div>
                        <div className="text-[10px] text-blue-700 font-medium bg-blue-100 px-1.5 py-0.5 rounded">Priority</div>
                      </div>
                    </div>
                    <div className="flex-1 p-4 bg-emerald-50/40 relative">
                      <div className="hidden sm:block absolute top-1/2 -left-2.5 -translate-y-1/2 w-5 h-5 bg-white border border-slate-100 rounded-full flex items-center justify-center text-slate-300 z-10 shadow-sm">
                        <ChevronRight size={12} />
                      </div>
                      <div className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider mb-2">Sold (YTD)</div>
                      <div className="flex justify-between items-end">
                        <div>
                          <div className="text-xl font-semibold leading-none text-emerald-900">12</div>
                          <div className="text-xs text-emerald-700/70 mt-1">$6.8M</div>
                        </div>
                        <CheckCircle2 size={16} className="text-emerald-500" />
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Stacked: Carrier Performance */}
              <Card className="border-slate-200/60 shadow-sm flex-1 min-h-0 flex flex-col">
                <CardHeader className="bg-white py-3 px-5 border-b border-slate-100 flex-shrink-0">
                  <CardTitle className="text-base font-medium text-slate-800">Carrier Performance</CardTitle>
                </CardHeader>
                <CardContent className="p-0 flex-1 overflow-y-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-[10px] font-semibold text-slate-500 uppercase bg-slate-50/50 sticky top-0 z-10 shadow-sm shadow-slate-100/50">
                      <tr>
                        <th className="px-5 py-2.5">Carrier</th>
                        <th className="px-5 py-2.5 text-right">Groups</th>
                        <th className="px-5 py-2.5 text-right">Premium</th>
                        <th className="px-5 py-2.5 text-center">Hit Ratio</th>
                        <th className="px-5 py-2.5 text-center">Trend</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr className="hover:bg-slate-50">
                        <td className="px-5 py-2.5 font-medium flex items-center gap-2">
                          <div className="w-6 h-6 rounded bg-blue-100 flex items-center justify-center text-blue-700 font-bold text-[10px]">BC</div>
                          BlueCross
                        </td>
                        <td className="px-5 py-2.5 text-right">38</td>
                        <td className="px-5 py-2.5 text-right font-medium">$14.2M</td>
                        <td className="px-5 py-2.5">
                          <div className="flex items-center gap-2 justify-end text-xs">
                            <span className="text-emerald-600 font-medium w-8 text-right">72%</span>
                            <div className="w-12 h-1 bg-slate-100 rounded-full"><div className="h-full bg-emerald-500 rounded-full" style={{ width: '72%' }}></div></div>
                          </div>
                        </td>
                        <td className="px-5 py-2.5 text-center"><TrendingUp size={14} className="mx-auto text-emerald-500" /></td>
                      </tr>
                      <tr className="hover:bg-slate-50">
                        <td className="px-5 py-2.5 font-medium flex items-center gap-2">
                          <div className="w-6 h-6 rounded bg-red-100 flex items-center justify-center text-red-700 font-bold text-[10px]">AE</div>
                          Aetna
                        </td>
                        <td className="px-5 py-2.5 text-right">29</td>
                        <td className="px-5 py-2.5 text-right font-medium">$11.8M</td>
                        <td className="px-5 py-2.5">
                          <div className="flex items-center gap-2 justify-end text-xs">
                            <span className="text-slate-700 font-medium w-8 text-right">65%</span>
                            <div className="w-12 h-1 bg-slate-100 rounded-full"><div className="h-full bg-slate-400 rounded-full" style={{ width: '65%' }}></div></div>
                          </div>
                        </td>
                        <td className="px-5 py-2.5 text-center"><Minus size={14} className="mx-auto text-slate-400" /></td>
                      </tr>
                      <tr className="hover:bg-slate-50">
                        <td className="px-5 py-2.5 font-medium flex items-center gap-2">
                          <div className="w-6 h-6 rounded bg-green-100 flex items-center justify-center text-green-700 font-bold text-[10px]">CI</div>
                          Cigna
                        </td>
                        <td className="px-5 py-2.5 text-right">22</td>
                        <td className="px-5 py-2.5 text-right font-medium">$8.4M</td>
                        <td className="px-5 py-2.5">
                          <div className="flex items-center gap-2 justify-end text-xs">
                            <span className="text-amber-600 font-medium w-8 text-right">58%</span>
                            <div className="w-12 h-1 bg-slate-100 rounded-full"><div className="h-full bg-amber-400 rounded-full" style={{ width: '58%' }}></div></div>
                          </div>
                        </td>
                        <td className="px-5 py-2.5 text-center"><TrendingDown size={14} className="mx-auto text-amber-500" /></td>
                      </tr>
                      <tr className="hover:bg-slate-50">
                        <td className="px-5 py-2.5 font-medium flex items-center gap-2">
                          <div className="w-6 h-6 rounded bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-800 font-bold text-[10px]">UH</div>
                          UHC
                        </td>
                        <td className="px-5 py-2.5 text-right">18</td>
                        <td className="px-5 py-2.5 text-right font-medium">$6.2M</td>
                        <td className="px-5 py-2.5">
                          <div className="flex items-center gap-2 justify-end text-xs">
                            <span className="text-emerald-600 font-medium w-8 text-right">52%</span>
                            <div className="w-12 h-1 bg-slate-100 rounded-full"><div className="h-full bg-emerald-500 rounded-full" style={{ width: '52%' }}></div></div>
                          </div>
                        </td>
                        <td className="px-5 py-2.5 text-center"><TrendingUp size={14} className="mx-auto text-emerald-500" /></td>
                      </tr>
                      <tr className="hover:bg-slate-50">
                        <td className="px-5 py-2.5 font-medium flex items-center gap-2">
                          <div className="w-6 h-6 rounded bg-slate-100 flex items-center justify-center text-slate-700 font-bold text-[10px]">GU</div>
                          Guardian
                        </td>
                        <td className="px-5 py-2.5 text-right">15</td>
                        <td className="px-5 py-2.5 text-right font-medium">$4.1M</td>
                        <td className="px-5 py-2.5">
                          <div className="flex items-center gap-2 justify-end text-xs">
                            <span className="text-slate-700 font-medium w-8 text-right">48%</span>
                            <div className="w-12 h-1 bg-slate-100 rounded-full"><div className="h-full bg-slate-400 rounded-full" style={{ width: '48%' }}></div></div>
                          </div>
                        </td>
                        <td className="px-5 py-2.5 text-center"><Minus size={14} className="mx-auto text-slate-400" /></td>
                      </tr>
                    </tbody>
                  </table>
                </CardContent>
              </Card>

            </div>
          </div>

          {/* Bottom Rail: Upcoming Renewals */}
          <div className="mt-6 flex-shrink-0">
            <div className="flex items-center gap-2 mb-3">
              <h2 className="text-sm font-semibold text-slate-900">Upcoming Renewals</h2>
              <Badge variant="outline" className="text-slate-500 border-slate-200 text-[10px] px-1.5 py-0">Next 30 Days</Badge>
            </div>
            <div className="flex gap-4 overflow-x-auto pb-2">
              <RenewalItemH name="Acme Corp" carrier="BlueCross" date="Apr 28" premium="$2.1M" daysLeft={12} />
              <RenewalItemH name="TechStart Inc" carrier="Aetna" date="May 3" premium="$890K" daysLeft={17} />
              <RenewalItemH name="DataFlow LLC" carrier="Cigna" date="May 12" premium="$1.4M" daysLeft={26} />
              <RenewalItemH name="RetailMax" carrier="Guardian" date="May 18" premium="$650K" daysLeft={32} />
            </div>
          </div>

        </div>
      </main>
    </div>
  );
}
