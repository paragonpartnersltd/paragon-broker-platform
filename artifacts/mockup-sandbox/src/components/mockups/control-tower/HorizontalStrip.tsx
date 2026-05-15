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

export function HorizontalStrip() {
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
      <main className="flex-1 overflow-y-auto bg-slate-50">
        <div className="max-w-7xl mx-auto px-8 py-8 space-y-8">
          
          <header className="flex justify-between items-end">
            <div>
              <h1 className="text-3xl font-light tracking-tight text-slate-900 mb-1">Morning Briefing</h1>
              <p className="text-slate-500 text-sm">Strategic overview for your book of business</p>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <span className="text-slate-400">As of</span>
              <span className="font-medium px-2 py-1 bg-white rounded border border-slate-200 shadow-sm">Today, 08:30 AM</span>
            </div>
          </header>

          {/* 1. Performance Overview */}
          <section>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Card className="border-slate-200/60 shadow-sm">
                <CardContent className="p-6">
                  <div className="flex justify-between items-start mb-4">
                    <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center text-blue-600">
                      <Briefcase size={20} />
                    </div>
                    <Badge variant="secondary" className="bg-emerald-50 text-emerald-700 hover:bg-emerald-50 border-emerald-100 flex gap-1">
                      <TrendingUp size={12} /> 12% YoY
                    </Badge>
                  </div>
                  <div className="text-slate-500 text-sm font-medium mb-1">Total Book Premium</div>
                  <div className="text-3xl font-semibold tracking-tight">$47.2M</div>
                </CardContent>
              </Card>

              <Card className="border-slate-200/60 shadow-sm">
                <CardContent className="p-6">
                  <div className="flex justify-between items-start mb-4">
                    <div className="w-10 h-10 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600">
                      <Users size={20} />
                    </div>
                    <Badge variant="secondary" className="bg-slate-100 text-slate-600 hover:bg-slate-100 border-slate-200">
                      +8 this Qtr
                    </Badge>
                  </div>
                  <div className="text-slate-500 text-sm font-medium mb-1">Active Groups</div>
                  <div className="text-3xl font-semibold tracking-tight">142</div>
                </CardContent>
              </Card>

              <Card className="border-slate-200/60 shadow-sm">
                <CardContent className="p-6">
                  <div className="flex justify-between items-start mb-4">
                    <div className="w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600">
                      <Percent size={20} />
                    </div>
                    <span className="text-sm font-medium text-slate-500">68% to Target</span>
                  </div>
                  <div className="text-slate-500 text-sm font-medium mb-1">Commission YTD</div>
                  <div className="text-3xl font-semibold tracking-tight mb-3">$1.82M</div>
                  <Progress value={68} className="h-1.5 bg-slate-100" />
                </CardContent>
              </Card>

              <Card className="border-slate-200/60 shadow-sm">
                <CardContent className="p-6">
                  <div className="flex justify-between items-start mb-4">
                    <div className="w-10 h-10 rounded-full bg-orange-50 flex items-center justify-center text-orange-600">
                      <BarChart3 size={20} />
                    </div>
                    <Badge variant="outline" className="text-slate-500 border-slate-200 font-normal">
                      18 Active
                    </Badge>
                  </div>
                  <div className="text-slate-500 text-sm font-medium mb-1">Pipeline Value</div>
                  <div className="text-3xl font-semibold tracking-tight">$8.3M</div>
                </CardContent>
              </Card>
            </div>
          </section>

          {/* 2. Pipeline Progress */}
          <section>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-medium text-slate-800">Pipeline Progression</h2>
                <p className="text-sm text-slate-500">Current opportunities by stage</p>
              </div>
              <Button variant="ghost" size="sm" className="text-blue-600 hover:text-blue-700 h-8">View All</Button>
            </div>
            <Card className="border-slate-200/60 shadow-sm overflow-hidden">
              <CardContent className="p-0">
                <div className="flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x divide-slate-100">
                  
                  <div className="flex-1 p-6 bg-slate-50/50">
                    <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">RFP Sent</div>
                    <div className="text-3xl font-semibold mb-1">24</div>
                    <div className="text-sm text-slate-500 mb-4">$12.4M</div>
                    <div className="flex items-center text-xs text-slate-400 gap-1 mt-auto">
                      <span className="font-medium text-slate-700">75%</span> to Quoting
                    </div>
                  </div>
                  
                  <div className="flex-1 p-6 bg-white relative">
                    <div className="hidden md:flex absolute top-1/2 -left-4 -translate-y-1/2 w-8 h-8 bg-white border border-slate-100 rounded-full items-center justify-center text-slate-300 z-10 shadow-sm">
                      <ChevronRight size={16} />
                    </div>
                    <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Quoting</div>
                    <div className="text-3xl font-semibold mb-1">18</div>
                    <div className="text-sm text-slate-500 mb-4">$8.3M</div>
                    <div className="flex items-center text-xs text-slate-400 gap-1 mt-auto">
                      <span className="font-medium text-slate-700">44%</span> to Proposal
                    </div>
                  </div>
                  
                  <div className="flex-1 p-6 bg-slate-50/50 relative">
                    <div className="hidden md:flex absolute top-1/2 -left-4 -translate-y-1/2 w-8 h-8 bg-white border border-slate-100 rounded-full items-center justify-center text-slate-300 z-10 shadow-sm">
                      <ChevronRight size={16} />
                    </div>
                    <div className="text-xs font-semibold text-blue-600 uppercase tracking-wider mb-3">Proposal</div>
                    <div className="text-3xl font-semibold text-blue-900 mb-1">8</div>
                    <div className="text-sm text-blue-700/70 mb-4">$4.1M</div>
                    <div className="flex items-center text-xs text-slate-400 gap-1 mt-auto">
                      <span className="font-medium text-slate-700">Top Priority</span>
                    </div>
                  </div>

                  <div className="flex-1 p-6 bg-emerald-50/30 relative">
                    <div className="hidden md:flex absolute top-1/2 -left-4 -translate-y-1/2 w-8 h-8 bg-white border border-slate-100 rounded-full items-center justify-center text-slate-300 z-10 shadow-sm">
                      <ChevronRight size={16} />
                    </div>
                    <div className="text-xs font-semibold text-emerald-600 uppercase tracking-wider mb-3">Sold (YTD)</div>
                    <div className="text-3xl font-semibold text-emerald-900 mb-1">12</div>
                    <div className="text-sm text-emerald-700/70 mb-4">$6.8M</div>
                    <div className="flex items-center text-xs text-emerald-600/70 gap-1 mt-auto">
                      <CheckCircle2 size={16} className="mr-1" /> <span className="font-medium">Won</span>
                    </div>
                  </div>

                </div>
              </CardContent>
            </Card>
          </section>

          {/* 3. Carrier Performance */}
          <section>
            <div className="mb-4">
              <h2 className="text-lg font-medium text-slate-800">Carrier Performance</h2>
              <p className="text-sm text-slate-500">Win rates and volume by carrier</p>
            </div>
            <Card className="border-slate-200/60 shadow-sm">
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-slate-500 uppercase bg-slate-50/50 border-b border-slate-100">
                      <tr>
                        <th className="px-6 py-4 font-medium">Carrier</th>
                        <th className="px-6 py-4 font-medium text-right">Groups Won</th>
                        <th className="px-6 py-4 font-medium text-right">Premium Vol</th>
                        <th className="px-6 py-4 font-medium w-1/3">Hit Ratio</th>
                        <th className="px-6 py-4 font-medium text-center">Trend</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr className="bg-white hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-4 font-medium text-slate-900 flex items-center gap-3">
                          <div className="w-8 h-8 rounded bg-blue-100 flex items-center justify-center text-blue-700 font-bold text-xs">BC</div>
                          BlueCross
                        </td>
                        <td className="px-6 py-4 text-right">38</td>
                        <td className="px-6 py-4 text-right font-medium text-slate-900">$14.2M</td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <span className="text-emerald-600 font-medium w-10 text-right">72%</span>
                            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div className="h-full bg-emerald-500 rounded-full" style={{ width: '72%' }}></div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-center">
                          <TrendingUp size={16} className="mx-auto text-emerald-500" />
                        </td>
                      </tr>
                      <tr className="bg-white hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-4 font-medium text-slate-900 flex items-center gap-3">
                          <div className="w-8 h-8 rounded bg-red-100 flex items-center justify-center text-red-700 font-bold text-xs">AE</div>
                          Aetna
                        </td>
                        <td className="px-6 py-4 text-right">29</td>
                        <td className="px-6 py-4 text-right font-medium text-slate-900">$11.8M</td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <span className="text-slate-700 font-medium w-10 text-right">65%</span>
                            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div className="h-full bg-slate-400 rounded-full" style={{ width: '65%' }}></div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-center">
                          <Minus size={16} className="mx-auto text-slate-400" />
                        </td>
                      </tr>
                      <tr className="bg-white hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-4 font-medium text-slate-900 flex items-center gap-3">
                          <div className="w-8 h-8 rounded bg-green-100 flex items-center justify-center text-green-700 font-bold text-xs">CI</div>
                          Cigna
                        </td>
                        <td className="px-6 py-4 text-right">22</td>
                        <td className="px-6 py-4 text-right font-medium text-slate-900">$8.4M</td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <span className="text-amber-600 font-medium w-10 text-right">58%</span>
                            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div className="h-full bg-amber-400 rounded-full" style={{ width: '58%' }}></div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-center">
                          <TrendingDown size={16} className="mx-auto text-amber-500" />
                        </td>
                      </tr>
                      <tr className="bg-white hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-4 font-medium text-slate-900 flex items-center gap-3">
                          <div className="w-8 h-8 rounded bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-800 font-bold text-xs">UH</div>
                          UHC
                        </td>
                        <td className="px-6 py-4 text-right">18</td>
                        <td className="px-6 py-4 text-right font-medium text-slate-900">$6.2M</td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <span className="text-emerald-600 font-medium w-10 text-right">52%</span>
                            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div className="h-full bg-emerald-500 rounded-full" style={{ width: '52%' }}></div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-center">
                          <TrendingUp size={16} className="mx-auto text-emerald-500" />
                        </td>
                      </tr>
                      <tr className="bg-white hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-4 font-medium text-slate-900 flex items-center gap-3">
                          <div className="w-8 h-8 rounded bg-slate-100 flex items-center justify-center text-slate-700 font-bold text-xs">GU</div>
                          Guardian
                        </td>
                        <td className="px-6 py-4 text-right">15</td>
                        <td className="px-6 py-4 text-right font-medium text-slate-900">$4.1M</td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <span className="text-slate-700 font-medium w-10 text-right">48%</span>
                            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div className="h-full bg-slate-400 rounded-full" style={{ width: '48%' }}></div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-center">
                          <Minus size={16} className="mx-auto text-slate-400" />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </section>

          {/* 4. Attention Required */}
          <section>
            <div className="flex items-center gap-2 text-red-600 mb-1">
              <AlertCircle size={18} />
              <h2 className="text-lg font-medium text-slate-900">Attention Required</h2>
            </div>
            <p className="text-sm text-slate-500 mb-4">Prioritized items needing review</p>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card className="border-red-100 shadow-sm">
                <CardContent className="p-5">
                  <div className="flex gap-3 h-full">
                    <div className="w-2 h-2 rounded-full bg-red-500 mt-2 flex-shrink-0"></div>
                    <div className="flex flex-col">
                      <div className="text-sm font-medium text-slate-900 mb-1">Missing Commissions</div>
                      <div className="text-sm text-slate-500 mb-4">2 critical exceptions identified in current cycle.</div>
                      <Button variant="outline" size="sm" className="mt-auto self-start h-8 text-xs border-red-200 text-red-700 hover:bg-red-50">Resolve Exceptions</Button>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-amber-100 shadow-sm">
                <CardContent className="p-5">
                  <div className="flex gap-3 h-full">
                    <div className="w-2 h-2 rounded-full bg-amber-500 mt-2 flex-shrink-0"></div>
                    <div className="flex flex-col">
                      <div className="text-sm font-medium text-slate-900 mb-1">Upcoming Renewals</div>
                      <div className="text-sm text-slate-500 mb-4">3 groups renewing in next 14 days without proposal attached.</div>
                      <Button variant="outline" size="sm" className="mt-auto self-start h-8 text-xs border-amber-200 text-amber-700 hover:bg-amber-50">View Groups</Button>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-slate-200 shadow-sm">
                <CardContent className="p-5">
                  <div className="flex gap-3 h-full">
                    <div className="w-2 h-2 rounded-full bg-slate-400 mt-2 flex-shrink-0"></div>
                    <div className="flex flex-col">
                      <div className="text-sm font-medium text-slate-900 mb-1">Stale Data Feed</div>
                      <div className="text-sm text-slate-500">Carrier Connect AI is 3 days behind on sync.</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </section>

          {/* 5. Upcoming Renewals */}
          <section className="pb-12">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-medium text-slate-800">Next 30 Days Renewals</h2>
                <p className="text-sm text-slate-500">Upcoming renewals to prepare for</p>
              </div>
              <Badge variant="secondary" className="bg-slate-100 text-slate-600 hover:bg-slate-100">4 Renewals</Badge>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <RenewalCard 
                name="Acme Corp" 
                carrier="BlueCross" 
                date="Apr 28" 
                premium="$2.1M" 
                daysLeft={12}
              />
              <RenewalCard 
                name="TechStart Inc" 
                carrier="Aetna" 
                date="May 3" 
                premium="$890K" 
                daysLeft={17}
              />
              <RenewalCard 
                name="DataFlow LLC" 
                carrier="Cigna" 
                date="May 12" 
                premium="$1.4M" 
                daysLeft={26}
              />
              <RenewalCard 
                name="RetailMax" 
                carrier="Guardian" 
                date="May 18" 
                premium="$650K" 
                daysLeft={32}
              />
            </div>
          </section>

        </div>
      </main>
    </div>
  );
}

// Helper Components
function NavItem({ icon, label, active = false }: { icon: React.ReactNode, label: string, active?: boolean }) {
  return (
    <button 
      className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors ${
        active 
          ? 'bg-blue-50 text-blue-700 font-medium' 
          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
      }`}
    >
      <div className={`${active ? 'text-blue-600' : 'text-slate-400'}`}>
        {icon}
      </div>
      {label}
    </button>
  );
}

function RenewalCard({ name, carrier, date, premium, daysLeft }: { name: string, carrier: string, date: string, premium: string, daysLeft: number }) {
  const isUrgent = daysLeft <= 14;
  
  return (
    <Card className={`shadow-sm border-slate-200/60 transition-colors hover:bg-slate-50/50 ${isUrgent ? 'border-amber-200 bg-amber-50/10' : ''}`}>
      <CardContent className="p-5 flex flex-col h-full">
        <div className="flex justify-between items-start mb-3">
          <div className="font-medium text-slate-900">{name}</div>
          <Badge variant="outline" className={`text-xs px-2 py-0 h-5 font-medium ${
            isUrgent 
              ? 'bg-amber-50 text-amber-700 border-amber-200' 
              : 'bg-slate-50 text-slate-600 border-slate-200'
          }`}>
            {daysLeft} days
          </Badge>
        </div>
        
        <div className="space-y-2 mb-4">
          <div className="flex items-center text-sm text-slate-500">
            <Building size={14} className="mr-2 text-slate-400" />
            {carrier}
          </div>
          <div className="flex items-center text-sm text-slate-500">
            <Clock size={14} className="mr-2 text-slate-400" />
            Renews: {date}
          </div>
          <div className="flex items-center text-sm text-slate-500">
            <Activity size={14} className="mr-2 text-slate-400" />
            Prem: {premium}
          </div>
        </div>
        
        <Button variant="ghost" size="sm" className="w-full mt-auto h-8 text-xs text-blue-600 hover:text-blue-700 hover:bg-blue-50 justify-between group">
          View Details
          <ArrowRight size={14} className="opacity-0 group-hover:opacity-100 transition-opacity" />
        </Button>
      </CardContent>
    </Card>
  );
}
