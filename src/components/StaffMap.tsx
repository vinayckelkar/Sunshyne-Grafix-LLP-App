import React, { useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, Polyline } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { type Staff, type Attendance, type Shift } from '../services/staffService';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Fix for default marker icon in Leaflet + React
const DefaultIcon = L.icon({
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

// Distance helper (Haversine formula)
function getDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371; // km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

interface StaffMapProps {
  staff: Staff[];
  attendance: Attendance[];
  shifts: Shift[];
  pings?: any[]; // For showing a specific trail
}

export const StaffMap: React.FC<StaffMapProps> = ({ staff, attendance, shifts, pings = [] }) => {
  // Center map on the first active check-in or a default location
  const activeCheckIns = attendance.filter(a => (a.liveLocation || a.checkInLocation) && !a.checkOut);
  const center: [number, number] = activeCheckIns.length > 0 
    ? [activeCheckIns[0].liveLocation?.lat || activeCheckIns[0].checkInLocation!.lat, activeCheckIns[0].liveLocation?.lng || activeCheckIns[0].checkInLocation!.lng] 
    : [19.113096, 72.848547]; // Sunshyne Grafix Office

  const trailCoords = useMemo(() => {
    return pings.map(p => [p.location.lat, p.location.lng] as [number, number]);
  }, [pings]);

  const totalDistance = useMemo(() => {
    if (pings.length < 2) return 0;
    let dist = 0;
    for (let i = 0; i < pings.length - 1; i++) {
      dist += getDistance(
        pings[i].location.lat, pings[i].location.lng,
        pings[i+1].location.lat, pings[i+1].location.lng
      );
    }
    return dist;
  }, [pings]);

  return (
    <div className="h-[600px] w-full rounded-[2.5rem] overflow-hidden border border-white/10 shadow-3xl">
      <MapContainer center={center} zoom={15} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          attribution='&copy; OpenStreetMap'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        
        {/* Draw Shift Geofences */}
        {shifts.map(shift => shift.location && (
          <Circle
            key={shift.id}
            center={[shift.location.lat, shift.location.lng]}
            radius={shift.radius || 200}
            pathOptions={{ color: '#d4af37', fillColor: '#d4af37', fillOpacity: 0.1, weight: 1, dashArray: '5, 10' }}
          >
            <Popup>
              <div className="text-slate-900 p-2 font-black">
                <h4 className="uppercase tracking-widest text-[10px]">Zone: {shift.name}</h4>
                <p className="text-[10px] mt-1">RADIUS: {shift.radius}M</p>
              </div>
            </Popup>
          </Circle>
        ))}

        {/* Draw Trail if provided */}
        {trailCoords.length > 0 && (
          <>
            <Polyline positions={trailCoords} pathOptions={{ color: '#3b82f6', weight: 4, opacity: 0.6 }} />
            {trailCoords.map((coord, i) => (
              <Circle key={i} center={coord} radius={2} pathOptions={{ color: '#3b82f6', fillOpacity: 1 }} />
            ))}
          </>
        )}

        {/* Draw Personnel Locations */}
        {activeCheckIns.map(att => {
          const person = staff.find(s => s.id === att.staffId);
          const currentPos = att.liveLocation || att.checkInLocation;
          const shift = shifts.find(s => s.id === person?.shiftId);
          if (!currentPos) return null;
          
          return (
            <Marker 
              key={att.id} 
              position={[currentPos.lat, currentPos.lng]}
            >
              <Popup>
                <div className="text-slate-900 p-4 min-w-[240px]">
                  <div className="flex items-center gap-3 mb-4 border-b border-slate-100 pb-3">
                    <div className="w-12 h-12 rounded-2xl bg-slate-900 text-brand-gold flex items-center justify-center font-black text-lg">
                      {person?.name.charAt(0)}
                    </div>
                    <div>
                      <h4 className="font-black uppercase tracking-tighter leading-tight text-base">{person?.name}</h4>
                      <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">{person?.role}</p>
                    </div>
                  </div>
                  
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Live Status</p>
                      <span className={cn(
                        "px-2 py-0.5 rounded text-[10px] font-black uppercase",
                        att.status === 'Present' ? 'bg-emerald-50 text-emerald-600' :
                        att.status === 'Late' ? 'bg-amber-50 text-amber-600' :
                        att.status === 'On Break' ? 'bg-blue-50 text-blue-600' : 'bg-slate-50 text-slate-600'
                      )}>
                        {att.status}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Zone Proximity</p>
                      <span className={cn(
                        "font-black text-[10px] uppercase",
                        att.isGeoFenced ? 'text-emerald-500' : 'text-rose-500'
                      )}>
                        {att.isGeoFenced ? 'IN ZONE' : 'OUTSIDE'}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-50 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Assigned Shift</p>
                        <p className="text-[10px] font-black text-slate-900 uppercase">{shift?.name || 'Unassigned'}</p>
                      </div>
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Timings</p>
                        <p className="text-[10px] font-mono font-bold text-slate-700 bg-slate-100 px-2 rounded">{shift ? `${shift.startTime} - ${shift.endTime}` : '--:--'}</p>
                      </div>
                    </div>

                    {att.lastPing && (
                      <p className="text-[8px] text-slate-400 font-black uppercase mt-4 pt-2 border-t text-center italic tracking-widest">
                        Satellite Sync Active • {new Date(att.lastPing?.toDate()).toLocaleTimeString()}
                      </p>
                    )}
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
};
