import React, { useState, useEffect, useMemo } from 'react';
import { 
  TrendingUp, 
  Package, 
  Hammer, 
  Users, 
  ArrowUpRight, 
  ArrowDownRight,
  Clock,
  CheckCircle2,
  AlertCircle,
  Truck,
  Zap,
  MoreVertical,
  ExternalLink,
  ChevronRight,
  ArrowRight,
  Filter,
  Plus,
  Receipt,
  Edit,
  UserPlus,
  Box,
  LayoutGrid,
  Loader2
} from 'lucide-react';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  LineChart,
  Line,
  PieChart,
  Pie
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { 
  startOfDay, 
  subDays, 
  startOfWeek, 
  subWeeks, 
  startOfMonth, 
  subMonths, 
  isWithinInterval, 
  endOfDay,
  endOfWeek,
  endOfMonth,
  format
} from 'date-fns';

// Services
import { salesService, type Transaction } from '../services/salesService';
import { jobService, type Job } from '../services/jobService';
import { inventoryService, type Product } from '../services/inventoryService';
import { staffService, type Attendance, type Staff } from '../services/staffService';

function cn(...inputs: any[]) {
  return inputs.filter(Boolean).join(' ');
}

const StatCard = ({ title, value, icon: Icon, trend, trendValue, color, chartColor, data }: any) => (
  <div className="navy-panel p-6 rounded-3xl relative overflow-hidden group hover:border-brand-gold/40 hover:bg-white/[0.03] transition-all cursor-pointer">
    <div className="flex justify-between items-start mb-4 relative z-10">
      <div className={cn("p-3 rounded-2xl bg-white/5", color)}>
        <Icon className="w-5 h-5" />
      </div>
      {trendValue !== undefined && (
        <div className={`flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/5 text-[10px] font-black uppercase tracking-widest ${trend === 'up' ? 'text-emerald-400' : 'text-rose-400'}`}>
          {trend === 'up' ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
          {trendValue}%
        </div>
      )}
    </div>
    
    <div className="relative z-10">
      <h3 className="text-white/30 text-[10px] uppercase tracking-[0.2em] font-black mb-1">{title}</h3>
      <p className="text-3xl font-black text-white tracking-tighter mb-4">{value}</p>
    </div>

    <div className="h-16 w-full -mb-2 -mx-2 pointer-events-none opacity-50 overflow-hidden">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data || []}>
          <Area 
            type="monotone" 
            dataKey="value" 
            stroke={chartColor} 
            strokeWidth={2} 
            fill={`url(#gradient-${title.replace(/\s+/g, '')})`} 
            fillOpacity={0.4} 
          />
          <defs>
            <linearGradient id={`gradient-${title.replace(/\s+/g, '')}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={chartColor} stopOpacity={0.3}/>
              <stop offset="95%" stopColor={chartColor} stopOpacity={0}/>
            </linearGradient>
          </defs>
        </AreaChart>
      </ResponsiveContainer>
    </div>
  </div>
);

export const Dashboard = ({ onNavigate }: { onNavigate?: (page: any, action?: string) => void }) => {
  const [filter, setFilter] = useState<'Today' | 'Week' | 'Month'>('Month');
  
  // Real Data States
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubSales = salesService.subscribeToTransactions(setTransactions);
    const unsubJobs = jobService.subscribeToJobs(setJobs);
    const unsubProducts = inventoryService.subscribeToProducts(setProducts);
    const unsubAttendance = staffService.subscribeToTodayAttendance(setAttendance);
    const unsubStaff = staffService.subscribeToStaff(setStaff);

    // Initial loading state handle
    const timer = setTimeout(() => setLoading(false), 800);
    
    return () => {
      unsubSales();
      unsubJobs();
      unsubProducts();
      unsubAttendance();
      unsubStaff();
      clearTimeout(timer);
    };
  }, []);

  const ranges = useMemo(() => {
    const now = new Date();
    let currentStart, prevStart, prevEnd;

    if (filter === 'Today') {
      currentStart = startOfDay(now);
      prevStart = startOfDay(subDays(now, 1));
      prevEnd = endOfDay(subDays(now, 1));
    } else if (filter === 'Week') {
      currentStart = startOfWeek(now);
      prevStart = startOfWeek(subWeeks(now, 1));
      prevEnd = endOfWeek(subWeeks(now, 1));
    } else {
      currentStart = startOfMonth(now);
      prevStart = startOfMonth(subMonths(now, 1));
      prevEnd = endOfMonth(subMonths(now, 1));
    }
    return { currentStart, prevStart, prevEnd };
  }, [filter]);

  // Calculations
  const metrics = useMemo(() => {
    const activeTransactions = transactions.filter(t => t.status !== 'Draft' && (t.type === 'Tax Invoice' || t.type === 'Proforma Invoice'));
    
    const currentRevenue = activeTransactions
      .filter(t => t.createdAt?.toDate && isWithinInterval(t.createdAt.toDate(), { start: ranges.currentStart, end: new Date() }))
      .reduce((sum, t) => sum + (t.totalAmount || 0), 0);

    const prevRevenue = activeTransactions
      .filter(t => t.createdAt?.toDate && isWithinInterval(t.createdAt.toDate(), { start: ranges.prevStart, end: ranges.prevEnd }))
      .reduce((sum, t) => sum + (t.totalAmount || 0), 0);

    const activeJobs = jobs.filter(j => j.status !== 'Completed' && j.status !== 'Dispatched' && j.status !== 'Cancelled');
    const prevActiveJobsCount = jobs.filter(j => 
       j.status !== 'Completed' && j.status !== 'Dispatched' && j.status !== 'Cancelled' &&
       j.createdAt?.toDate && isWithinInterval(j.createdAt.toDate(), { start: ranges.prevStart, end: ranges.prevEnd })
    ).length;

    const lowStockCount = products.filter(p => p.stockLevel <= (p.lowStockThreshold || 10)).length;
    
    // Efficiency: (Completed / Total) * 100
    const completedInPeriod = jobs.filter(j => j.status === 'Completed' && j.createdAt?.toDate && isWithinInterval(j.createdAt.toDate(), { start: ranges.currentStart, end: new Date() })).length;
    const totalActiveInPeriod = jobs.filter(j => j.status !== 'Cancelled' && j.createdAt?.toDate && isWithinInterval(j.createdAt.toDate(), { start: ranges.currentStart, end: new Date() })).length;
    const efficiency = totalActiveInPeriod > 0 ? (completedInPeriod / totalActiveInPeriod) * 100 : 100;

    const presentToday = attendance.filter(a => a.status === 'Present' || a.status === 'Late' || a.status === 'Half Day' || a.status === 'On Break').length;
    const totalStaffCount = staff.filter(s => s.active).length;

    const ordersToday = jobs.filter(j => j.createdAt?.toDate && isWithinInterval(j.createdAt.toDate(), { start: startOfDay(new Date()), end: new Date() })).length;
    const dispatchToday = jobs.filter(j => j.status === 'Dispatched' && j.createdAt?.toDate && isWithinInterval(j.createdAt.toDate(), { start: startOfDay(new Date()), end: new Date() })).length;
    
    const delayedJobs = jobs.filter(j => j.status !== 'Completed' && j.status !== 'Dispatched' && j.deadline && new Date(j.deadline) < new Date());

    return {
      revenue: currentRevenue,
      prevRevenue,
      activeProjects: activeJobs.length,
      prevActiveProjects: prevActiveJobsCount,
      lowStock: lowStockCount,
      efficiency: efficiency.toFixed(1),
      presentToday,
      totalStaff: totalStaffCount,
      ordersToday,
      dispatchToday,
      delayedJobsCount: delayedJobs.length,
      delayedJobs
    };
  }, [transactions, jobs, products, attendance, staff, ranges]);

  const trendCalc = (curr: number, prev: number) => {
    if (prev === 0) return curr > 0 ? 100 : 0;
    return (((curr - prev) / prev) * 100).toFixed(1);
  };

  const revenueBreakdown = useMemo(() => {
    const cats: Record<string, number> = {
      'Signage': 0,
      'Printing': 0,
      'Branding': 0,
      'Infrastructure': 0
    };
    
    transactions.filter(t => t.status !== 'Draft').forEach(t => {
      // Simple heuristic for breakdown in this demo
      if (t.totalAmount > 100000) cats['Signage'] += t.totalAmount;
      else if (t.totalAmount > 50000) cats['Branding'] += t.totalAmount;
      else cats['Printing'] += t.totalAmount;
    });

    return Object.entries(cats).map(([name, value], i) => ({
      name,
      value,
      color: ['#d4af37', '#3b82f6', '#10b981', '#f59e0b'][i]
    }));
  }, [transactions]);

  const insights = useMemo(() => {
    const topJobs = [...jobs]
      .filter(j => j.status !== 'Cancelled')
      .sort((a, b) => (b.value || 0) - (a.value || 0))
      .slice(0, 3);
    
    if (topJobs.length === 0) return "Global focus remains on operational efficiency & throughput.";
    
    const revGrow = Number(trendCalc(metrics.revenue, metrics.prevRevenue));
    const leadVerb = revGrow >= 0 ? 'increased' : 'stabilized';
    return `Revenue ${leadVerb} ${revGrow > 0 ? `by ${revGrow}%` : ''} driven by ${topJobs.length} primary projects including "${topJobs[0].title}".`;
  }, [jobs, metrics]);

  if (loading) {
    return (
      <div className="h-full w-full flex items-center justify-center">
        <Loader2 className="w-12 h-12 text-brand-gold animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-12">
      {/* Top Bar / Global Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-sm font-black text-white/20 uppercase tracking-[0.4em]">Operational Overview</h1>
          <p className="text-xs text-brand-gold font-bold uppercase tracking-widest mt-1 italic group flex items-center gap-2">
            <Zap className="w-3 h-3 animate-pulse" />
            "{insights}"
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          <div className="bg-white/5 p-1 rounded-2xl border border-white/5 flex gap-1">
            {['Today', 'Week', 'Month'].map(f => (
              <button 
                key={f}
                onClick={() => setFilter(f as any)}
                className={cn(
                  "px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all",
                  filter === f ? "bg-brand-gold text-brand-navy-dark shadow-lg" : "text-white/40 hover:text-white"
                )}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Powerful Top KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard 
          title="Revenue (GST Inc.)" 
          value={`₹${metrics.revenue.toLocaleString()}`} 
          icon={TrendingUp} 
          trend={Number(trendCalc(metrics.revenue, metrics.prevRevenue)) >= 0 ? 'up' : 'down'}
          trendValue={trendCalc(metrics.revenue, metrics.prevRevenue)} 
          color="text-brand-gold"
          chartColor="#d4af37"
        />
        <StatCard 
          title="Active Projects" 
          value={metrics.activeProjects} 
          icon={Hammer} 
          trend={metrics.activeProjects >= metrics.prevActiveProjects ? 'up' : 'down'}
          trendValue={trendCalc(metrics.activeProjects, metrics.prevActiveProjects)} 
          color="text-blue-400"
          chartColor="#3b82f6"
        />
        <StatCard 
          title="Low Stock Warning" 
          value={`${metrics.lowStock} Items`} 
          icon={Package} 
          trend="none" 
          color="text-rose-400"
          chartColor="#f43f5e"
        />
        <StatCard 
          title="Net Efficiency" 
          value={`${metrics.efficiency}%`} 
          icon={Zap} 
          color="text-emerald-400"
          chartColor="#10b981"
        />
      </div>

      {/* Today Overview Strip */}
      <div className="bg-white/2 border-y border-white/5 py-6 backdrop-blur-sm -mx-8 px-8">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-8">
          {[
            { label: 'Staff Present', value: `${metrics.presentToday} / ${metrics.totalStaff}`, icon: Users, color: 'text-emerald-400', progress: (metrics.presentToday / (metrics.totalStaff || 1)) * 100 },
            { label: 'Orders Today', value: metrics.ordersToday, icon: Box, color: 'text-brand-gold', progress: Math.min(metrics.ordersToday * 10, 100) },
            { label: 'Dispatch Today', value: metrics.dispatchToday, icon: Truck, color: 'text-blue-400', progress: 40 },
            { label: 'Delayed Jobs', value: metrics.delayedJobsCount, icon: AlertCircle, color: 'text-rose-400', progress: metrics.delayedJobsCount > 0 ? 100 : 0 },
          ].map((item, i) => (
            <div key={i} className="flex items-center gap-4 group cursor-help">
              <div className={cn("p-2 rounded-xl bg-white/5", item.color)}>
                <item.icon className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[9px] font-black text-white/30 uppercase tracking-[0.2em] mb-0.5">{item.label}</p>
                <div className="flex items-center gap-3">
                  <span className="text-lg font-black text-white tracking-tighter">{item.value}</span>
                  <div className="w-16 h-1 bg-white/5 rounded-full overflow-hidden">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${item.progress}%` }}
                      className={cn("h-full rounded-full", item.color.replace('text-', 'bg-'))}
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Project Pipeline Overhaul */}
        <div className="lg:col-span-3 navy-panel rounded-[2.5rem] border border-white/5 flex flex-col overflow-hidden">
          <div className="p-8 border-b border-white/5 flex items-center justify-between">
            <div>
              <h3 className="text-xl font-black text-white uppercase tracking-tighter">Strategic Project Pipeline</h3>
              <p className="text-[10px] text-white/20 uppercase tracking-[0.2em] font-black mt-1">Full production lifecycle control</p>
            </div>
            <div className="flex gap-3">
              <button className="px-6 py-2.5 gold-gradient text-brand-navy-dark font-black rounded-2xl text-[10px] uppercase tracking-widest shadow-xl hover:translate-y-[-2px] transition-all flex items-center gap-2">
                <Plus className="w-4 h-4" />
                Initiate New Job
              </button>
            </div>
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-[9px] uppercase text-white/20 border-b border-white/5">
                <tr>
                   <th className="px-8 py-5 font-black tracking-widest">Designation</th>
                   <th className="px-8 py-5 font-black tracking-widest">Client</th>
                   <th className="px-8 py-5 font-black tracking-widest">Live Progress</th>
                   <th className="px-8 py-5 font-black tracking-widest">Deadline</th>
                   <th className="px-8 py-5 font-black tracking-widest text-right">Value</th>
                   <th className="px-8 py-5 font-black tracking-widest text-right font-mono">Actions</th>
                </tr>
              </thead>
              <tbody className="text-sm">
                {jobs.slice(0, 5).map((job, i) => (
                  <tr key={i} className="border-b border-white/5 hover:bg-white/[0.02] transition-all group">
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-4">
                        <div>
                          <p className="font-black text-white uppercase tracking-tight group-hover:text-brand-gold transition-colors">{job.title}</p>
                          <p className="text-[9px] text-white/30 uppercase font-bold tracking-widest">{job.status}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-6 font-bold text-white/60 uppercase text-xs">{job.clientName}</td>
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-4">
                        <div className="flex-1 h-1.5 bg-white/5 rounded-full overflow-hidden min-w-[80px]">
                          <motion.div 
                            initial={{ width: 0 }}
                            animate={{ width: `${job.progress || 0}%` }}
                            className={cn(
                              "h-full rounded-full transition-all duration-1000",
                              job.progress === 100 ? 'bg-emerald-500' : 'bg-brand-gold'
                            )}
                          />
                        </div>
                        <span className="text-[10px] font-mono font-black text-white/40">{job.progress || 0}%</span>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <span className={cn(
                        "text-[10px] font-black uppercase tracking-widest flex items-center gap-2",
                        job.deadline && new Date(job.deadline) < new Date() ? 'text-rose-400' : 'text-slate-500'
                      )}>
                        {job.deadline && new Date(job.deadline) < new Date() && <AlertCircle className="w-3 h-3" />}
                        {job.deadline || 'No Deadline'}
                      </span>
                    </td>
                    <td className="px-8 py-6 text-right font-mono font-black text-white">
                       ₹{(job.value || 0).toLocaleString()}
                    </td>
                    <td className="px-8 py-6 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button 
                          onClick={() => onNavigate?.('jobs')}
                          className="p-1.5 hover:bg-brand-gold/10 rounded-lg text-white/20 hover:text-brand-gold transition-all"
                          title="Open Job File"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                        <button 
                          onClick={() => jobService.updateJob(job.id, { status: 'Completed', progress: 100 })}
                          className="p-1.5 hover:bg-emerald-500/10 rounded-lg text-white/20 hover:text-emerald-400 transition-all"
                          title="Mark Complete"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Attention Needed / Alerts Section */}
        <div className="space-y-6">
          <div className="navy-panel p-8 rounded-[2.5rem] border border-rose-500/20 bg-rose-500/5 relative overflow-hidden group">
             <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:rotate-12 transition-transform">
               <AlertCircle className="w-12 h-12 text-rose-500" />
             </div>
             <h3 className="text-[10px] font-black uppercase text-rose-400 tracking-[0.2em] mb-4 flex items-center gap-2">
               <AlertCircle className="w-3 h-3" />
               Critical Alerts
             </h3>
             <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-1 h-1 rounded-full bg-rose-500" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-rose-400">{metrics.delayedJobsCount} delayed jobs detected</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-1 h-1 rounded-full bg-orange-400" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-orange-400">{metrics.lowStock} items below threshold</span>
                  </div>
                  {metrics.totalStaff - metrics.presentToday > 3 && (
                    <div className="flex items-center gap-3">
                      <div className="w-1 h-1 rounded-full bg-rose-500" />
                      <span className="text-[10px] font-black uppercase tracking-widest text-rose-400">High staff absence today</span>
                    </div>
                  )}
             </div>
          </div>

          {/* Material Stock Alerts */}
          <div className="navy-panel p-6 rounded-[2.5rem] border border-white/5 space-y-4">
             <div className="flex items-center justify-between">
                <h3 className="text-[10px] font-black uppercase text-brand-gold tracking-[0.2em]">Material Alerts</h3>
                <Box className="w-3 h-3 text-brand-gold/40" />
             </div>
             <div className="space-y-3">
                {products.filter(p => p.stockLevel <= (p.lowStockThreshold || 0)).slice(0, 3).map((p, i) => (
                  <div key={i} className="flex items-center justify-between p-3 bg-white/2 rounded-2xl border border-white/5 group hover:border-brand-gold/20 transition-all">
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "w-8 h-8 rounded-lg flex items-center justify-center",
                        p.stockLevel === 0 ? "bg-rose-500/10" : "bg-orange-500/10"
                      )}>
                        <Package className={cn("w-4 h-4", p.stockLevel === 0 ? "text-rose-400" : "text-orange-400")} />
                      </div>
                      <div>
                        <p className="text-[10px] font-black text-white uppercase tracking-tight">{p.name}</p>
                        <p className={cn(
                          "text-[8px] uppercase font-bold tracking-widest",
                          p.stockLevel === 0 ? "text-rose-400" : "text-white/30"
                        )}>
                          {p.stockLevel === 0 ? 'Out of Stock' : `${p.stockLevel} ${p.unit} left`}
                        </p>
                      </div>
                    </div>
                    <button 
                      onClick={() => onNavigate?.('inventory', 'add')} 
                      className="px-3 py-1.5 bg-brand-gold/10 text-brand-gold rounded-lg text-[8px] font-black uppercase tracking-widest hover:bg-brand-gold hover:text-brand-navy-dark transition-all"
                    >
                      Reorder
                    </button>
                  </div>
                ))}
                {products.filter(p => p.stockLevel <= (p.lowStockThreshold || 0)).length === 0 && (
                  <div className="py-8 flex flex-col items-center justify-center opacity-20">
                    <CheckCircle2 className="w-8 h-8 mb-2" />
                    <p className="text-[8px] font-black uppercase tracking-widest">Inventory Optimized</p>
                  </div>
                )}
             </div>
          </div>

          {/* Quick Actions Panel */}
          <div className="navy-panel p-8 rounded-[2.5rem] border border-white/5 space-y-6">
            <h3 className="text-[10px] font-black uppercase text-brand-gold/60 tracking-[0.2em]">Quick Console</h3>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'New Job', icon: Hammer, color: 'hover:bg-brand-gold/20 hover:text-brand-gold', page: 'jobs', action: 'add' },
                { label: 'Invoice', icon: Receipt, color: 'hover:bg-blue-500/20 hover:text-blue-400', page: 'sales', action: 'add' },
                { label: 'Add Staff', icon: UserPlus, color: 'hover:bg-emerald-500/20 hover:text-emerald-400', page: 'staff', action: 'add' },
                { label: 'Inventory', icon: Package, color: 'hover:bg-purple-500/20 hover:text-purple-400', page: 'inventory', action: 'add' },
              ].map((btn, i) => (
                <button 
                  key={i} 
                  onClick={() => onNavigate?.(btn.page, btn.action)}
                  className={cn("flex flex-col items-center justify-center p-5 rounded-2xl bg-white/5 border border-white/5 transition-all gap-2 group", btn.color)}
                >
                   <btn.icon className="w-5 h-5 group-hover:scale-110 transition-transform" />
                   <span className="text-[8px] font-black uppercase tracking-widest">{btn.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Revenue Breakdown Chart */}
        <div className="navy-panel p-8 rounded-[2.5rem] border border-white/5">
          <div className="flex items-center justify-between mb-8">
             <div>
               <h3 className="text-xl font-black text-white uppercase tracking-tighter">Segment Analysis</h3>
             </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={revenueBreakdown}
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={8}
                  dataKey="value"
                >
                  {revenueBreakdown.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} stroke="none" />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ backgroundColor: '#020C1B', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px' }}
                  itemStyle={{ fontSize: '10px', fontWeight: '900', textTransform: 'uppercase' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-4 mt-4">
             {revenueBreakdown.map((item, i) => (
               <div key={i} className="flex items-center gap-3">
                 <div className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
                 <div>
                   <p className="text-[8px] font-black text-white/40 uppercase tracking-widest">{item.name}</p>
                   <p className="text-xs font-black text-white tracking-widest">₹{(item.value/1000).toFixed(0)}K</p>
                 </div>
               </div>
             ))}
          </div>
        </div>

        {/* Live Activity Feed */}
        <div className="navy-panel p-8 rounded-[2.5rem] border border-white/5 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-8">
             <div className="w-4 h-4 rounded-full bg-emerald-500/20 flex items-center justify-center">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
             </div>
          </div>
          <h3 className="text-xl font-black text-white uppercase tracking-tighter mb-8">Pulse Feed</h3>
          <div className="space-y-6 relative ml-4 border-l border-white/5 pl-8">
             {jobs.slice(0, 4).map((job, i) => (
               <div key={i} className="relative group scroll-m-2">
                 <div className={cn("absolute -left-[45px] top-0 w-8 h-8 rounded-xl bg-brand-navy border border-white/5 flex items-center justify-center transition-all group-hover:scale-110 group-hover:border-brand-gold/30", job.status === 'Completed' ? 'text-emerald-400' : 'text-blue-400')}>
                   <Hammer className="w-4 h-4" />
                 </div>
                 <div>
                    <p className="text-[10px] font-black uppercase tracking-widest leading-loose">
                      <span className="text-white">{job.title}</span>{' '}
                      <span className="text-white/40 font-bold">reached status</span>{' '}
                      <span className="font-black text-brand-gold">{job.status}</span>
                    </p>
                 </div>
               </div>
             ))}
          </div>
        </div>

        <div className="space-y-6">
           {/* Inventory Alerts Upgraded */}
           <div className="navy-panel p-8 rounded-[2.5rem] border border-white/5">
             <div className="flex items-center justify-between mb-8">
               <h3 className="text-[10px] font-black uppercase text-brand-gold tracking-[0.2em]">Material Alerts</h3>
               <span className="px-2 py-0.5 bg-rose-500/10 text-rose-400 rounded-full text-[8px] font-black uppercase tracking-widest">{metrics.lowStock} Critical</span>
             </div>
             <div className="space-y-4">
                {products.filter(p => p.stockLevel <= (p.lowStockThreshold || 10)).slice(0, 2).map((item, i) => (
                  <div key={i} className="bg-white/2 border border-white/5 p-5 rounded-3xl group hover:border-brand-gold/20 transition-all">
                     <div className="flex justify-between items-start mb-2">
                        <span className="text-xs font-black text-white uppercase tracking-widest">{item.name}</span>
                        <span className="text-[8px] font-black uppercase px-2 rounded-lg bg-rose-500/10 text-rose-400">{item.stockLevel} {item.unit}</span>
                     </div>
                     <button className="w-full py-3 bg-white/5 border border-white/10 rounded-xl text-[8px] font-black uppercase tracking-widest group-hover:bg-brand-gold group-hover:text-brand-navy-dark transition-all">Reorder Now</button>
                  </div>
                ))}
             </div>
           </div>
        </div>
      </div>
    </div>
  );
};
