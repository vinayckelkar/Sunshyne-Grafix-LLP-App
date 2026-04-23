import { 
  collection, 
  doc, 
  onSnapshot, 
  query, 
  orderBy, 
  addDoc, 
  updateDoc, 
  serverTimestamp, 
  getDocs, 
  where,
  deleteDoc,
  Timestamp,
  getDoc,
  limit
} from 'firebase/firestore';
import { 
  ref, 
  uploadBytesResumable, 
  getDownloadURL 
} from 'firebase/storage';
import { db, storage } from '../lib/firebase';

// Helper for Geofencing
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

export interface Staff {
  id: string;
  name: string;
  role: string;
  email?: string;
  phone?: string;
  active: boolean;
  shiftId?: string;
  avatar?: string;
  location?: { lat: number; lng: number };
  lastActive?: any;
  createdAt?: any;
}

export interface Shift {
  id: string;
  name: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  graceTime: number; // minutes
  halfDayThreshold: number; // hours
  location?: { lat: number; lng: number };
  radius?: number; // meters
}

export interface Attendance {
  id: string;
  staffId: string;
  staffName: string;
  date: string; // YYYY-MM-DD
  checkIn: any;
  checkOut: any;
  status: 'Present' | 'Absent' | 'Late' | 'Half Day' | 'On Leave' | 'On Break' | 'Overtime' | 'Clocked Out';
  checkInLocation?: { lat: number; lng: number };
  checkOutLocation?: { lat: number; lng: number };
  liveLocation?: { lat: number; lng: number };
  totalWorkingHours?: number;
  breaks: { start: any; end: any | null }[];
  isGeoFenced?: boolean;
  lastPing?: any;
  remarks?: string;
  manualOverride?: boolean;
  verifiedBy?: string;
}

export interface AttendanceLog {
  id: string;
  staffId: string;
  email: string;
  date: string;
  punchIn: any;
  punchOut: any | null;
  duration: number; // hours
  locationIn: { lat: number; lng: number } | null;
  locationOut: { lat: number; lng: number } | null;
}

export interface Leave {
  id: string;
  staffId: string;
  staffName: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  reason: string;
  status: 'Approved' | 'Pending' | 'Rejected';
  createdAt: any;
}

const STAFF_COLLECTION = 'staff';
const ATTENDANCE_COLLECTION = 'attendance';
const ATT_LOGS_COLLECTION = 'attendance_logs';
const SHIFTS_COLLECTION = 'shifts';
const LEAVES_COLLECTION = 'leaves';
const PINGS_SUBCOLLECTION = 'pings';

// Utility to remove undefined values for Firestore
const clean = (obj: any) => {
  const newObj = { ...obj };
  Object.keys(newObj).forEach(key => (newObj[key] === undefined || newObj[key] === null) && delete newObj[key]);
  return newObj;
};

export const staffService = {
  // Staff Methods
  subscribeToStaff: (callback: (staff: Staff[]) => void) => {
    const q = query(collection(db, STAFF_COLLECTION), orderBy('name'));
    return onSnapshot(q, (snapshot) => {
      const staff = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Staff));
      callback(staff);
    });
  },

  addStaff: (staff: Omit<Staff, 'id'>) => {
    return addDoc(collection(db, STAFF_COLLECTION), clean({
      ...staff,
      active: true,
      joinedAt: serverTimestamp()
    }));
  },

  updateStaff: (id: string, data: Partial<Staff>) => {
    return updateDoc(doc(db, STAFF_COLLECTION, id), clean(data));
  },

  deleteStaff: (id: string) => {
    return deleteDoc(doc(db, STAFF_COLLECTION, id));
  },

  // Shift Methods
  subscribeToShifts: (callback: (shifts: Shift[]) => void) => {
    const q = query(collection(db, SHIFTS_COLLECTION), orderBy('name'));
    return onSnapshot(q, (snapshot) => {
      const shifts = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Shift));
      callback(shifts);
    });
  },

  addShift: (shift: Omit<Shift, 'id'>) => {
    return addDoc(collection(db, SHIFTS_COLLECTION), shift);
  },

  updateShift: (id: string, data: Partial<Shift>) => {
    return updateDoc(doc(db, SHIFTS_COLLECTION, id), data);
  },

  // Attendance Methods
  subscribeToTodayAttendance: (callback: (attendance: Attendance[]) => void) => {
    const today = new Date().toISOString().split('T')[0];
    const q = query(
      collection(db, ATTENDANCE_COLLECTION), 
      where('date', '==', today)
    );
    return onSnapshot(q, (snapshot) => {
      const items = snapshot.docs.map(doc => ({ 
        id: doc.id, 
        ...doc.data() 
      } as Attendance));
      callback(items);
    });
  },

  getAttendanceHistory: async (staffId: string) => {
    const q = query(
      collection(db, ATTENDANCE_COLLECTION), 
      where('staffId', '==', staffId),
      orderBy('date', 'desc')
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Attendance));
  },

  manualAttendance: async (data: Partial<Attendance>) => {
    const today = data.date || new Date().toISOString().split('T')[0];
    return addDoc(collection(db, ATTENDANCE_COLLECTION), clean({
      ...data,
      date: today,
      manualOverride: true,
      verifiedBy: 'Admin',
      breaks: data.breaks || []
    }));
  },

  updateAttendance: async (id: string, data: Partial<Attendance>) => {
    return updateDoc(doc(db, ATTENDANCE_COLLECTION, id), clean(data));
  },

  getAttendancePings: async (attendanceId: string) => {
    const q = query(
      collection(db, `${ATTENDANCE_COLLECTION}/${attendanceId}/${PINGS_SUBCOLLECTION}`),
      orderBy('timestamp', 'asc')
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  },

  recordCheckIn: async (staffId: string, staffName: string, staffEmail: string, location?: { lat: number; lng: number }) => {
    const today = new Date().toISOString().split('T')[0];
    
    // Check if already checked in and NOT checked out (Multi-punch constraints)
    const qOpen = query(
      collection(db, ATT_LOGS_COLLECTION),
      where('staffId', '==', staffId),
      where('punchOut', '==', null)
    );
    const openSessions = await getDocs(qOpen);
    if (!openSessions.empty) throw new Error('Active session found. Please punch out first.');

    const staffDoc = await getDoc(doc(db, STAFF_COLLECTION, staffId));

    // Logic for Status (Original daily summary update)
    const qToday = query(
      collection(db, ATTENDANCE_COLLECTION), 
      where('staffId', '==', staffId),
      where('date', '==', today)
    );
    const todaySummary = await getDocs(qToday);
    
    // Create Session Log
    await addDoc(collection(db, ATT_LOGS_COLLECTION), {
      staffId,
      email: staffEmail,
      date: today,
      punchIn: serverTimestamp(),
      punchOut: null,
      duration: 0,
      locationIn: location || null,
      locationOut: null
    });

    // Handle Daily Summary Record
    if (todaySummary.empty) {
      // Fetch shift info for status logic
      let shiftInfo: Shift | null = null;
      if (staffDoc.exists() && staffDoc.data().shiftId) {
        const shiftDoc = await getDoc(doc(db, SHIFTS_COLLECTION, staffDoc.data().shiftId));
        if (shiftDoc.exists()) shiftInfo = { id: shiftDoc.id, ...shiftDoc.data() } as Shift;
      }

      let status: Attendance['status'] = 'Present';
      let isGeoFenced = true;

      if (shiftInfo) {
        const [sHour, sMin] = shiftInfo.startTime.split(':').map(Number);
        const now = new Date();
        const shiftStart = new Date();
        shiftStart.setHours(sHour, sMin, 0, 0);
        
        if (now.getTime() > shiftStart.getTime() + (shiftInfo.graceTime * 60000)) {
          status = 'Late';
        }

        if (shiftInfo.location && location) {
          const dist = calculateDistance(location.lat, location.lng, shiftInfo.location.lat, shiftInfo.location.lng);
          isGeoFenced = dist <= shiftInfo.radius!;
        }
      }

      return addDoc(collection(db, ATTENDANCE_COLLECTION), {
        staffId,
        staffName,
        date: today,
        checkIn: serverTimestamp(),
        checkOut: null,
        status,
        checkInLocation: location || null,
        breaks: [],
        isGeoFenced
      });
    } else {
      // Just update summary status if person was previously marked clock-out but re-punches
      const summaryId = todaySummary.docs[0].id;
      return updateDoc(doc(db, ATTENDANCE_COLLECTION, summaryId), {
        status: todaySummary.docs[0].data().status === 'Clocked Out' ? 'Present' : todaySummary.docs[0].data().status,
        checkOut: null
      });
    }
  },

  recordCheckOut: async (attendanceId: string, location?: { lat: number; lng: number }) => {
    const attDoc = await getDoc(doc(db, ATTENDANCE_COLLECTION, attendanceId));
    if (!attDoc.exists()) throw new Error('Attendance record not found');
    const attData = attDoc.data() as Attendance;

    // 1. Update Latest Attendance Log (Session)
    const qSession = query(
      collection(db, ATT_LOGS_COLLECTION),
      where('staffId', '==', attData.staffId),
      where('punchOut', '==', null),
      limit(1)
    );
    const sessionSnap = await getDocs(qSession);
    let sessionDurationHrs = 0;

    if (!sessionSnap.empty) {
      const sessionDoc = sessionSnap.docs[0];
      const sessData = sessionDoc.data();
      const pIn = sessData.punchIn.toDate();
      const now = new Date();
      sessionDurationHrs = (now.getTime() - pIn.getTime()) / (1000 * 60 * 60);

      await updateDoc(doc(db, ATT_LOGS_COLLECTION, sessionDoc.id), {
        punchOut: serverTimestamp(),
        locationOut: location || null,
        duration: sessionDurationHrs
      });
    }

    // 2. Update Daily Summary
    const now = new Date();
    
    // Calculate total duration from ALL sessions today
    const qAllLogs = query(
      collection(db, ATT_LOGS_COLLECTION),
      where('staffId', '==', attData.staffId),
      where('date', '==', attData.date)
    );
    const allLogsSnap = await getDocs(qAllLogs);
    let totalNetWorkingMs = 0;
    allLogsSnap.docs.forEach(d => {
      const log = d.data();
      if (log.punchIn && log.punchOut) {
        totalNetWorkingMs += (log.punchOut.toMillis() - log.punchIn.toMillis());
      } else if (log.punchIn && !log.punchOut) {
        totalNetWorkingMs += (now.getTime() - log.punchIn.toMillis());
      }
    });

    const netWorkingHours = totalNetWorkingMs / (1000 * 60 * 60);

    // Fetch shift info for precise half-day threshold
    let threshold = 4;
    const staffDoc = await getDoc(doc(db, STAFF_COLLECTION, attData.staffId));
    if (staffDoc.exists() && staffDoc.data().shiftId) {
      const shiftDoc = await getDoc(doc(db, SHIFTS_COLLECTION, staffDoc.data().shiftId));
      if (shiftDoc.exists()) threshold = shiftDoc.data().halfDayThreshold || 4;
    }

    let finalStatus = attData.status === 'Clocked Out' ? 'Present' : attData.status;
    if (netWorkingHours < threshold) finalStatus = 'Half Day';
    else if (finalStatus === 'Half Day' && netWorkingHours >= threshold) finalStatus = 'Present';

    return updateDoc(doc(db, ATTENDANCE_COLLECTION, attendanceId), {
      checkOut: serverTimestamp(),
      checkOutLocation: location || null,
      totalWorkingHours: netWorkingHours,
      status: finalStatus
    });
  },

  subscribeToTodayAttendanceLogs: (callback: (logs: AttendanceLog[]) => void) => {
    const today = new Date().toISOString().split('T')[0];
    const q = query(
      collection(db, ATT_LOGS_COLLECTION),
      where('date', '==', today),
      orderBy('punchIn', 'asc')
    );
    return onSnapshot(q, (snapshot) => {
      const items = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as AttendanceLog));
      callback(items);
    });
  },

  subscribeToAllAttendanceLogs: (callback: (logs: AttendanceLog[]) => void) => {
    const q = query(
      collection(db, ATT_LOGS_COLLECTION),
      orderBy('date', 'desc'),
      orderBy('punchIn', 'desc')
    );
    return onSnapshot(q, (snapshot) => {
      const items = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as AttendanceLog));
      callback(items);
    });
  },

  getAttendanceLogs: async (staffId: string, date: string) => {
    const q = query(
      collection(db, ATT_LOGS_COLLECTION),
      where('staffId', '==', staffId),
      where('date', '==', date),
      orderBy('punchIn', 'asc')
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AttendanceLog));
  },

  recordBreakStart: async (attendanceId: string) => {
    const docRef = doc(db, ATTENDANCE_COLLECTION, attendanceId);
    const attDoc = await getDoc(docRef);
    const breaks = attDoc.data()?.breaks || [];
    
    return updateDoc(docRef, {
      breaks: [...breaks, { start: Timestamp.now(), end: null }],
      status: 'On Break'
    });
  },

  recordBreakEnd: async (attendanceId: string) => {
    const docRef = doc(db, ATTENDANCE_COLLECTION, attendanceId);
    const attDoc = await getDoc(docRef);
    const breaks = attDoc.data()?.breaks || [];
    const lastBreak = breaks[breaks.length - 1];
    
    if (lastBreak && !lastBreak.end) {
      lastBreak.end = Timestamp.now();
    }
    
    // Determine restore status (check if they were late initially)
    const checkIn = attDoc.data()?.checkIn;
    let restoreStatus: Attendance['status'] = 'Present';
    
    if (checkIn) {
      const staffId = attDoc.data()?.staffId;
      const staffDoc = await getDoc(doc(db, STAFF_COLLECTION, staffId));
      if (staffDoc.exists() && staffDoc.data().shiftId) {
        const shiftDoc = await getDoc(doc(db, SHIFTS_COLLECTION, staffDoc.data().shiftId));
        if (shiftDoc.exists()) {
          const shiftInfo = shiftDoc.data() as Shift;
          const [sHour, sMin] = shiftInfo.startTime.split(':').map(Number);
          const checkInDate = checkIn.toDate();
          const shiftStart = new Date(checkInDate);
          shiftStart.setHours(sHour, sMin, 0, 0);
          
          if (checkInDate.getTime() > shiftStart.getTime() + (shiftInfo.graceTime * 60000)) {
            restoreStatus = 'Late';
          }
        }
      }
    }
    
    return updateDoc(docRef, {
      breaks,
      status: restoreStatus
    });
  },

  updateLiveLocation: async (attendanceId: string, location: { lat: number; lng: number }) => {
    const docRef = doc(db, ATTENDANCE_COLLECTION, attendanceId);
    
    // Update main document for real-time current position
    await updateDoc(docRef, {
      liveLocation: location,
      lastPing: serverTimestamp()
    });

    // Log to historical pings sub-collection for trail visualization
    return addDoc(collection(db, `${ATTENDANCE_COLLECTION}/${attendanceId}/pings`), {
      location,
      timestamp: serverTimestamp()
    });
  },

  // Leave Management Methods
  subscribeToLeaves: (callback: (leaves: Leave[]) => void) => {
    const q = query(collection(db, LEAVES_COLLECTION), orderBy('startDate', 'desc'));
    return onSnapshot(q, (snapshot) => {
      const leaves = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Leave));
      callback(leaves);
    });
  },

  requestLeave: (leave: Omit<Leave, 'id'>) => {
    return addDoc(collection(db, LEAVES_COLLECTION), {
      ...leave,
      createdAt: serverTimestamp()
    });
  },

  updateLeaveStatus: (id: string, status: Leave['status']) => {
    return updateDoc(doc(db, LEAVES_COLLECTION, id), { status });
  },

  deleteLeave: (id: string) => {
    return deleteDoc(doc(db, LEAVES_COLLECTION, id));
  }
};
