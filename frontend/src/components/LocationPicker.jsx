import { useState } from 'react'
import { Crosshair, Loader2, MapPin, Search } from 'lucide-react'

/**
 * Accessible location selector supporting browser GPS, city/address search,
 * and optional manual coordinates so users are never forced to pan a map by hand.
 */
export default function LocationPicker({
  lat,
  lng,
  locationLabel,
  onChange,
  compact = false,
  label = 'Your location',
}) {
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [locating, setLocating] = useState(false)
  const [results, setResults] = useState([])
  const [statusNote, setStatusNote] = useState('')
  const [showCoords, setShowCoords] = useState(false)

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setStatusNote('Location services are not supported by your browser. Search a city or tap the map.')
      return
    }
    setLocating(true)
    setStatusNote('')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(5))
        const nextLng = Number(pos.coords.longitude.toFixed(5))
        onChange?.(nextLat, nextLng, 'Current GPS location')
        setResults([])
        setStatusNote('Updated to your current GPS location.')
        setLocating(false)
      },
      (err) => {
        const msg =
          err.code === 1
            ? 'Location permission was declined. Search your city or tap the map instead.'
            : 'Unable to detect GPS location right now. Try searching your city.'
        setStatusNote(msg)
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 8000 }
    )
  }

  const handleSearch = async (e) => {
    if (e) e.preventDefault()
    const trimmed = query.trim()
    if (!trimmed) return
    setSearching(true)
    setStatusNote('')
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=4&q=${encodeURIComponent(trimmed)}`,
        { headers: { Accept: 'application/json' } }
      )
      if (!res.ok) throw new Error('Search unavailable')
      const data = await res.json()
      setResults(data)
      if (data.length === 0) {
        setStatusNote('No matching places found. Try a nearby city or neighborhood.')
      }
    } catch {
      setStatusNote('Address search is unavailable offline. Use GPS or tap the map.')
    } finally {
      setSearching(false)
    }
  }

  const pickResult = (item) => {
    const nextLat = Number(Number(item.lat).toFixed(5))
    const nextLng = Number(Number(item.lon).toFixed(5))
    const shortName = item.display_name?.split(',').slice(0, 2).join(', ').trim() || query
    onChange?.(nextLat, nextLng, shortName)
    setResults([])
    setQuery(shortName)
    setStatusNote(`Selected ${shortName}`)
  }

  return (
    <div className="space-y-2.5 rounded-xl border border-ops-border bg-ops-canvas p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <MapPin className="h-3.5 w-3.5 text-ops-rose" />
          {label}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={locating}
            onClick={handleUseMyLocation}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-ops-cyan/40 bg-ops-surface px-2.5 py-1 text-xs font-semibold text-ops-cyan transition hover:bg-ops-cyan/10 disabled:opacity-50"
          >
            {locating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Crosshair className="h-3.5 w-3.5" />}
            {locating ? 'Locating...' : 'Use my location'}
          </button>
          <button
            type="button"
            onClick={() => setShowCoords((v) => !v)}
            className="text-[11px] font-medium text-slate-500 underline hover:text-slate-800"
          >
            {showCoords ? 'Hide coordinates' : 'Coordinates'}
          </button>
        </div>
      </div>

      <div className="flex min-w-0 flex-wrap gap-2">
        <label htmlFor={`loc-search-${compact ? 'c' : 'f'}`} className="sr-only">
          Search city or address
        </label>
        <input
          id={`loc-search-${compact ? 'c' : 'f'}`}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              handleSearch()
            }
          }}
          placeholder="Search city, area, or postal code..."
          className="min-w-0 flex-1 rounded-lg border border-ops-border bg-ops-surface px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-ops-cyan focus:outline-none"
        />
        <button
          type="button"
          disabled={searching || !query.trim()}
          onClick={handleSearch}
          aria-label="Search address"
          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-ops-border bg-ops-surface px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-ops-cyan hover:text-ops-cyan disabled:opacity-50"
        >
          {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
          Find
        </button>
      </div>

      {results.length > 0 && (
        <ul className="divide-y divide-ops-border rounded-lg border border-ops-border bg-ops-surface text-xs shadow-sm">
          {results.map((item) => (
            <li key={item.place_id}>
              <button
                type="button"
                onClick={() => pickResult(item)}
                className="w-full px-3 py-2 text-left text-slate-700 transition hover:bg-ops-elevated hover:text-slate-900"
              >
                {item.display_name}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>
          Selected:{' '}
          <strong className="font-medium text-slate-700">
            {locationLabel || `${Number(lat).toFixed(4)}, ${Number(lng).toFixed(4)}`}
          </strong>
        </span>
        {statusNote && <span className="text-ops-cyan">{statusNote}</span>}
      </div>

      {showCoords && (
        <div className="grid grid-cols-2 gap-2 pt-1">
          <div>
            <label htmlFor={`lat-input-${compact ? 'c' : 'f'}`} className="mb-1 block text-[11px] text-slate-600">
              Latitude
            </label>
            <input
              id={`lat-input-${compact ? 'c' : 'f'}`}
              type="number"
              step="0.0001"
              min="-90"
              max="90"
              value={lat}
              onChange={(e) => {
                const val = Number(e.target.value)
                if (Number.isFinite(val)) onChange?.(val, lng, '')
              }}
              className="w-full rounded-lg border border-ops-border bg-ops-surface px-2.5 py-1.5 font-mono text-xs text-slate-900"
            />
          </div>
          <div>
            <label htmlFor={`lng-input-${compact ? 'c' : 'f'}`} className="mb-1 block text-[11px] text-slate-600">
              Longitude
            </label>
            <input
              id={`lng-input-${compact ? 'c' : 'f'}`}
              type="number"
              step="0.0001"
              min="-180"
              max="180"
              value={lng}
              onChange={(e) => {
                const val = Number(e.target.value)
                if (Number.isFinite(val)) onChange?.(lat, val, '')
              }}
              className="w-full rounded-lg border border-ops-border bg-ops-surface px-2.5 py-1.5 font-mono text-xs text-slate-900"
            />
          </div>
        </div>
      )}
    </div>
  )
}
