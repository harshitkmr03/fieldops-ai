import { useEffect, useMemo } from 'react'
import L from 'leaflet'
import { Circle, MapContainer, Marker, Polyline, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'

/**
 * Custom SVG divIcons avoid broken Leaflet image paths in production builds.
 */
const issueIcon = L.divIcon({
  className: '',
  html: `<div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
    <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(244,63,94,0.28);"></span>
    <span style="width:14px;height:14px;border-radius:9999px;background:#F43F5E;border:2px solid #fff;box-shadow:0 0 12px rgba(244,63,94,0.8);"></span>
  </div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
})

const techIcon = (isAssigned) =>
  L.divIcon({
    className: '',
    html: `<div style="width:30px;height:30px;border-radius:9999px;background:${
      isAssigned ? '#087F9B' : '#A16207'
    };border:2.5px solid #FFFFFF;display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-weight:800;font-size:12px;box-shadow:0 4px 14px rgba(23,32,51,0.24);">
      T
    </div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  })

function MapClickHandler({ onSelectLocation }) {
  useMapEvents({
    click(e) {
      if (onSelectLocation) {
        onSelectLocation(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)))
      }
    },
  })
  return null
}

function AutoCenter({ center }) {
  const map = useMap()
  useEffect(() => {
    if (center) {
      map.panTo(center, { animate: true, duration: 0.6 })
    }
  }, [center, map])
  return null
}

/**
 * Interactive map showing:
 *  - Issue site pin + configurable Haversine search circle
 *  - Nearby available technicians OR assigned en-route technician live pin
 *  - Dashed telemetry polyline when a technician is actively dispatched
 */
export default function LiveDispatchMap({
  issueLat = 28.6139,
  issueLng = 77.209,
  radiusKm = 15,
  nearbyTechnicians = [],
  assignedTechnician = null,
  onSelectLocation = null,
  heightClass = 'h-[360px]',
}) {
  const center = useMemo(() => [issueLat, issueLng], [issueLat, issueLng])

  const assignedPos =
    assignedTechnician?.currentLat != null && assignedTechnician?.currentLng != null
      ? [assignedTechnician.currentLat, assignedTechnician.currentLng]
      : null

  return (
    <div
      role="region"
      aria-label={onSelectLocation ? 'Service location map' : 'Technician dispatch map'}
      className={`relative isolate z-0 overflow-hidden rounded-2xl border border-ops-border bg-ops-canvas ${heightClass}`}
    >
      <MapContainer center={center} zoom={12} className="z-0 h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <AutoCenter center={center} />
        <MapClickHandler onSelectLocation={onSelectLocation} />

        {/* Search Radius */}
        <Circle
          center={center}
          radius={radiusKm * 1000}
          pathOptions={{
            color: '#087F9B',
            fillColor: '#087F9B',
            fillOpacity: 0.06,
            weight: 1,
            dashArray: '4 6',
          }}
        />

        {/* Issue Site Pin */}
        <Marker position={center} icon={issueIcon}>
          <Popup>
            <div className="space-y-0.5 text-xs">
              <p className="font-bold text-rose-700">Service location</p>
              <p className="font-mono text-[11px] text-slate-600">
                {issueLat.toFixed(4)}, {issueLng.toFixed(4)}
              </p>
            </div>
          </Popup>
        </Marker>

        {/* Assigned Live Technician Pin + Route Vector */}
        {assignedPos && (
          <>
            <Polyline
              positions={[assignedPos, center]}
              pathOptions={{ color: '#087F9B', weight: 3, dashArray: '8 6' }}
            />
            <Marker position={assignedPos} icon={techIcon(true)}>
              <Popup>
                <div className="space-y-0.5 text-xs">
                  <p className="font-bold text-ops-cyan">{assignedTechnician.fullName}</p>
                  <p className="text-slate-700">Assigned ({assignedTechnician.specialty})</p>
                  <p className="font-mono text-[10px] text-slate-500">
                    {assignedPos[0].toFixed(4)}, {assignedPos[1].toFixed(4)}
                  </p>
                </div>
              </Popup>
            </Marker>
          </>
        )}

        {/* Nearby Candidate Pins (when unassigned) */}
        {!assignedPos &&
          nearbyTechnicians.map((tech) => (
            <Marker
              key={tech.technicianId}
              position={[tech.currentLat, tech.currentLng]}
              icon={techIcon(false)}
            >
              <Popup>
                <div className="space-y-0.5 text-xs">
                  <p className="font-bold text-ops-amber">{tech.fullName}</p>
                  <p className="text-slate-700">
                    {tech.specialty} • ★ {tech.rating}
                  </p>
                  <p className="font-mono text-[11px] font-semibold text-ops-cyan">
                    {tech.distanceKm} km away • ETA ~{tech.estimatedArrivalMinutes} min
                  </p>
                </div>
              </Popup>
            </Marker>
          ))}
      </MapContainer>

      {/* Map Legend Overlay */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex flex-wrap items-center gap-3 rounded-xl border border-ops-border bg-ops-surface/95 px-3 py-1.5 text-[11px] shadow-sm backdrop-blur-md">
        <span className="flex items-center gap-1.5 text-slate-700">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Service location
        </span>
        <span className="flex items-center gap-1.5 text-slate-700">
          <span className="h-2.5 w-2.5 rounded-full bg-ops-cyan" /> Assigned pro
        </span>
        {!assignedPos && (
          <span className="flex items-center gap-1.5 text-slate-700">
            <span className="h-2.5 w-2.5 rounded-full bg-ops-amber" /> Nearby ({nearbyTechnicians.length})
          </span>
        )}
        {onSelectLocation && (
          <span className="text-[10px] font-semibold text-ops-cyan">Tap map to move pin</span>
        )}
      </div>
    </div>
  )
}
