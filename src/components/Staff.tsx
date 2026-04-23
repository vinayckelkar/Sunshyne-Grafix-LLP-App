import React, { useState, useEffect, useMemo } from 'react';
import { 
  TrendingUp,
  TrendingDown,
  Users, 
  Clock, 
  MapPin, 
  CheckCircle2, 
  XCircle, 
  Calendar as CalendarIcon,
  Search,
  ArrowRight,
  ShieldCheck,
  UserCheck,
  Plus,
  Navigation,
  History,
  FileSpreadsheet,
  Coffee,
  LogOut,
  Map as MapIcon,
  Filter,
  ArrowUpRight,
  Loader2,
  ChevronRight,
  AlertCircle,
  MoreVertical,
  Activity,
  UserPlus,
  Settings,
  Trash2,
  Edit3,
  Map as MapViewIcon,
  CalendarRange,
  Palmtree,
  Check,
  X,
  Camera,
  Star,
  Phone,
  Mail,
  Zap,
  Navigation2,
  Layout,
  User,
  TrendingUp as TrendingUpIcon
} from 'lucide-react';
import { staffService, type Staff as StaffType, type Attendance, type Shift, type Leave, type AttendanceLog } from '../services/staffService';
import { Timestamp } from 'firebase/firestore';
import { StaffMap } from './StaffMap';
import { useAuth } from '../contexts/AuthContext';
import { motion, AnimatePresence } from 'motion/react';
import { format, differenceInMinutes, startOfDay, endOfDay, eachDayOfInterval, startOfMonth, endOfMonth, isSameDay } from 'date-fns';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import Calendar from 'react-calendar';
import 'react-calendar/dist/Calendar.css';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  LineChart, 
  Line,
  Cell,
  PieChart,
  Pie
} from 'recharts';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Time conversion helpers
const timestampToTime = (ts: any) => {
  if (!ts) return '';
  if (ts instanceof Timestamp) return format(ts.toDate(), 'HH:mm');
  if (ts instanceof Date) return format(ts, 'HH:mm');
  return '';
};

const timeToTimestamp = (timeStr: string, dateStr: string) => {
  if (!timeStr) return null;
  const [hours, minutes] = timeStr.split(':').map(Number);
  const date = new Date(dateStr);
  date.setHours(hours, minutes, 0, 0);
  return Timestamp.fromDate(date);
};

// Distance helper for Geofencing
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3; // meters
  const q1 = lat1 * Math.PI/180;
  const q2 = lat2 * Math.PI/180;
  const dq = (lat2-lat1) * Math.PI/180;
  const dl = (lon2-lon1) * Math.PI/180;
  const a = Math.sin(dq/2) * Math.sin(dq/2) +
          Math.cos(q1) * Math.cos(q2) *
          Math.sin(dl/2) * Math.sin(dl/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

export const Staff = ({ initialAction, onActionHandled }: { initialAction?: string | null, onActionHandled?: () => void }) => {
  const { user, isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState<'roster' | 'directory' | 'shifts' | 'reports' | 'leaves' | 'logs'>('roster');
  const [staff, setStaff] = useState<StaffType[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [leaves, setLeaves] = useState<Leave[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStaff, setSelectedStaff] = useState<StaffType | null>(null);
  const [showDrawer, setShowDrawer] = useState(false);
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);

  useEffect(() => {
    if (initialAction === 'add') {
      setIsStaffModalOpen(true);
      onActionHandled?.();
    }
  }, [initialAction, onActionHandled]);
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [staffHistory, setStaffHistory] = useState<Attendance[]>([]);
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [attendanceLogs, setAttendanceLogs] = useState<AttendanceLog[]>([]);
  const [todayAllLogs, setTodayAllLogs] = useState<AttendanceLog[]>([]);
  const [allAttendanceLogs, setAllAttendanceLogs] = useState<AttendanceLog[]>([]);
  const [trackingMode, setTrackingMode] = useState<'standard' | 'high'>('standard');
  const [staffToDelete, setStaffToDelete] = useState<StaffType | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<StaffType | null>(null);
  const [selectedAttendance, setSelectedAttendance] = useState<Attendance | null>(null);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [locationPings, setLocationPings] = useState<any[]>([]);
  const [calendarDate, setCalendarDate] = useState(new Date());

  // Form States
  const [newStaff, setNewStaff] = useState<Partial<StaffType>>({ name: '', role: '', active: true });
  const [newShift, setNewShift] = useState<Partial<Shift>>({ 
    name: '', 
    startTime: '09:00', 
    endTime: '18:00', 
    graceTime: 15, 
    halfDayThreshold: 4, 
    radius: 200,
    location: { lat: 19.113096, lng: 72.848547 }
  });
  const [newLeave, setNewLeave] = useState<Partial<Leave>>({
    staffId: '',
    startDate: format(new Date(), 'yyyy-MM-dd'),
    endDate: format(new Date(), 'yyyy-MM-dd'),
    reason: '',
    status: 'Pending'
  });

  const currentUserStaff = useMemo(() => {
    return staff.find(s => s.email === user?.email);
  }, [staff, user]);

  const selectedDayDetails = useMemo(() => {
    if (!calendarDate || !staffHistory.length) return null;
    const dateStr = format(calendarDate, 'yyyy-MM-dd');
    return staffHistory.find(h => h.date === dateStr);
  }, [calendarDate, staffHistory]);

  const activeSession = useMemo(() => {
    if (!currentUserStaff) return null;
    return attendanceLogs.find(log => !log.punchOut);
  }, [attendanceLogs, currentUserStaff]);

  const currentActiveAttendance = useMemo(() => {
    if (!currentUserStaff) return null;
    return attendance.find(a => a.staffId === currentUserStaff.id && !a.checkOut);
  }, [attendance, currentUserStaff]);

  // Live Tracking Logic
  useEffect(() => {
    if (!currentActiveAttendance) return;

    const intervalTime = trackingMode === 'high' ? 60000 : 300000;
    
    // Initial ping
    const initialPing = async () => {
      try {
        const pos = await new Promise<GeolocationPosition>((res, rej) => 
          navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: trackingMode === 'high' })
        );
        await staffService.updateLiveLocation(currentActiveAttendance.id, {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude
        });
      } catch (err) {
        console.warn('Initial tracking ping failed', err);
      }
    };
    initialPing();

    const tracker = setInterval(async () => {
      try {
        const pos = await new Promise<GeolocationPosition>((res, rej) => 
          navigator.geolocation.getCurrentPosition(res, rej, { 
            enableHighAccuracy: trackingMode === 'high',
            timeout: 10000 
          })
        );
        
        await staffService.updateLiveLocation(currentActiveAttendance.id, {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude
        });
      } catch (err) {
        console.warn('Location tracking interval ping failed', err);
      }
    }, intervalTime);

    return () => clearInterval(tracker);
  }, [currentActiveAttendance?.id, trackingMode]);

  const drawerEvents = useMemo(() => {
    if (!selectedStaff) return [];
    const rec = attendance.find(a => a.staffId === selectedStaff.id);
    const events: any[] = [];
    if (rec?.checkIn) events.push({ time: format(rec.checkIn.toDate(), 'hh:mm a'), label: 'Checked In', icon: CheckCircle2, color: 'text-emerald-400' });
    rec?.breaks.forEach((b: any, i: number) => {
      if (b.start) events.push({ time: format(b.start.toDate(), 'hh:mm a'), label: `Break ${i+1} Start`, icon: Coffee, color: 'text-blue-400' });
      if (b.end) events.push({ time: format(b.end.toDate(), 'hh:mm a'), label: `Break ${i+1} End`, icon: UserCheck, color: 'text-emerald-400' });
    });
    if (rec?.checkOut) events.push({ time: format(rec.checkOut.toDate(), 'hh:mm a'), label: 'Checked Out', icon: LogOut, color: 'text-rose-400' });
    
    return events.length > 0 ? events : [{ time: '--:--', label: 'No Activity Recorded', icon: Activity, color: 'text-slate-500' }];
  }, [attendance, selectedStaff]);

  useEffect(() => {
    const unsubStaff = staffService.subscribeToStaff(setStaff);
    const unsubAtt = staffService.subscribeToTodayAttendance(setAttendance);
    const unsubShifts = staffService.subscribeToShifts(setShifts);
    const unsubLeaves = staffService.subscribeToLeaves(setLeaves);
    const unsubTodayLogs = staffService.subscribeToTodayAttendanceLogs(setTodayAllLogs);
    const unsubAllLogs = staffService.subscribeToAllAttendanceLogs(setAllAttendanceLogs);
    setLoading(false);

    return () => {
      unsubStaff();
      unsubAtt();
      unsubShifts();
      unsubLeaves();
      unsubTodayLogs();
      unsubAllLogs();
    };
  }, []);

  useEffect(() => {
    if (selectedStaff) {
      staffService.getAttendanceHistory(selectedStaff.id).then(setStaffHistory);
      // Fetch detailed session logs for the currently focused calendar date
      const dateStr = format(calendarDate, 'yyyy-MM-dd');
      staffService.getAttendanceLogs(selectedStaff.id, dateStr).then(setAttendanceLogs);
    }
  }, [selectedStaff, calendarDate]);

  const todayStats = useMemo(() => {
    const total = staff.length;
    
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const onLeaveIds = leaves
      .filter(l => l.status === 'Approved' && todayStr >= l.startDate && todayStr <= l.endDate)
      .map(l => l.staffId);

    const present = attendance.filter(a => a.status === 'Present' || a.status === 'Late' || a.status === 'On Break').length;
    const late = attendance.filter(a => a.status === 'Late').length;
    const halfDay = attendance.filter(a => a.status === 'Half Day').length;
    const onBreak = attendance.filter(a => a.status === 'On Break').length;
    const onLeave = onLeaveIds.length;
    
    // Calculate Absentees
    const now = new Date();
    const absents = staff.filter(member => {
      if (onLeaveIds.includes(member.id)) return false;
      const hasRecord = attendance.find(a => a.staffId === member.id);
      if (hasRecord) return false;
      
      const shift = shifts.find(s => s.id === member.shiftId);
      if (!shift) return false;
      
      const [sHour, sMin] = shift.startTime.split(':').map(Number);
      const cutoff = new Date();
      cutoff.setHours(sHour + 2, sMin, 0, 0); // 2 hour cutoff for marking absent
      return now > cutoff;
    }).length;

    return { total, present, late, onBreak, absents, halfDay, onLeave };
  }, [staff, attendance, shifts, leaves]);

  const exportToExcel = () => {
    try {
      const data = staff.map(member => {
        const todayRecord = attendance.find(a => a.staffId === member.id);
        const getFormatDate = (ts: any) => {
          if (!ts) return '--';
          const d = ts.toDate ? ts.toDate() : (ts.seconds ? new Date(ts.seconds * 1000) : new Date(ts));
          return format(d, 'hh:mm a');
        };

        return {
          Name: member.name,
          Designation: member.role,
          Status: todayRecord?.status || 'Absent',
          'Check-In': getFormatDate(todayRecord?.checkIn),
          'Check-Out': getFormatDate(todayRecord?.checkOut),
          'Working Hours': todayRecord?.totalWorkingHours?.toFixed(2) || '0',
          Date: format(new Date(), 'yyyy-MM-dd')
        };
      });

      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Attendance");
      XLSX.writeFile(wb, `Personnel_Audit_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
    } catch (err) {
      console.error('Excel Export Failed:', err);
    }
  };

  const exportToPDF = () => {
    try {
      const doc = new jsPDF();
      doc.text(`Sunshyne Grafix Attendance Audit - ${format(new Date(), 'PPP')}`, 14, 15);
      
      const tableData = staff.map(member => {
        const todayRecord = attendance.find(a => a.staffId === member.id);
        const getFormatDate = (ts: any) => {
          if (!ts) return '--';
          const d = ts.toDate ? ts.toDate() : (ts.seconds ? new Date(ts.seconds * 1000) : new Date(ts));
          return format(d, 'hh:mm a');
        };

        return [
          member.name,
          member.role,
          todayRecord?.status || 'Absent',
          getFormatDate(todayRecord?.checkIn),
          getFormatDate(todayRecord?.checkOut)
        ];
      });

      autoTable(doc, {
        head: [['Personnel', 'Designation', 'Duty Status', 'Punch In', 'Punch Out']],
        body: tableData,
        startY: 20,
        styles: { fontSize: 8 },
        headStyles: { fillColor: [212, 175, 55] }
      });

      doc.save(`Attendance_Report_${format(new Date(), 'yyyy-MM-dd')}.pdf`);
    } catch (err) {
      console.error('PDF Export Failed:', err);
    }
  };

  const reportsData = useMemo(() => {
    const trends = [
      { day: 'Mon', count: 12 }, { day: 'Tue', count: 15 }, { day: 'Wed', count: 14 },
      { day: 'Thu', count: 18 }, { day: 'Fri', count: 16 }, { day: 'Sat', count: 8 }, { day: 'Sun', count: 5 },
    ];

    const distribution = [
      { name: 'Present', value: todayStats.present, fill: '#10b981' },
      { name: 'Late', value: todayStats.late, fill: '#f59e0b' },
      { name: 'Absent', value: todayStats.absents, fill: '#f43f5e' },
      { name: 'Leaves', value: todayStats.onLeave, fill: '#a855f7' },
    ];

    return { trends, distribution };
  }, [todayStats]);

  const geofenceViolations = useMemo(() => {
    return attendance.filter(a => a.checkIn && !a.checkOut && a.isGeoFenced === false);
  }, [attendance]);

  const handleAction = async (type: 'checkIn' | 'checkOut' | 'breakStart' | 'breakEnd', staffId: string, currentAttendance?: Attendance) => {
    try {
      setLoading(true);
      let location: { lat: number; lng: number } | undefined;
      
      // Attempt to get GPS
      try {
        const pos = await new Promise<GeolocationPosition>((res, rej) => 
          navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true })
        );
        location = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      } catch (err) {
        console.warn('Geolocation failed', err);
      }

      const staffObj = staff.find(s => s.id === staffId);

      if (type === 'checkIn' && staffObj) {
        await staffService.recordCheckIn(staffObj.id, staffObj.name, staffObj.email || '', location);
      } else if (type === 'checkOut' && currentAttendance) {
        await staffService.recordCheckOut(currentAttendance.id, location);
      } else if (type === 'breakStart' && currentAttendance) {
        await staffService.recordBreakStart(currentAttendance.id);
      } else if (type === 'breakEnd' && currentAttendance) {
        await staffService.recordBreakEnd(currentAttendance.id);
      }
    } catch (err: any) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8 h-full flex flex-col">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="text-3xl font-black text-white tracking-tighter uppercase italic">Personnel Management</h2>
          <p className="text-[10px] text-brand-gold font-black uppercase tracking-[0.4em] ml-1">Sunshyne Force Dashboard & Real-time Logs</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {currentActiveAttendance && (
            <div className="flex items-center gap-2 bg-emerald-500/10 px-4 py-2 rounded-2xl border border-emerald-500/20">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest">Live Tracking Active</span>
              <div className="h-4 w-px bg-emerald-500/20 mx-1" />
              <button 
                onClick={() => setTrackingMode(prev => prev === 'standard' ? 'high' : 'standard')}
                className="text-[8px] font-black uppercase text-white/60 hover:text-white transition-colors"
              >
                Accuracy: {trackingMode === 'high' ? '1m' : '5m'}
              </button>
            </div>
          )}
          <div className="flex items-center gap-3 bg-white/5 p-1.5 rounded-2xl border border-white/5 self-start">
          {[
            { id: 'roster', label: 'Live Roster', icon: Activity },
            { id: 'directory', label: 'Staff Directory', icon: Users },
            { id: 'shifts', label: 'Shifts', icon: Clock },
            { id: 'leaves', label: 'Leaves', icon: Palmtree },
            { id: 'logs', label: 'Logs Archive', icon: History },
            { id: 'reports', label: 'Reports', icon: FileSpreadsheet }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                "flex items-center gap-2 px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all",
                activeTab === tab.id ? "bg-brand-gold text-brand-navy shadow-lg" : "text-white/40 hover:text-white"
              )}
            >
              <tab.icon className="w-3 h-3" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>
    </div>

    <div className="flex-1 overflow-y-auto custom-scrollbar">
        {geofenceViolations.length > 0 && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 p-4 bg-rose-500/10 border border-rose-500/20 rounded-3xl flex items-center justify-between"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/20 flex items-center justify-center">
                <AlertCircle className="w-5 h-5 text-rose-400 animate-pulse" />
              </div>
              <div>
                <h4 className="text-[10px] font-black text-rose-400 uppercase tracking-widest">Geofence Violation Detected</h4>
                <p className="text-[10px] text-white/60 uppercase font-black">{geofenceViolations.length} PERSONNEL CHECKED-IN OUTSIDE ALLOWED RADIUS</p>
              </div>
            </div>
            <button 
              onClick={() => setIsMapOpen(true)}
              className="px-6 py-2 bg-rose-500 text-white rounded-xl text-[10px] font-black uppercase tracking-widest shadow-lg shadow-rose-500/20"
            >
              Visualize on Map
            </button>
          </motion.div>
        )}

        {loading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 text-brand-gold animate-spin" />
          </div>
        ) : (
          <>
            {activeTab === 'roster' && (
              <div className="space-y-6">
                {/* My Duty Status Quick Control */}
                {(() => {
                  const currentStaff = staff.find(s => s.email === user?.email);
                  if (!currentStaff) return null;
                  
                  const todayStr = format(new Date(), 'yyyy-MM-dd');
                  const myAttendance = attendance.find(a => a.staffId === currentStaff.id && a.date === todayStr);
                  const myShift = shifts.find(s => s.id === currentStaff.shiftId);

                  return (
                    <motion.div 
                      initial={{ y: -20, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      className="navy-panel p-8 rounded-[2.5rem] border border-brand-gold/10 bg-brand-gold/[0.02] flex flex-col md:flex-row items-center justify-between gap-8"
                    >
                      <div className="flex items-center gap-6">
                        <div className="w-16 h-16 rounded-[1.5rem] gold-gradient p-0.5">
                          <div className="w-full h-full rounded-[1.4rem] bg-brand-navy flex items-center justify-center text-xl font-black text-brand-gold uppercase">
                            {currentStaff.name.charAt(0)}
                          </div>
                        </div>
                        <div>
                          <h3 className="text-xl font-black text-white uppercase tracking-tighter">My Duty Control</h3>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-[10px] font-black text-brand-gold uppercase tracking-widest">{currentStaff.role}</span>
                            <div className="h-1 w-1 rounded-full bg-white/20" />
                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                              Shift: {myShift?.name || 'Unassigned'} ({myShift?.startTime || '--:--'} - {myShift?.endTime || '--:--'})
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 w-full md:w-auto">
                        {!activeSession ? (
                          <button 
                            onClick={() => handleAction('checkIn', currentStaff.id)}
                            disabled={loading}
                            className="flex-1 md:flex-none px-10 py-4 gold-gradient text-brand-navy-dark rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] shadow-xl shadow-brand-gold/10 hover:translate-y-[-2px] transition-all flex items-center justify-center gap-2"
                          >
                            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
                            Punch In (Start Session)
                          </button>
                        ) : (
                          <>
                            {myAttendance?.status === 'On Break' ? (
                              <button 
                                onClick={() => handleAction('breakEnd', currentStaff.id, myAttendance)}
                                className="flex-1 md:flex-none px-10 py-4 bg-emerald-500 text-white rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] shadow-xl shadow-emerald-500/10 hover:translate-y-[-2px] transition-all flex items-center justify-center gap-2"
                              >
                                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Coffee className="w-4 h-4" />}
                                End Break
                              </button>
                            ) : (
                              <button 
                                onClick={() => handleAction('breakStart', currentStaff.id, myAttendance!)}
                                className="flex-1 md:flex-none px-10 py-4 bg-blue-500 text-white rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] shadow-xl shadow-blue-500/10 hover:translate-y-[-2px] transition-all flex items-center justify-center gap-2"
                              >
                                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                                Start Break
                              </button>
                            )}
                            <button 
                              onClick={() => handleAction('checkOut', currentStaff.id, myAttendance!)}
                              className="flex-1 md:flex-none px-10 py-4 bg-rose-500 text-white rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] shadow-xl shadow-rose-500/10 hover:translate-y-[-2px] transition-all flex items-center justify-center gap-2"
                            >
                              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
                              Punch Out (End Session)
                            </button>
                          </>
                        )}
                      </div>
                    </motion.div>
                  );
                })()}

                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-4">
                    {[
                      { label: 'On Duty', value: todayStats.present, icon: UserCheck, color: 'text-emerald-400' },
                      { label: 'Late', value: todayStats.late, icon: Clock, color: 'text-orange-400' },
                      { label: 'Half Day', value: todayStats.halfDay, icon: ShieldCheck, color: 'text-amber-400' },
                      { label: 'On Break', value: todayStats.onBreak, icon: Coffee, color: 'text-blue-400' },
                      { label: 'On Leave', value: todayStats.onLeave, icon: Palmtree, color: 'text-purple-400' },
                      { label: 'Absent', value: todayStats.absents, icon: XCircle, color: 'text-rose-400' },
                      { label: 'Total', value: todayStats.total, icon: Users, color: 'text-slate-400' },
                    ].map((stat, i) => (
                      <div key={i} className="navy-panel p-5 rounded-3xl border border-white/5 hover:border-white/10 transition-all">
                      <div className="flex items-center justify-between mb-2">
                        <stat.icon className={cn("w-5 h-5", stat.color)} />
                        <span className="text-[10px] text-white/20 font-black uppercase tracking-widest">{stat.label}</span>
                      </div>
                      <h4 className="text-2xl font-black text-white tracking-tighter">{stat.value}</h4>
                    </div>
                  ))}
                </div>

                <div className="navy-panel rounded-[2.5rem] overflow-hidden border border-white/5">
                  <div className="p-8 border-b border-white/5 flex flex-col md:flex-row md:items-center justify-between gap-6 bg-white/2">
                    <div className="space-y-1">
                      <h3 className="text-2xl font-black text-white tracking-tighter uppercase">Live Duty Roster</h3>
                      <p className="text-[10px] text-brand-gold uppercase tracking-[0.3em] font-black italic">Synchronized Personnel Tracking</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20" />
                        <input 
                          type="text" 
                          placeholder="FIND PERSONNEL..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="bg-brand-navy-dark border border-white/10 rounded-2xl pl-12 pr-6 py-3 text-xs font-bold uppercase tracking-widest outline-none focus:border-brand-gold/50 w-64 transition-all"
                        />
                      </div>
                      <button 
                        onClick={() => {
                          setNewStaff({ status: 'Present' } as any);
                          setIsManualModalOpen(true);
                        }}
                        className="p-3 bg-white/5 hover:bg-brand-gold/20 rounded-2xl border border-white/10 transition-all group shrink-0"
                        title="Manual Audit Entry"
                      >
                        <ShieldCheck className="w-5 h-5 text-brand-gold" />
                      </button>
                      <button 
                        onClick={() => setIsMapOpen(true)}
                        className="flex items-center gap-2 bg-brand-gold/10 hover:bg-brand-gold text-brand-gold hover:text-brand-navy px-6 py-3 rounded-2xl border border-brand-gold/20 text-xs font-black uppercase tracking-widest transition-all"
                      >
                        <MapViewIcon className="w-4 h-4" />
                        Map View
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="bg-white/5 text-[10px] font-black uppercase tracking-widest text-slate-500 border-b border-white/5">
                          <th className="px-8 py-5">Personnel Info</th>
                          <th className="px-8 py-5 text-center">Duty Status</th>
                          <th className="px-8 py-5">Daily Hours</th>
                          <th className="px-8 py-5">Punch Sessions</th>
                          <th className="px-8 py-5">Location</th>
                          <th className="px-8 py-5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {staff.filter(s => s.name.toLowerCase().includes(searchTerm.toLowerCase())).map((member) => {
                          const todayRecord = attendance.find(a => a.staffId === member.id);
                          const shift = shifts.find(s => s.id === member.shiftId);
                          
                          let status = todayRecord?.status || 'Offline';

                          // Check Leave Status
                          const todayStr = format(new Date(), 'yyyy-MM-dd');
                          const isOnLeave = leaves.find(l => 
                            l.staffId === member.id && 
                            l.status === 'Approved' && 
                            todayStr >= l.startDate && 
                            todayStr <= l.endDate
                          );

                          if (isOnLeave && !todayRecord) status = 'On Leave';

                          // Dynamic Absent Check
                          if (!todayRecord && shift && !isOnLeave) {
                            const [sHour, sMin] = shift.startTime.split(':').map(Number);
                            const cutoff = new Date();
                            cutoff.setHours(sHour + 2, sMin, 0, 0); // 2 hour grace before marking absent
                            if (new Date() > cutoff) status = 'Absent';
                          }

                          return (
                            <tr key={member.id} className="group hover:bg-white/[0.02] transition-colors">
                              <td className="px-8 py-6">
                                <div className="flex items-center gap-4">
                                  <div className="w-12 h-12 rounded-2xl bg-brand-gold/10 flex items-center justify-center text-brand-gold font-black border border-brand-gold/20 group-hover:scale-105 transition-transform">
                                    {member.avatar || member.name.charAt(0)}
                                  </div>
                                  <div className="flex flex-col">
                                    <span className="text-sm font-black text-slate-100 uppercase tracking-tight group-hover:text-brand-gold transition-colors">{member.name}</span>
                                    <span className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">{member.role}</span>
                                  </div>
                                </div>
                              </td>
                              <td className="px-8 py-6 text-center">
                                  <div className={cn(
                                    "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest",
                                    status === 'Present' ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" :
                                    status === 'Late' ? "bg-orange-500/10 text-orange-400 border border-orange-500/20" :
                                    status === 'On Break' ? "bg-blue-500/10 text-blue-400 border border-blue-500/20" :
                                    status === 'Half Day' ? "bg-amber-500/10 text-amber-500 border border-amber-500/20" :
                                    status === 'Absent' ? "bg-rose-500/10 text-rose-500 border border-rose-500/20" :
                                    status === 'On Leave' ? "bg-purple-500/10 text-purple-400 border border-purple-500/20" :
                                    "bg-white/5 text-slate-500 border border-white/10"
                                  )}>
                                    <div className={cn("w-1.5 h-1.5 rounded-full", 
                                      status === 'Present' ? "bg-emerald-400 animate-pulse" : 
                                      status === 'Late' ? "bg-orange-400 animate-pulse" :
                                      status === 'On Break' ? "bg-blue-400 animate-pulse" :
                                      status === 'Half Day' ? "bg-amber-500" :
                                      status === 'Absent' ? "bg-rose-500" : 
                                      status === 'On Leave' ? "bg-purple-400" : "bg-slate-600"
                                    )} />
                                    {status}
                                  </div>
                              </td>
                              <td className="px-8 py-6">
                                <div className="flex flex-col gap-1">
                                  <span className="text-sm font-black text-white">{todayRecord?.totalWorkingHours?.toFixed(2) || '0.00'} <span className="text-[10px] text-slate-500">HRS</span></span>
                                  <span className="text-[10px] text-slate-500 uppercase tracking-tighter">{shift?.name || 'No Shift'} ({shift?.startTime}-{shift?.endTime})</span>
                                </div>
                              </td>
                              <td className="px-8 py-6">
                                <div className="max-w-[200px] space-y-2">
                                  {todayAllLogs.filter(l => l.staffId === member.id).map((log, idx) => (
                                    <div key={log.id} className="flex items-center justify-between gap-3 text-[10px] font-bold text-slate-400 p-2 bg-white/5 rounded-lg border border-white/5">
                                      <div className="flex flex-col">
                                        <span className="text-white/60">IN: {format(log.punchIn.toDate(), 'HH:mm')}</span>
                                        <span className={log.punchOut ? "text-white/60" : "text-emerald-400 animate-pulse"}>
                                          OUT: {log.punchOut ? format(log.punchOut.toDate(), 'HH:mm') : 'ACTIVE'}
                                        </span>
                                      </div>
                                      <div className="text-brand-gold font-black">
                                         {log.duration.toFixed(1)}h
                                      </div>
                                    </div>
                                  ))}
                                  {todayAllLogs.filter(l => l.staffId === member.id).length === 0 && (
                                    <span className="text-[10px] text-slate-600 uppercase tracking-widest font-black italic">-- NO LOGS --</span>
                                  )}
                                </div>
                              </td>
                              <td className="px-8 py-6">
                                <div className="flex flex-col gap-1">
                                  <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                    <MapPin className="w-3 h-3 text-brand-gold/40" />
                                    {todayRecord?.liveLocation ? (
                                      <button 
                                        onClick={() => window.open(`https://www.google.com/maps?q=${todayRecord.liveLocation.lat},${todayRecord.liveLocation.lng}`, '_blank')}
                                        className="text-emerald-400 font-black flex items-center gap-1 hover:underline"
                                      >
                                        LIVE: GPS
                                        <div className="w-1 h-1 rounded-full bg-emerald-500 animate-ping" />
                                      </button>
                                    ) : todayRecord?.checkInLocation ? (
                                      <button 
                                        onClick={() => window.open(`https://www.google.com/maps?q=${todayRecord.checkInLocation.lat},${todayRecord.checkInLocation.lng}`, '_blank')}
                                        className="hover:underline"
                                      >
                                        PINNED Geocode
                                      </button>
                                    ) : 'NA'}
                                  </div>
                                </div>
                              </td>
                              <td className="px-8 py-6 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  {todayRecord && !todayRecord.checkOut && (
                                    <button 
                                      onClick={() => setSelectedAttendance(todayRecord)}
                                      className="p-2 bg-white/5 hover:bg-brand-gold/20 rounded-xl transition-all"
                                      title="Edit Record"
                                    >
                                      <Settings className="w-3.5 h-3.5 text-brand-gold" />
                                    </button>
                                  )}
                                  <button 
                                    onClick={() => handleAction('checkIn', member.id)}
                                    className="bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border border-emerald-500/20"
                                  >
                                    Punch In
                                  </button>
                                  {todayRecord && !todayRecord.checkOut && (
                                    <>
                                      {todayRecord.status === 'On Break' ? (
                                        <button 
                                          onClick={() => handleAction('breakEnd', member.id, todayRecord)}
                                          className="bg-blue-500/10 hover:bg-blue-500 text-blue-400 hover:text-white p-2 rounded-xl border border-blue-500/20 transition-all"
                                          title="End Break"
                                        >
                                          <Coffee className="w-4 h-4" />
                                        </button>
                                      ) : (
                                        <button 
                                          onClick={() => handleAction('breakStart', member.id, todayRecord)}
                                          className="bg-blue-500/10 hover:bg-blue-500 text-blue-400 hover:text-white p-2 rounded-xl border border-blue-500/20 transition-all"
                                          title="Start Break"
                                        >
                                          <Plus className="w-4 h-4" />
                                        </button>
                                      )}
                                      <button 
                                        onClick={() => handleAction('checkOut', member.id, todayRecord)}
                                        className="bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border border-rose-500/20"
                                      >
                                        Punch Out
                                      </button>
                                    </>
                                  )}
                                  <button 
                                    onClick={() => {
                                      setSelectedStaff(member);
                                      setShowDrawer(true);
                                    }}
                                    className="bg-white/5 hover:bg-white/10 p-2 rounded-xl border border-white/10 transition-all"
                                  >
                                    <ChevronRight className="w-4 h-4 text-brand-gold" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
            {activeTab === 'directory' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {staff.map(member => (
                  <div 
                    key={member.id} 
                    className="navy-panel p-6 rounded-[2rem] border border-white/5 group hover:border-brand-gold/30 transition-all relative overflow-hidden cursor-pointer"
                    onClick={() => setSelectedProfile(member)}
                  >
                    <div className="absolute top-0 right-0 p-4 flex gap-2" onClick={e => e.stopPropagation()}>
                      <button 
                        onClick={() => setSelectedProfile(member)}
                        className="p-2 bg-white/5 hover:bg-brand-gold/20 rounded-xl transition-all"
                        title="Pulse Profile"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-brand-gold" />
                      </button>
                      <button 
                        onClick={() => {
                          setEditingStaffId(member.id);
                          setNewStaff({
                            name: member.name,
                            role: member.role,
                            phone: member.phone,
                            shiftId: member.shiftId,
                            active: member.active
                          });
                          setIsStaffModalOpen(true);
                        }}
                        className="p-2 bg-white/5 hover:bg-brand-gold/20 rounded-xl transition-all"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-brand-gold" />
                      </button>
                      {isAdmin && (
                        <button 
                          onClick={() => setStaffToDelete(member)}
                          className="p-2 bg-white/5 hover:bg-rose-500/20 rounded-xl transition-all"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-4 mb-6 cursor-pointer" onClick={() => setSelectedProfile(member)}>
                      <div className="w-16 h-16 rounded-[1.5rem] gold-gradient flex items-center justify-center text-brand-navy-dark text-xl font-black shadow-xl">
                        {member.avatar || member.name.charAt(0)}
                      </div>
                      <div>
                        <h4 className="text-lg font-black text-white uppercase tracking-tighter">{member.name}</h4>
                        <p className="text-[10px] text-brand-gold uppercase font-black tracking-widest">{member.role}</p>
                      </div>
                    </div>
                    <div className="space-y-3 pt-6 border-t border-white/5">
                      <div className="flex items-center justify-between text-[10px] uppercase font-bold tracking-widest">
                        <span className="text-slate-500">Contact</span>
                        <span className="text-slate-300">{member.phone || 'No Phone'}</span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] uppercase font-bold tracking-widest">
                        <span className="text-slate-500">Shift</span>
                        <span className="text-slate-300">{shifts.find(s => s.id === member.shiftId)?.name || 'Default'}</span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] uppercase font-bold tracking-widest">
                        <span className="text-slate-500">Status</span>
                        <span className={member.active ? 'text-emerald-400' : 'text-rose-400'}>{member.active ? 'Active' : 'Inactive'}</span>
                      </div>
                    </div>
                  </div>
                ))}
                {isAdmin && (
                  <button 
                    onClick={() => setIsStaffModalOpen(true)}
                    className="navy-panel p-6 rounded-[2rem] border-2 border-dashed border-white/10 hover:border-brand-gold/30 transition-all flex flex-col items-center justify-center gap-4 group"
                  >
                    <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center group-hover:scale-110 transition-transform">
                      <UserPlus className="w-8 h-8 text-brand-gold/40" />
                    </div>
                    <span className="text-xs font-black uppercase tracking-widest text-white/40 group-hover:text-brand-gold transition-colors">Onboard New Personnel</span>
                  </button>
                )}
              </div>
            )}
            {activeTab === 'shifts' && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {shifts.map(shift => (
                  <div key={shift.id} className="navy-panel p-8 rounded-[2rem] border border-white/5 relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-4 opacity-10">
                      <Clock className="w-24 h-24 text-brand-gold" />
                    </div>
                    <h4 className="text-xl font-black text-white uppercase tracking-tighter mb-4">{shift.name}</h4>
                    <div className="grid grid-cols-2 gap-4 mb-6">
                      <div className="p-4 bg-white/5 rounded-2xl border border-white/5">
                        <span className="text-[8px] uppercase tracking-widest text-slate-500 block mb-1">Start Time</span>
                        <span className="text-sm font-black gold-text font-mono">{shift.startTime}</span>
                      </div>
                      <div className="p-4 bg-white/5 rounded-2xl border border-white/5">
                        <span className="text-[8px] uppercase tracking-widest text-slate-500 block mb-1">End Time</span>
                        <span className="text-sm font-black gold-text font-mono">{shift.endTime}</span>
                      </div>
                    </div>
                    <div className="space-y-2">
                       <div className="flex justify-between text-[10px] uppercase font-black tracking-widest text-slate-500">
                         <span>Grace Period</span>
                         <span className="text-slate-300">{shift.graceTime} mins</span>
                       </div>
                       <div className="flex justify-between text-[10px] uppercase font-black tracking-widest text-slate-500">
                         <span>Geofence Radius</span>
                         <span className="text-slate-300">{shift.radius}m</span>
                       </div>
                    </div>
                  </div>
                ))}
                {isAdmin && (
                  <button 
                    onClick={() => setIsShiftModalOpen(true)}
                    className="navy-panel p-8 rounded-[2rem] border-2 border-dashed border-white/10 hover:border-brand-gold/30 transition-all flex flex-col items-center justify-center gap-4 group h-full min-h-[220px]"
                  >
                    <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center group-hover:scale-110 transition-transform">
                      <Plus className="w-6 h-6 text-brand-gold/40" />
                    </div>
                    <span className="text-xs font-black uppercase tracking-widest text-white/40">Define New Shift</span>
                  </button>
                )}
              </div>
            )}
            {activeTab === 'leaves' && (
              <div className="space-y-6">
                <div className="navy-panel p-8 rounded-[2.5rem] border border-white/5">
                  <div className="flex items-center justify-between mb-8">
                    <div>
                      <h3 className="text-2xl font-black text-white uppercase tracking-tighter">Leave Management</h3>
                      <p className="text-[10px] text-slate-500 uppercase tracking-widest mt-1">Review and approve absence requests</p>
                    </div>
                    {isAdmin && (
                      <button 
                        onClick={() => setIsLeaveModalOpen(true)}
                        className="gold-gradient text-brand-navy-dark px-6 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-xl flex items-center gap-2"
                      >
                        <Plus className="w-4 h-4" />
                        Log Leave
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {leaves.map(leave => (
                      <div key={leave.id} className="navy-panel p-6 rounded-3xl border border-white/5 space-y-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-purple-500/10 flex items-center justify-center text-purple-400">
                              <Palmtree className="w-5 h-5" />
                            </div>
                            <div>
                              <h4 className="text-sm font-black text-white uppercase">{leave.staffName}</h4>
                              <p className="text-[8px] text-slate-500 uppercase tracking-widest">{leave.reason}</p>
                            </div>
                          </div>
                          <div className={cn(
                            "px-3 py-1 rounded-lg text-[8px] font-black uppercase tracking-widest",
                            leave.status === 'Approved' ? "bg-emerald-500/10 text-emerald-400" :
                            leave.status === 'Rejected' ? "bg-rose-500/10 text-rose-400" :
                            "bg-amber-500/10 text-amber-500"
                          )}>
                            {leave.status}
                          </div>
                        </div>

                        <div className="p-4 bg-white/5 rounded-2xl space-y-2">
                          <div className="flex justify-between text-[10px] uppercase font-bold tracking-widest">
                            <span className="text-slate-500">From</span>
                            <span className="text-white">{leave.startDate}</span>
                          </div>
                          <div className="flex justify-between text-[10px] uppercase font-bold tracking-widest">
                            <span className="text-slate-500">To</span>
                            <span className="text-white">{leave.endDate}</span>
                          </div>
                        </div>

                        {isAdmin && leave.status === 'Pending' && (
                          <div className="flex gap-2 pt-2">
                            <button 
                              onClick={() => staffService.updateLeaveStatus(leave.id, 'Approved')}
                              className="flex-1 py-2 rounded-xl bg-emerald-500/10 text-emerald-400 text-[10px] font-black uppercase tracking-widest border border-emerald-500/20 hover:bg-emerald-500 hover:text-white transition-all"
                            >
                              Approve
                            </button>
                            <button 
                              onClick={() => staffService.updateLeaveStatus(leave.id, 'Rejected')}
                              className="flex-1 py-2 rounded-xl bg-rose-500/10 text-rose-400 text-[10px] font-black uppercase tracking-widest border border-rose-500/20 hover:bg-rose-500 hover:text-white transition-all"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                        
                        {isAdmin && (
                          <button 
                            onClick={() => staffService.deleteLeave(leave.id)}
                            className="w-full py-2 rounded-xl bg-white/5 text-slate-500 text-[10px] font-black uppercase tracking-widest hover:text-rose-400 transition-all border border-white/5 mt-2"
                          >
                            Delete Record
                          </button>
                        )}
                      </div>
                    ))}
                    {leaves.length === 0 && (
                      <div className="col-span-full py-20 text-center space-y-4">
                        <Palmtree className="w-16 h-16 text-white/5 mx-auto" />
                        <p className="text-slate-500 text-[10px] font-black uppercase tracking-widest">No leave records found</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
            {activeTab === 'logs' && (
              <div className="space-y-6">
                <div className="navy-panel p-8 rounded-[2.5rem] border border-white/5 overflow-hidden">
                  <div className="flex items-center justify-between mb-8">
                    <div>
                      <h3 className="text-2xl font-black text-white uppercase tracking-tighter">Attendance Logs Archive</h3>
                      <p className="text-[10px] text-slate-500 uppercase tracking-widest mt-1">Master vertical audit of all punch sessions</p>
                    </div>
                    <div className="flex items-center gap-4">
                        <div className="relative">
                          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20" />
                          <input 
                            type="text" 
                            placeholder="SEARCH BY NAME..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="bg-brand-navy-dark border border-white/10 rounded-2xl pl-12 pr-6 py-3 text-xs font-bold uppercase tracking-widest outline-none focus:border-brand-gold/50 w-64 transition-all"
                          />
                        </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="bg-white/5 text-[10px] font-black uppercase tracking-widest text-slate-500 border-b border-white/5">
                          <th className="px-8 py-5">Personnel</th>
                          <th className="px-8 py-5">Punch In</th>
                          <th className="px-8 py-5">Punch Out</th>
                          <th className="px-8 py-5 text-center">Duration</th>
                          <th className="px-8 py-5">Geocode</th>
                          <th className="px-8 py-5 text-right">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {allAttendanceLogs
                          .filter(log => {
                            const person = staff.find(s => s.id === log.staffId);
                            return person?.name.toLowerCase().includes(searchTerm.toLowerCase());
                          })
                          .map((log) => {
                            const person = staff.find(s => s.id === log.staffId);
                            return (
                              <tr key={log.id} className="group hover:bg-white/[0.02] transition-colors border-l-2 border-transparent hover:border-brand-gold/30">
                                <td className="px-8 py-6">
                                  <div className="flex items-center gap-4">
                                    <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center text-xs font-black text-brand-gold border border-white/5 group-hover:bg-brand-gold group-hover:text-brand-navy transition-all">
                                      {person?.name.charAt(0) || 'U'}
                                    </div>
                                    <div className="flex flex-col">
                                      <span className="text-sm font-black text-white uppercase tracking-tight">{person?.name || 'Unknown'}</span>
                                      <span className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">{person?.role}</span>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-8 py-6">
                                  <div className="flex items-center gap-2 text-xs font-mono font-black text-emerald-400">
                                    <ArrowUpRight className="w-3 h-3" />
                                    {format(log.punchIn.toDate(), 'HH:mm:ss')}
                                  </div>
                                  <span className="text-[10px] text-slate-500 uppercase font-black">Logged In</span>
                                </td>
                                <td className="px-8 py-6">
                                  {log.punchOut ? (
                                    <>
                                      <div className="flex items-center gap-2 text-xs font-mono font-black text-rose-400">
                                        <ArrowRight className="w-3 h-3" />
                                        {format(log.punchOut.toDate(), 'HH:mm:ss')}
                                      </div>
                                      <span className="text-[10px] text-slate-500 uppercase font-black">Logged Out</span>
                                    </>
                                  ) : (
                                    <span className="inline-flex px-3 py-1 bg-emerald-500/10 text-emerald-400 text-[8px] font-black uppercase rounded-lg animate-pulse border border-emerald-500/20 tracking-widest">Ongoing Session</span>
                                  )}
                                </td>
                                <td className="px-8 py-6 text-center">
                                  <span className="text-sm font-black text-brand-gold font-mono">{log.duration.toFixed(2)}H</span>
                                </td>
                                <td className="px-8 py-6">
                                  <div className="flex flex-col gap-1">
                                    {log.locationIn && (
                                      <button 
                                        onClick={() => window.open(`https://www.google.com/maps?q=${log.locationIn!.lat},${log.locationIn!.lng}`, '_blank')}
                                        className="text-[10px] font-black text-slate-400 hover:text-emerald-400 uppercase flex items-center gap-1"
                                      >
                                        <MapPin className="w-2.5 h-2.5" /> IN
                                      </button>
                                    )}
                                    {log.locationOut && (
                                      <button 
                                        onClick={() => window.open(`https://www.google.com/maps?q=${log.locationOut!.lat},${log.locationOut!.lng}`, '_blank')}
                                        className="text-[10px] font-black text-slate-400 hover:text-rose-400 uppercase flex items-center gap-1"
                                      >
                                        <MapPin className="w-2.5 h-2.5" /> OUT
                                      </button>
                                    )}
                                  </div>
                                </td>
                                <td className="px-8 py-6 text-right">
                                  <div className="flex flex-col items-end">
                                    <span className="text-xs font-black text-white">{format(new Date(log.date), 'dd MMM yyyy')}</span>
                                    <span className="text-[10px] text-slate-500 uppercase font-black tracking-widest">{format(new Date(log.date), 'EEEE')}</span>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                    {allAttendanceLogs.length === 0 && (
                      <div className="py-20 text-center space-y-4">
                        <History className="w-16 h-16 text-white/5 mx-auto" />
                        <p className="text-slate-500 text-[10px] font-black uppercase tracking-widest">No historical logs tracked in system</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
            {activeTab === 'reports' && (
              <div className="space-y-8">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-3xl font-black text-white uppercase tracking-tighter">Attendance Analytics</h3>
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest mt-1">Personnel performance & trend forecasting</p>
                  </div>
                  <div className="flex gap-4">
                    <button onClick={exportToExcel} className="p-3 bg-white/5 border border-white/10 rounded-2xl hover:bg-white/10 transition-all flex items-center gap-2 group">
                      <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
                      <span className="text-[10px] font-black text-white/40 group-hover:text-white uppercase tracking-widest">Excel</span>
                    </button>
                    <button onClick={exportToPDF} className="p-3 bg-white/5 border border-white/10 rounded-2xl hover:bg-white/10 transition-all flex items-center gap-2 group">
                      <History className="w-5 h-5 text-rose-400" />
                      <span className="text-[10px] font-black text-white/40 group-hover:text-white uppercase tracking-widest">PDF</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  <div className="lg:col-span-2 navy-panel p-8 rounded-[2.5rem] border border-white/5 h-[400px]">
                    <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-8">Weekly Attendance Trends</h4>
                    <ResponsiveContainer width="100%" height="85%">
                      <BarChart data={reportsData.trends}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" />
                        <XAxis dataKey="day" stroke="#64748b" fontSize={10} fontWeight={900} />
                        <YAxis stroke="#64748b" fontSize={10} fontWeight={900} />
                        <Tooltip 
                          contentStyle={{ background: '#020C1B', border: '1px solid #ffffff10', borderRadius: '12px' }}
                          labelStyle={{ color: '#d4af37', fontWeight: 900 }}
                        />
                        <Bar 
                          dataKey="count" 
                          fill="#d4af37" 
                          radius={[6, 6, 0, 0]} 
                          barSize={32}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="navy-panel p-8 rounded-[2.5rem] border border-white/5 h-[400px] flex flex-col">
                    <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-8">Status Distribution</h4>
                    <div className="flex-1">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={reportsData.distribution}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey="value"
                          >
                            {reportsData.distribution.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.fill} />
                            ))}
                          </Pie>
                          <Tooltip 
                            contentStyle={{ background: '#020C1B', border: '1px solid #ffffff10', borderRadius: '12px' }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="grid grid-cols-2 gap-4 mt-4">
                      {reportsData.distribution.map((d, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full" style={{ background: d.fill }} />
                          <span className="text-[8px] font-black uppercase text-slate-500 tracking-widest">{d.name} {d.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                  <div className="navy-panel p-6 rounded-3xl border border-white/5 space-y-2">
                    <TrendingUp className="w-6 h-6 text-emerald-400 opacity-50" />
                    <h5 className="text-xl font-black text-white">92.4%</h5>
                    <p className="text-[8px] text-slate-500 uppercase tracking-widest">Avg. Attendance Accuracy</p>
                  </div>
                  <div className="navy-panel p-6 rounded-3xl border border-white/5 space-y-2">
                    <Clock className="w-6 h-6 text-amber-500 opacity-50" />
                    <h5 className="text-xl font-black text-white">12 mins</h5>
                    <p className="text-[8px] text-slate-500 uppercase tracking-widest">Typical Late Arrival</p>
                  </div>
                  <div className="navy-panel p-6 rounded-3xl border border-white/5 space-y-2">
                    <AlertCircle className="w-6 h-6 text-rose-500 opacity-50" />
                    <h5 className="text-xl font-black text-white">4.2%</h5>
                    <p className="text-[8px] text-slate-500 uppercase tracking-widest">Unexcused Absenteeism</p>
                  </div>
                  <div className="navy-panel p-6 rounded-3xl border border-white/5 space-y-2">
                    <ShieldCheck className="w-6 h-6 text-brand-gold opacity-50" />
                    <h5 className="text-xl font-black text-white">0</h5>
                    <p className="text-[8px] text-slate-500 uppercase tracking-widest">Geofence Violations</p>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Employee Detail Drawer */}
      <AnimatePresence>
        {showDrawer && selectedStaff && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.8 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowDrawer(false)}
              className="fixed inset-0 bg-brand-navy-dark z-[100] backdrop-blur-sm"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed top-0 right-0 h-full w-full max-w-md bg-brand-navy border-l border-white/10 z-[101] shadow-2xl overflow-y-auto custom-scrollbar"
            >
              <div className="p-8">
                <div className="flex items-center justify-between mb-8">
                  <button onClick={() => setShowDrawer(false)} className="p-2 hover:bg-white/5 rounded-xl transition-colors">
                    <XCircle className="w-6 h-6 text-white/40" />
                  </button>
                  <span className="text-[10px] font-black text-brand-gold uppercase tracking-[0.2em]">Personnel Profile</span>
                </div>

                <div className="flex flex-col items-center text-center mb-12">
                  <div className="w-24 h-24 rounded-[2rem] gold-gradient flex items-center justify-center text-brand-navy-dark text-3xl font-black shadow-2xl mb-4">
                    {selectedStaff.avatar || selectedStaff.name.charAt(0)}
                  </div>
                  <h3 className="text-2xl font-black text-white tracking-tighter uppercase">{selectedStaff.name}</h3>
                  <p className="text-xs text-brand-gold font-bold uppercase tracking-widest">{selectedStaff.role}</p>
                </div>

                <div className="space-y-8">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="p-5 bg-white/5 rounded-[1.5rem] border border-white/5">
                      <span className="text-[8px] uppercase tracking-widest text-slate-500 block mb-1">Total Hours (Today)</span>
                      <span className="text-xl font-mono font-black text-white">08:45</span>
                    </div>
                    <div className="p-5 bg-white/5 rounded-[1.5rem] border border-white/5">
                      <span className="text-[8px] uppercase tracking-widest text-slate-500 block mb-1">Live Location</span>
                      <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest">At Retail Hub</span>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] flex items-center gap-2">
                       <Clock className="w-4 h-4 text-brand-gold" />
                       Recent Events
                    </h4>
                    <div className="relative pl-8 space-y-8 before:content-[''] before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-[2px] before:bg-white/5">
                      {drawerEvents.map((evt: any, idx: number) => (
                        <div key={idx} className="relative group">
                          <div className={cn("absolute left-[-21px] top-1 w-2 h-2 rounded-full border-2 border-brand-navy z-10", evt.color.replace('text-', 'bg-'))} />
                          <div className="flex flex-col">
                            <span className="text-[10px] font-mono font-black text-slate-300">{evt.time}</span>
                            <span className="text-xs font-bold text-white uppercase tracking-tight">{evt.label}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-12 space-y-4">
                   <button className="w-full py-4 gold-gradient text-brand-navy-dark rounded-2xl font-black uppercase text-[10px] tracking-widest shadow-xl">View Location on Map</button>
                   <button className="w-full py-4 bg-white/5 border border-white/10 hover:bg-white/10 text-white rounded-2xl font-black uppercase text-[10px] tracking-widest transition-all">Historical Logs</button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Staff Modal */}
      <AnimatePresence>
        {isStaffModalOpen && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => {
              setIsStaffModalOpen(false);
              setEditingStaffId(null);
              setNewStaff({ name: '', role: '', active: true });
            }} className="absolute inset-0 bg-brand-navy-dark/90 backdrop-blur-xl" />
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="relative w-full max-w-lg navy-panel border border-white/10 rounded-[2.5rem] p-8">
              <h3 className="text-2xl font-black text-white uppercase tracking-tighter mb-8">
                {editingStaffId ? 'Update Personnel Info' : 'Personnel Onboarding'}
              </h3>
              <form className="space-y-6" onSubmit={(e) => {
                e.preventDefault();
                if (editingStaffId) {
                  staffService.updateStaff(editingStaffId, newStaff as any);
                } else {
                  staffService.addStaff(newStaff as any);
                }
                setIsStaffModalOpen(false);
                setEditingStaffId(null);
                setNewStaff({ name: '', role: '', active: true });
              }}>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Full Name</label>
                    <input type="text" value={newStaff.name} onChange={e => setNewStaff({...newStaff, name: e.target.value})} className="field-input w-full" placeholder="e.g. John Doe" required />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Designation</label>
                    <input type="text" value={newStaff.role} onChange={e => setNewStaff({...newStaff, role: e.target.value})} className="field-input w-full" placeholder="e.g. Graphic Designer" required />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Shift Roster</label>
                    <select value={newStaff.shiftId || ''} onChange={e => setNewStaff({...newStaff, shiftId: e.target.value})} className="field-input w-full outline-none">
                      <option value="">Select Shift</option>
                      {shifts.map(s => <option key={s.id} value={s.id}>{s.name} ({s.startTime}-{s.endTime})</option>)}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Contact No.</label>
                    <input type="text" value={newStaff.phone || ''} onChange={e => setNewStaff({...newStaff, phone: e.target.value})} className="field-input w-full" placeholder="91XXXXXXXXXX" />
                  </div>
                  {editingStaffId && (
                    <div className="space-y-2 col-span-full">
                      <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Status</label>
                      <div className="flex gap-4">
                        <button 
                          type="button"
                          onClick={() => setNewStaff({...newStaff, active: true})}
                          className={cn(
                            "flex-1 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest border transition-all",
                            newStaff.active ? "bg-emerald-500/10 border-emerald-500 text-emerald-400" : "bg-white/5 border-white/10 text-white/40"
                          )}
                        >
                          Active
                        </button>
                        <button 
                          type="button"
                          onClick={() => setNewStaff({...newStaff, active: false})}
                          className={cn(
                            "flex-1 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest border transition-all",
                            !newStaff.active ? "bg-rose-500/10 border-rose-500 text-rose-400" : "bg-white/5 border-white/10 text-white/40"
                          )}
                        >
                          Inactive
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                <button type="submit" className="w-full py-4 gold-gradient text-brand-navy-dark rounded-2xl font-black uppercase text-xs tracking-widest shadow-xl mt-4">
                  {editingStaffId ? 'Confirm Changes' : 'Confirm Onboarding'}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Shift Modal */}
      <AnimatePresence>
        {isShiftModalOpen && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsShiftModalOpen(false)} className="absolute inset-0 bg-brand-navy-dark/90 backdrop-blur-xl" />
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="relative w-full max-w-lg navy-panel border border-white/10 rounded-[2.5rem] p-8">
              <h3 className="text-2xl font-black text-white uppercase tracking-tighter mb-8">Define Work Shift</h3>
              <form className="space-y-6" onSubmit={(e) => {
                e.preventDefault();
                staffService.addShift(newShift as any);
                setIsShiftModalOpen(false);
              }}>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Shift Name</label>
                  <input type="text" value={newShift.name} onChange={e => setNewShift({...newShift, name: e.target.value})} className="field-input w-full uppercase" placeholder="e.g. MORNING_SHIFT" required />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Start Time</label>
                    <input type="time" value={newShift.startTime} onChange={e => setNewShift({...newShift, startTime: e.target.value})} className="field-input w-full" required />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">End Time</label>
                    <input type="time" value={newShift.endTime} onChange={e => setNewShift({...newShift, endTime: e.target.value})} className="field-input w-full" required />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Grace Time (Mins)</label>
                    <input type="number" value={newShift.graceTime} onChange={e => setNewShift({...newShift, graceTime: Number(e.target.value)})} className="field-input w-full" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Geofence Radius (Mtrs)</label>
                    <input type="number" value={newShift.radius} onChange={e => setNewShift({...newShift, radius: Number(e.target.value)})} className="field-input w-full" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Location Latitude</label>
                    <input type="number" step="any" value={newShift.location?.lat || ''} onChange={e => setNewShift({...newShift, location: { ...newShift.location, lat: Number(e.target.value), lng: newShift.location?.lng || 0 }})} className="field-input w-full font-mono text-xs" placeholder="e.g. 28.5355" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Location Longitude</label>
                    <input type="number" step="any" value={newShift.location?.lng || ''} onChange={e => setNewShift({...newShift, location: { ...newShift.location, lng: Number(e.target.value), lat: newShift.location?.lat || 0 }})} className="field-input w-full font-mono text-xs" placeholder="e.g. 77.2639" />
                  </div>
                </div>
                <button type="submit" className="w-full py-4 gold-gradient text-brand-navy-dark rounded-2xl font-black uppercase text-xs tracking-widest shadow-xl">Create Roster Type</button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* Leave Modal */}
      <AnimatePresence>
        {isLeaveModalOpen && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsLeaveModalOpen(false)} className="absolute inset-0 bg-brand-navy-dark/90 backdrop-blur-xl" />
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="relative w-full max-w-lg navy-panel border border-white/10 rounded-[2.5rem] p-8">
              <h3 className="text-2xl font-black text-white uppercase tracking-tighter mb-8">Log Leave / Absence</h3>
              <form className="space-y-6" onSubmit={(e) => {
                e.preventDefault();
                const person = staff.find(s => s.id === newLeave.staffId);
                staffService.requestLeave({
                  ...newLeave as any,
                  staffName: person?.name || 'Unknown'
                });
                setIsLeaveModalOpen(false);
                setNewLeave({ 
                  staffId: '', 
                  startDate: format(new Date(), 'yyyy-MM-dd'), 
                  endDate: format(new Date(), 'yyyy-MM-dd'), 
                  reason: '', 
                  status: 'Pending' 
                });
              }}>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Select Personnel</label>
                  <select 
                    value={newLeave.staffId} 
                    onChange={e => setNewLeave({...newLeave, staffId: e.target.value})} 
                    className="field-input w-full outline-none"
                    required
                  >
                    <option value="">Choose Staff Member</option>
                    {staff.map(s => <option key={s.id} value={s.id}>{s.name} ({s.role})</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Start Date</label>
                    <input 
                      type="date" 
                      value={newLeave.startDate} 
                      onChange={e => setNewLeave({...newLeave, startDate: e.target.value})} 
                      className="field-input w-full" 
                      required 
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">End Date</label>
                    <input 
                      type="date" 
                      value={newLeave.endDate} 
                      onChange={e => setNewLeave({...newLeave, endDate: e.target.value})} 
                      className="field-input w-full" 
                      required 
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Reason / Note</label>
                  <input 
                    type="text" 
                    value={newLeave.reason} 
                    onChange={e => setNewLeave({...newLeave, reason: e.target.value})} 
                    className="field-input w-full" 
                    placeholder="e.g. Personal emergency, Sick Leave" 
                    required 
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Initial Status</label>
                  <select 
                    value={newLeave.status} 
                    onChange={e => setNewLeave({...newLeave, status: e.target.value as any})} 
                    className="field-input w-full outline-none"
                  >
                    <option value="Pending">Requested (Pending)</option>
                    <option value="Approved">Direct Approve</option>
                  </select>
                </div>
                <button type="submit" className="w-full py-4 gold-gradient text-brand-navy-dark rounded-2xl font-black uppercase text-xs tracking-widest shadow-xl">Confirm Leave Record</button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {staffToDelete && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setStaffToDelete(null)} className="absolute inset-0 bg-brand-navy-dark/95 backdrop-blur-2xl" />
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="relative w-full max-w-md navy-panel border border-white/10 rounded-[2.5rem] p-10 text-center space-y-6 shadow-2xl">
              <div className="w-20 h-20 rounded-full bg-rose-500/10 flex items-center justify-center mx-auto mb-2 border border-rose-500/20">
                <Trash2 className="w-10 h-10 text-rose-400" />
              </div>
              <div>
                <h3 className="text-2xl font-black text-white uppercase tracking-tighter mb-2">Confirm Removal</h3>
                <p className="text-xs text-slate-400 uppercase tracking-widest leading-loose">
                  Are you absolutely sure you want to remove <span className="text-white font-black">{staffToDelete.name}</span> from the personnel directory? This action will archive their history.
                </p>
              </div>
              <div className="flex gap-4">
                <button 
                  onClick={() => setStaffToDelete(null)}
                  className="flex-1 py-4 rounded-2xl bg-white/5 text-white/40 font-black uppercase text-[10px] tracking-widest hover:bg-white/10 transition-all border border-white/5"
                >
                  Cancel
                </button>
                <button 
                  onClick={() => {
                    staffService.deleteStaff(staffToDelete.id);
                    setStaffToDelete(null);
                  }}
                  className="flex-1 py-4 rounded-2xl bg-rose-500 text-white font-black uppercase text-[10px] tracking-widest shadow-xl shadow-rose-500/20 hover:scale-[1.02] active:scale-95 transition-all"
                >
                  Confirm Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Profile Drill-down Drawer */}
      <AnimatePresence>
        {selectedProfile && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedProfile(null)} className="fixed inset-0 bg-brand-navy-dark/95 z-[150] backdrop-blur-2xl" />
            <motion.div initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} className="fixed top-0 right-0 h-full w-full md:w-[60%] lg:w-[45%] xl:w-[40%] bg-brand-navy border-l border-white/10 z-[160] p-10 overflow-y-auto custom-scrollbar shadow-2xl">
              <div className="flex items-center justify-between mb-10">
                <button onClick={() => setSelectedProfile(null)} className="w-12 h-12 bg-white/5 rounded-2xl hover:bg-white/10 transition-all flex items-center justify-center group">
                  <X className="w-6 h-6 text-white/40 group-hover:text-white" />
                </button>
                <div className="flex items-center gap-3">
                  <div className="px-4 py-1.5 bg-brand-gold/10 border border-brand-gold/20 rounded-full flex items-center gap-2">
                    <ShieldCheck className="w-3.5 h-3.5 text-brand-gold" />
                    <span className="text-[9px] font-black text-brand-gold uppercase tracking-[0.2em]">Archival Duty Protocol</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-8 mb-12">
                <div className="w-28 h-28 rounded-[2.5rem] gold-gradient p-1 shrink-0 shadow-2xl relative">
                   <div className="absolute -bottom-2 -right-2 w-10 h-10 rounded-2xl bg-brand-navy border border-white/10 flex items-center justify-center shadow-lg">
                      <Star className="w-5 h-5 text-brand-gold fill-brand-gold" />
                   </div>
                  <div className="w-full h-full rounded-[2.4rem] bg-brand-navy flex items-center justify-center text-4xl font-black gold-text">
                    {selectedProfile.avatar || selectedProfile.name.charAt(0)}
                  </div>
                </div>
                <div>
                  <h3 className="text-4xl font-black text-white uppercase tracking-tighter mb-2">{selectedProfile.name}</h3>
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="text-sm font-black text-brand-gold/60 uppercase tracking-widest">{selectedProfile.role}</p>
                    <div className="w-1 h-1 rounded-full bg-white/20" />
                    <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                       <Clock className="w-3 h-3" />
                       Joined {format(selectedProfile.createdAt?.toDate?.() || new Date(), 'MMM yyyy')}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 mt-6">
                     <button className="text-[10px] font-black text-brand-gold uppercase tracking-widest hover:underline underline-offset-4 flex items-center gap-2">
                        <Phone className="w-3.5 h-3.5" />
                        {selectedProfile.phone}
                     </button>
                     <div className="w-px h-3 bg-white/5" />
                     <button className="text-[10px] font-black text-brand-gold uppercase tracking-widest hover:underline underline-offset-4 flex items-center gap-2">
                        <Mail className="w-3.5 h-3.5" />
                        Email Profile
                     </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 mb-10">
                 <div className="bg-white/2 border border-white/5 rounded-3xl p-6 relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-4 opacity-[0.03] group-hover:rotate-12 transition-transform">
                       <Zap className="w-12 h-12 text-emerald-400" />
                    </div>
                    <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-3">Efficiency Quotient</p>
                    <div className="flex items-end gap-2">
                       <h4 className="text-3xl font-black text-emerald-400">92%</h4>
                       <TrendingUp className="w-4 h-4 text-emerald-400 mb-1.5" />
                    </div>
                 </div>
                 <div className="bg-white/2 border border-white/5 rounded-3xl p-6 relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-4 opacity-[0.03] group-hover:-rotate-12 transition-transform">
                       <Navigation2 className="w-12 h-12 text-blue-400" />
                    </div>
                    <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-3">Duty Radius Sync</p>
                    <div className="flex items-end gap-2">
                       <h4 className="text-3xl font-black text-blue-400">100</h4>
                       <span className="text-[10px] font-black text-blue-400 mb-2 uppercase">Score</span>
                    </div>
                 </div>
              </div>

              <div className="space-y-12 pb-20">
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                     <h4 className="text-[11px] font-black text-white uppercase tracking-[0.2em] flex items-center gap-2">
                        <Layout className="w-4 h-4 text-brand-gold" />
                        Quick Command Central
                     </h4>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <button 
                      onClick={async () => {
                        const rec = attendance.find(a => a.staffId === selectedProfile.id && a.date === format(new Date(), 'yyyy-MM-dd'));
                        if (rec) {
                          const pings = await staffService.getAttendancePings(rec.id);
                          setLocationPings(pings);
                          setIsMapOpen(true);
                        } else {
                          alert("No live duty record found for trajectory mapping");
                        }
                      }}
                      className="group p-6 navy-panel border border-brand-gold/20 hover:bg-brand-gold/5 rounded-[2.5rem] text-left transition-all hover:scale-[1.02]"
                    >
                      <MapPin className="w-8 h-8 text-brand-gold mb-4 group-hover:scale-110 transition-transform" />
                      <p className="text-[11px] font-black text-white uppercase tracking-widest mb-1">Live Trajectory</p>
                      <p className="text-[8px] text-brand-gold/60 uppercase font-black tracking-tight">Active Satellite Ping</p>
                    </button>
                    
                    <button 
                      onClick={() => {
                        setEditingStaffId(selectedProfile.id);
                        setNewStaff({
                          name: selectedProfile.name,
                          role: selectedProfile.role,
                          phone: selectedProfile.phone,
                          shiftId: selectedProfile.shiftId,
                          active: selectedProfile.active
                        });
                        setIsStaffModalOpen(true);
                      }}
                      className="group p-6 navy-panel border border-white/10 hover:border-white/20 rounded-[2.5rem] text-left transition-all hover:scale-[1.02]"
                    >
                      <Settings className="w-8 h-8 text-white/40 mb-4 group-hover:rotate-45 transition-transform" />
                      <p className="text-[11px] font-black text-white uppercase tracking-widest mb-1">Edit Registry</p>
                      <p className="text-[8px] text-slate-500 uppercase font-black tracking-tight">Modify Core Parameters</p>
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-6">
                    <h4 className="text-[11px] font-black text-white uppercase tracking-[0.2em] flex items-center gap-2">
                       <CalendarIcon className="w-4 h-4 text-brand-gold" />
                       Duty Ledger Matrix
                    </h4>
                    <div className="flex gap-2">
                       {['Present', 'Late', 'Absent'].map(s => (
                          <div key={s} className="flex items-center gap-1.5">
                             <div className={cn(
                                "w-1.5 h-1.5 rounded-full",
                                s === 'Present' ? 'bg-emerald-500' : s === 'Late' ? 'bg-amber-500' : 'bg-rose-500'
                             )} />
                             <span className="text-[7px] text-slate-500 font-black uppercase">{s}</span>
                          </div>
                       ))}
                    </div>
                  </div>
                  
                  <div className="p-8 bg-white/2 rounded-[3rem] border border-white/5">
                    <Calendar 
                      onChange={(d) => setCalendarDate(d as Date)} 
                      value={calendarDate}
                      className="staff-drilldown-calendar w-full border-none bg-transparent"
                      tileClassName={({ date }) => {
                        const rec = staffHistory.find(h => h.date === format(date, 'yyyy-MM-dd'));
                        if (rec) {
                          if (rec.status === 'Present') return 'calendar-tile-present';
                          if (rec.status === 'Late') return 'calendar-tile-late';
                          if (rec.status === 'Absent') return 'calendar-tile-absent';
                          if (rec.status === 'On Leave') return 'calendar-tile-leave';
                        }
                        return '';
                      }}
                    />
                  </div>

                  {/* Day Drill-down Panel */}
                  <AnimatePresence mode="wait">
                    {selectedDayDetails ? (
                      <motion.div 
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="mt-6 p-8 navy-panel border border-brand-gold/20 rounded-[2rem] bg-brand-gold/[0.03] space-y-6"
                      >
                        <div className="flex items-center justify-between">
                          <h5 className="text-xs font-black text-white uppercase tracking-widest flex items-center gap-2">
                             <div className={cn(
                               "w-2 h-2 rounded-full",
                               selectedDayDetails.status === 'Present' ? 'bg-emerald-500' :
                               selectedDayDetails.status === 'Late' ? 'bg-amber-500' : 'bg-rose-500'
                             )} />
                             {format(calendarDate, 'EEEE, MMM dd')}
                          </h5>
                          <span className="text-[10px] font-black text-brand-gold uppercase tracking-[0.2em]">{selectedDayDetails.status}</span>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <p className="text-[8px] text-slate-500 font-bold uppercase tracking-widest">Punch In</p>
                            <p className="text-sm font-black text-white">{selectedDayDetails.checkIn ? format(selectedDayDetails.checkIn.toDate(), 'hh:mm a') : '--:--'}</p>
                          </div>
                          <div className="space-y-1">
                            <p className="text-[8px] text-slate-500 font-bold uppercase tracking-widest">Punch Out</p>
                            <p className="text-sm font-black text-white">{selectedDayDetails.checkOut ? format(selectedDayDetails.checkOut.toDate(), 'hh:mm a') : 'INC'}</p>
                          </div>
                        </div>

                        {selectedDayDetails.breaks.length > 0 && (
                          <div className="space-y-3 pt-4 border-t border-white/5">
                            <p className="text-[8px] text-slate-500 font-bold uppercase tracking-widest mb-2 flex items-center gap-2">
                              Perspective Break Logs
                              <Coffee className="w-2 h-2" />
                            </p>
                            <div className="space-y-2">
                              {selectedDayDetails.breaks.map((b: any, i: number) => (
                                <div key={i} className="flex items-center justify-between text-[10px] bg-white/5 px-4 py-2 rounded-xl">
                                  <span className="text-white/40 font-bold uppercase">Break {i+1}</span>
                                  <span className="text-blue-400 font-black">
                                    {b.start ? format(b.start.toDate(), 'hh:mm a') : '--'} - {b.end ? format(b.end.toDate(), 'hh:mm a') : '--'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {selectedDayDetails.remarks && (
                          <div className="pt-4 border-t border-white/5">
                            <p className="text-[8px] text-slate-500 font-bold uppercase tracking-widest mb-2">Auditor Remarks</p>
                            <p className="text-[10px] text-slate-400 font-medium italic leading-relaxed bg-white/5 p-4 rounded-2xl border border-white/5">
                              "{selectedDayDetails.remarks}"
                            </p>
                          </div>
                        )}
                      </motion.div>
                    ) : (
                      <motion.div 
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="mt-6 p-8 border border-dashed border-white/10 rounded-[2rem] text-center"
                      >
                        <p className="text-[10px] font-black text-white/20 uppercase tracking-widest">Select a marked date to view logs</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="pt-8 border-t border-white/5">
                   <div className="flex items-center justify-between mb-6">
                    <h4 className="text-[10px] font-black text-brand-gold uppercase tracking-[0.2em] flex items-center gap-2">
                       <History className="w-4 h-4" />
                       Punch Sessions Ledger ({format(calendarDate, 'MMM dd')})
                     </h4>
                     {attendanceLogs.length > 0 && (
                       <div className="px-4 py-1.5 bg-brand-gold/10 border border-brand-gold/20 rounded-full">
                         <p className="text-[10px] font-black text-brand-gold uppercase tracking-widest">
                           Total: {attendanceLogs.reduce((acc, log) => acc + log.duration, 0).toFixed(2)} Hrs
                         </p>
                       </div>
                     )}
                   </div>

                   <div className="navy-panel border border-white/5 rounded-[2rem] overflow-hidden">
                     <table className="w-full text-left border-collapse">
                       <thead>
                         <tr className="bg-white/2 border-b border-white/5 text-[8px] font-black text-slate-500 uppercase tracking-[0.2em]">
                           <th className="px-6 py-4">In / Out Time</th>
                           <th className="px-6 py-4 text-center">Duration</th>
                           <th className="px-6 py-4 text-right">Verification</th>
                         </tr>
                       </thead>
                       <tbody className="divide-y divide-white/5">
                         {attendanceLogs.map((log, i) => (
                           <tr key={log.id} className="group hover:bg-white/[0.02] transition-colors">
                             <td className="px-6 py-5">
                               <div className="flex flex-col gap-1">
                                 <div className="flex items-center gap-2">
                                   <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                   <span className="text-xs font-black text-white">{format(log.punchIn.toDate(), 'hh:mm a')}</span>
                                 </div>
                                 <div className="flex items-center gap-2">
                                   <div className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                   <span className="text-[10px] font-bold text-slate-400">
                                     {log.punchOut ? format(log.punchOut.toDate(), 'hh:mm a') : 'Ongoing...'}
                                   </span>
                                 </div>
                                 <div className="text-[8px] text-slate-500 font-bold uppercase tracking-widest mt-1">
                                   Identity: Session {attendanceLogs.length - i}
                                 </div>
                               </div>
                             </td>
                             <td className="px-6 py-5 text-center">
                               <span className="text-xs font-mono font-black text-brand-gold">
                                 {log.duration.toFixed(2)} <span className="text-[8px] uppercase tracking-tighter">Hrs</span>
                               </span>
                             </td>
                             <td className="px-6 py-5 text-right">
                               <div className="flex flex-col items-end gap-2 text-right">
                                 {log.locationIn && (
                                   <button 
                                     onClick={() => window.open(`https://www.google.com/maps?q=${log.locationIn.lat},${log.locationIn.lng}`, '_blank')}
                                     className="text-[8px] font-black text-brand-gold/40 hover:text-brand-gold uppercase flex items-center gap-1 group/map"
                                   >
                                     <MapPin className="w-2.5 h-2.5" /> 
                                     Check-in
                                   </button>
                                 )}
                                 {log.locationOut && (
                                   <button 
                                     onClick={() => window.open(`https://www.google.com/maps?q=${log.locationOut.lat},${log.locationOut.lng}`, '_blank')}
                                     className="text-[8px] font-black text-brand-gold/40 hover:text-brand-gold uppercase flex items-center gap-1 group/map"
                                   >
                                     <MapPin className="w-2.5 h-2.5" /> 
                                     Check-out
                                   </button>
                                 )}
                                 <span className="text-[7px] font-black uppercase text-emerald-500/60 tracking-widest">Email Verified</span>
                               </div>
                             </td>
                           </tr>
                         ))}
                       </tbody>
                       {attendanceLogs.length > 0 && (
                         <tfoot>
                           <tr className="bg-brand-gold/[0.03] border-t border-brand-gold/10">
                             <td colSpan={2} className="px-6 py-4">
                               <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Daily Cumulative Duty</p>
                             </td>
                             <td className="px-6 py-4 text-right">
                               <p className="text-sm font-black text-brand-gold">
                                 {attendanceLogs.reduce((acc, log) => acc + log.duration, 0).toFixed(2)} <span className="text-[10px] uppercase">Hrs</span>
                               </p>
                             </td>
                           </tr>
                         </tfoot>
                       )}
                     </table>
                     {attendanceLogs.length === 0 && (
                       <div className="py-12 text-center">
                         <p className="text-[10px] text-slate-500 uppercase italic tracking-widest">No detailed session logs found for this date</p>
                       </div>
                     )}
                   </div>
                </div>

                <div className="pt-8 border-t border-white/5">
                   <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] mb-6 flex items-center gap-2">
                    <History className="w-4 h-4" />
                    Daily Attendance Ledger (History)
                  </h4>
                  <div className="navy-panel border border-white/5 rounded-[2rem] overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-white/2 border-b border-white/5 text-[8px] font-black text-slate-500 uppercase tracking-[0.2em]">
                          <th className="px-6 py-4">Date</th>
                          <th className="px-6 py-4 text-center">Duty Status</th>
                          <th className="px-6 py-4 text-right">In/Out Times</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {staffHistory.slice(0, 15).map((log, i) => (
                          <tr key={i} className="group hover:bg-white/[0.02] transition-colors cursor-pointer" onClick={() => setCalendarDate(new Date(log.date))}>
                            <td className="px-6 py-5">
                              <p className="text-sm font-black text-white uppercase tracking-tight">{format(new Date(log.date), 'dd MMM yyyy')}</p>
                              <p className="text-[8px] text-slate-500 uppercase tracking-widest font-black flex items-center gap-1">
                                {format(new Date(log.date), 'EEEE')}
                                {isSameDay(new Date(log.date), new Date()) && <span className="text-brand-gold ml-1">Today</span>}
                              </p>
                            </td>
                            <td className="px-6 py-5 text-center">
                              <div className={cn(
                                "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[8px] font-black uppercase tracking-widest",
                                log.status === 'Present' ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" :
                                log.status === 'Late' ? "bg-amber-500/10 text-amber-500 border border-amber-500/20" :
                                log.status === 'Absent' ? "bg-rose-500/10 text-rose-400 border border-rose-500/20" :
                                "bg-white/5 text-slate-400 border border-white/10"
                              )}>
                                <div className={cn("w-1 h-1 rounded-full",
                                  log.status === 'Present' ? "bg-emerald-400" :
                                  log.status === 'Late' ? "bg-amber-500" :
                                  log.status === 'Absent' ? "bg-rose-400" : "bg-slate-500"
                                )} />
                                {log.status}
                              </div>
                            </td>
                            <td className="px-6 py-5 text-right">
                              <div className="flex flex-col items-end gap-1">
                                <p className="text-[10px] font-mono text-brand-gold font-bold">
                                  {log.checkIn ? format(log.checkIn.toDate(), 'hh:mm a') : '--:--'}
                                </p>
                                <p className="text-[10px] font-mono text-white/40 font-bold">
                                  {log.checkOut ? format(log.checkOut.toDate(), 'hh:mm a') : 'INC'}
                                </p>
                                {log.totalWorkingHours > 0 && (
                                  <span className="text-[7px] text-slate-600 font-black uppercase tracking-widest">
                                    {log.totalWorkingHours.toFixed(2)} Hrs Logged
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {staffHistory.length === 0 && (
                      <div className="py-12 text-center">
                        <p className="text-[10px] text-slate-500 uppercase italic tracking-widest">No historical logs found</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AuditEditor 
        selectedAttendance={selectedAttendance} 
        setSelectedAttendance={setSelectedAttendance} 
        staffService={staffService} 
      />
      
      <ManualLogModal 
        isManualModalOpen={isManualModalOpen} 
        setIsManualModalOpen={setIsManualModalOpen} 
        staff={staff} 
        setNewStaff={setNewStaff} 
        newStaff={newStaff} 
        staffService={staffService} 
      />

      <AnimatePresence>
        {isMapOpen && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 md:p-12">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsMapOpen(false)} className="absolute inset-0 bg-brand-navy-dark/95 backdrop-blur-2xl" />
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="relative w-full max-w-6xl navy-panel border border-white/10 rounded-[3rem] h-full flex flex-col overflow-hidden shadow-2xl">
              <div className="p-8 border-b border-white/5 flex items-center justify-between">
                <div>
                  <h3 className="text-2xl font-black text-white uppercase tracking-tighter">Real-time Location Insight</h3>
                  <p className="text-[10px] text-brand-gold uppercase tracking-[0.3em] font-black italic mt-1">Satellite Mapping Service</p>
                </div>
                <button onClick={() => setIsMapOpen(false)} className="w-12 h-12 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors">
                  <XCircle className="w-6 h-6 text-white/40" />
                </button>
              </div>
              <div className="flex-1 p-2">
                <StaffMap staff={staff} attendance={attendance} shifts={shifts} pings={locationPings} />
              </div>
              <div className="p-6 bg-white/2 border-t border-white/5 flex items-center justify-center gap-8">
                <button 
                  onClick={() => setLocationPings([])} 
                  className="absolute left-8 text-[8px] font-black uppercase text-white/20 hover:text-white transition-colors"
                >
                  Clear Trail Overlay
                </button>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]" />
                  <span className="text-[10px] font-black text-white/60 uppercase tracking-widest">Within Geofence</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.5)] animate-pulse" />
                  <span className="text-[10px] font-black text-white/60 uppercase tracking-widest">Outside Geofence</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-brand-gold/40 border border-brand-gold" />
                  <span className="text-[10px] font-black text-white/60 uppercase tracking-widest">Shift Radius</span>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

{/* Shared Modal Components for Portals */}
const AuditEditor = ({ selectedAttendance, setSelectedAttendance, staffService }: any) => {
  const [editedRecord, setEditedRecord] = useState<any>(null);

  useEffect(() => {
    if (selectedAttendance) {
      setEditedRecord({
        ...selectedAttendance,
        checkInTime: timestampToTime(selectedAttendance.checkIn),
        checkOutTime: timestampToTime(selectedAttendance.checkOut)
      });
    }
  }, [selectedAttendance]);

  if (!editedRecord) return null;

  return (
    <AnimatePresence>
      {selectedAttendance && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedAttendance(null)} className="absolute inset-0 bg-brand-navy-dark/95 backdrop-blur-2xl" />
          <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="relative w-full max-w-lg navy-panel border border-white/10 rounded-[2.5rem] p-10 overflow-hidden shadow-2xl">
            <div className="absolute top-0 left-0 w-full h-1 gold-gradient" />
            <div className="flex items-center justify-between mb-8">
              <div>
                <h3 className="text-2xl font-black text-white uppercase tracking-tighter">Audit Adjustment</h3>
                <p className="text-[10px] text-brand-gold uppercase font-black tracking-widest mt-1">Manual Override Protocol</p>
              </div>
              <button onClick={() => setSelectedAttendance(null)} className="p-3 bg-white/5 rounded-2xl hover:bg-white/10 transition-all">
                <X className="w-5 h-5 text-white/40" />
              </button>
            </div>

            <form className="space-y-6" onSubmit={async (e) => {
              e.preventDefault();
              const updateData = {
                ...editedRecord,
                checkIn: timeToTimestamp(editedRecord.checkInTime, editedRecord.date),
                checkOut: timeToTimestamp(editedRecord.checkOutTime, editedRecord.date),
                manualOverride: true,
                verifiedBy: 'Administrator'
              };
              delete updateData.checkInTime;
              delete updateData.checkOutTime;
              
              await staffService.updateAttendance(editedRecord.id, updateData);
              setSelectedAttendance(null);
            }}>
              <div className="space-y-4">
                <div className="p-6 bg-white/5 rounded-3xl border border-white/5 flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl gold-gradient flex items-center justify-center text-brand-navy-dark font-black">
                    {editedRecord.staffName.charAt(0)}
                  </div>
                  <div>
                    <p className="text-sm text-white font-black uppercase tracking-tight">{editedRecord.staffName}</p>
                    <p className="text-[8px] text-slate-500 uppercase font-black">Log Date: {editedRecord.date}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Check In Time</label>
                    <input 
                      type="time"
                      value={editedRecord.checkInTime || ''}
                      onChange={e => setEditedRecord({...editedRecord, checkInTime: e.target.value})}
                      className="field-input w-full outline-none"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Check Out Time</label>
                    <input 
                      type="time"
                      value={editedRecord.checkOutTime || ''}
                      onChange={e => setEditedRecord({...editedRecord, checkOutTime: e.target.value})}
                      className="field-input w-full outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Force Duty Status</label>
                  <select 
                    value={editedRecord.status} 
                    onChange={e => setEditedRecord({...editedRecord, status: e.target.value as any})}
                    className="field-input w-full outline-none"
                  >
                    <option value="Present">Present</option>
                    <option value="Late">Late</option>
                    <option value="Half Day">Half Day</option>
                    <option value="Absent">Absent</option>
                    <option value="Overtime">Overtime</option>
                    <option value="On Leave">On Leave</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Auditor Justification</label>
                  <textarea 
                    value={editedRecord.remarks || ''} 
                    onChange={e => setEditedRecord({...editedRecord, remarks: e.target.value})}
                    className="field-input w-full min-h-[100px] py-4"
                    placeholder="Reason for manual modification..."
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <button type="button" onClick={() => setSelectedAttendance(null)} className="py-4 bg-white/5 text-white/40 rounded-2xl font-black uppercase text-[10px] tracking-widest">Cancel</button>
                <button type="submit" className="py-4 gold-gradient text-brand-navy-dark rounded-2xl font-black uppercase text-[10px] tracking-widest shadow-xl">Apply Audit</button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

const ManualLogModal = ({ isManualModalOpen, setIsManualModalOpen, staff, setNewStaff, newStaff, staffService }: any) => (
  <AnimatePresence>
    {isManualModalOpen && (
      <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsManualModalOpen(false)} className="absolute inset-0 bg-brand-navy-dark/95 backdrop-blur-2xl" />
        <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="relative w-full max-w-lg navy-panel border border-white/10 rounded-[2.5rem] p-10 overflow-hidden shadow-2xl">
          <div className="absolute top-0 left-0 w-full h-1 bg-emerald-500" />
          <div className="flex items-center justify-between mb-8">
            <div>
              <h3 className="text-2xl font-black text-white uppercase tracking-tighter">Personnel Manual Log</h3>
              <p className="text-[10px] text-emerald-400 uppercase font-black tracking-widest mt-1">Direct Database Entry</p>
            </div>
            <button onClick={() => setIsManualModalOpen(false)} className="p-3 bg-white/5 rounded-2xl hover:bg-white/10 transition-all">
              <X className="w-5 h-5 text-white/40" />
            </button>
          </div>

          <form className="space-y-6" onSubmit={async (e) => {
            e.preventDefault();
            const dateStr = newStaff.date || format(new Date(), 'yyyy-MM-dd');
            const logData = {
              ...newStaff,
              checkIn: timeToTimestamp(newStaff.checkInTime, dateStr),
              checkOut: timeToTimestamp(newStaff.checkOutTime, dateStr),
              date: dateStr,
              manualOverride: true,
              verifiedBy: 'Administrator'
            };
            delete logData.checkInTime;
            delete logData.checkOutTime;
            
            await staffService.manualAttendance(logData);
            setIsManualModalOpen(false);
          }}>
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Target Individual</label>
                <select 
                  onChange={e => {
                    const s = staff.find((st:any) => st.id === e.target.value);
                    if (s) setNewStaff({ 
                      staffId: s.id, 
                      staffName: s.name, 
                      status: 'Present',
                      date: format(new Date(), 'yyyy-MM-dd'),
                      checkInTime: format(new Date(), 'HH:mm')
                    } as any);
                  }}
                  className="field-input w-full outline-none"
                  required
                >
                  <option value="">Choose Personnel...</option>
                  {staff.map((s:any) => <option key={s.id} value={s.id}>{s.name} ({s.role})</option>)}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Duty Status</label>
                  <select 
                    value={newStaff.status}
                    onChange={e => setNewStaff({...newStaff, status: e.target.value as any})}
                    className="field-input w-full outline-none"
                  >
                    <option value="Present">Present</option>
                    <option value="Late">Late</option>
                    <option value="Half Day">Half Day</option>
                    <option value="Absent">Absent</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Record Date</label>
                  <input 
                    type="date" 
                    value={newStaff.date || format(new Date(), 'yyyy-MM-dd')}
                    onChange={e => setNewStaff({...newStaff, date: e.target.value})}
                    className="field-input w-full outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Check In Time</label>
                  <input 
                    type="time"
                    value={newStaff.checkInTime || ''}
                    onChange={e => setNewStaff({...newStaff, checkInTime: e.target.value} as any)}
                    className="field-input w-full outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Check Out Time</label>
                  <input 
                    type="time"
                    value={newStaff.checkOutTime || ''}
                    onChange={e => setNewStaff({...newStaff, checkOutTime: e.target.value} as any)}
                    className="field-input w-full outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-bold text-white/40 uppercase tracking-widest ml-1">Entry Reason</label>
                <textarea 
                  value={newStaff.remarks || ''}
                  onChange={e => setNewStaff({...newStaff, remarks: e.target.value})}
                  className="field-input w-full min-h-[100px] py-4"
                  placeholder="Justification for manual database entry..."
                  required
                />
              </div>
            </div>

            <button type="submit" className="w-full py-5 gold-gradient text-brand-navy-dark rounded-[2rem] font-black uppercase text-xs tracking-widest shadow-2xl hover:translate-y-[-2px] transition-transform">Commit Log Entry</button>
          </form>
        </motion.div>
      </div>
    )}
  </AnimatePresence>
);
