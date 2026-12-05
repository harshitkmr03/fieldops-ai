import { useCallback, useEffect, useState } from 'react'
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Cpu,
  FileDown,
  ImagePlus,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Wrench,
} from 'lucide-react'
import { api, resizeImageToBase64, subscribeToTicketStream } from '../services/api'
import LiveDispatchMap from './LiveDispatchMap'

const PRESETS = [
  {
    label: 'Daikin AC • E4 Leak',
    applianceType: 'Split AC',
    brand: 'Daikin',
    symptomDescription: 'Indoor unit flashing E4 error code and dripping water near the power switch.',
  },
  {
    label: 'LG Washer • OE Drain',
    applianceType: 'Washing Machine',
    brand: 'LG',
    symptomDescription: 'Front-load washer stopped mid-cycle showing OE drain timeout error.',
  },
]

const STATUS_STEPS = ['OPEN', 'AI_DIAGNOSED', 'ASSIGNED', 'EN_ROUTE', 'IN_PROGRESS', 'COMPLETED']
const STATUS_LABELS = {
  OPEN: 'Request received',
  AI_DIAGNOSED: 'Assessment ready',
  RESOLVED_BY_DIY: 'Fixed via DIY',
  ASSIGNED: 'Technician booked',
  EN_ROUTE: 'On the way',
  IN_PROGRESS: 'Repair in progress',
  COMPLETED: 'Complete',
  CANCELLED: 'Cancelled',
}

const SEVERITY_BADGE = {
  CRITICAL: 'border-ops-rose/50 bg-ops-rose/10 text-rose-800',
  HIGH: 'border-ops-amber/50 bg-ops-amber/10 text-amber-800',
  MEDIUM: 'border-ops-cyan/50 bg-ops-cyan/10 text-cyan-800',
  LOW: 'border-ops-emerald/50 bg-ops-emerald/10 text-emerald-800',
}

export default function CustomerWorkspace({ onNotify }) {
  const [tickets, setTickets] = useState([])
  const [selectedTicket, setSelectedTicket] = useState(null)
  const [nearbyTechs, setNearbyTechs] = useState([])
  const [liveTelemetry, setLiveTelemetry] = useState(null)

  const [applianceType, setApplianceType] = useState('Split AC')
  const [brand, setBrand] = useState('Daikin')
  const [symptomDescription, setSymptomDescription] = useState('')
  const [issueLat, setIssueLat] = useState(28.6139)
  const [issueLng, setIssueLng] = useState(77.209)
  const [isSelectingLocation, setIsSelectingLocation] = useState(false)
  const [photoData, setPhotoData] = useState(null)

  const [submitting, setSubmitting] = useState(false)
  const [assigningTechnicianId, setAssigningTechnicianId] = useState(null)
  const [diagnosingId, setDiagnosingId] = useState(null)
  const [resolvingDiyId, setResolvingDiyId] = useState(null)
  const [latestCitations, setLatestCitations] = useState([])
  const [downloadingPdf, setDownloadingPdf] = useState(false)

  const loadTickets = useCallback(async (keepId = null) => {
    try {
      const list = await api.getMyTickets()
      setTickets(list)
      if (list.length > 0) {
        const match = keepId ? list.find((t) => t.id === keepId) : null
        setSelectedTicket((prev) => match || (prev ? list.find((t) => t.id === prev.id) || list[0] : list[0]))
      }
    } catch (err) {
      onNotify?.(err.message, 'error')
    }
  }, [onNotify])

  useEffect(() => {
    let active = true
    api
      .getMyTickets()
      .then((list) => {
        if (!active) return
        setTickets(list)
        if (list.length > 0) {
          setSelectedTicket((prev) => (prev ? list.find((t) => t.id === prev.id) || list[0] : list[0]))
        }
      })
      .catch((err) => {
        if (active) onNotify?.(err.message, 'error')
      })
    return () => {
      active = false
    }
  }, [onNotify])

  // Refresh Haversine radar whenever the selected ticket or pin changes
  useEffect(() => {
    let active = true
    const lat = selectedTicket ? selectedTicket.issueLat : issueLat
    const lng = selectedTicket ? selectedTicket.issueLng : issueLng
    const spec = selectedTicket?.diagnosis?.faultCategory || ''
    api
      .getNearbyTechnicians(lat, lng, 15, spec)
      .then((techs) => {
        if (active) setNearbyTechs(techs)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [selectedTicket, issueLat, issueLng])

  // Subscribe to real-time SSE stream for the currently selected ticket
  useEffect(() => {
    if (!selectedTicket?.id) return undefined

    const unsubscribe = subscribeToTicketStream(selectedTicket.id, (eventName, payload) => {
      if (eventName === 'connected') {
        setLiveTelemetry(null)
        return
      }

      if (eventName === 'technician_location') {
        setLiveTelemetry(payload)
        setSelectedTicket((prev) =>
          prev && prev.id === payload.ticketId
            ? {
                ...prev,
                status: payload.status,
                technician: prev.technician
                  ? { ...prev.technician, currentLat: payload.lat, currentLng: payload.lng }
                  : prev.technician,
              }
            : prev
        )
        onNotify?.(`Technician en route: ${payload.remainingKm} km away (~${payload.etaMinutes} min)`)
      } else {
        loadTickets(selectedTicket.id)
        if (eventName === 'ticket_status') {
          onNotify?.(`Ticket #${payload.ticketId} claimed by ${payload.technicianName}`)
        } else if (eventName === 'receipt_issued') {
          onNotify?.(`Repair completed! Warranty receipt ${payload.receiptNumber} issued.`)
        }
      }
    })

    return unsubscribe
  }, [selectedTicket?.id, loadTickets, onNotify])

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const resized = await resizeImageToBase64(file)
      setPhotoData(resized)
    } catch (err) {
      onNotify?.(err.message, 'error')
    }
  }

  const handleCreateAndDiagnose = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      const created = await api.createTicket({
        applianceType,
        brand,
        symptomDescription,
        issueLat,
        issueLng,
      })

      setDiagnosingId(created.id)
      const diagResp = await api.diagnoseTicket(created.id, {
        imageBase64: photoData?.base64 || null,
        imageMimeType: photoData?.mimeType || 'image/jpeg',
      })

      setLatestCitations(diagResp.matchedManualCitations || [])
      await loadTickets(created.id)
      setSymptomDescription('')
      setPhotoData(null)
      setIsSelectingLocation(false)
      onNotify?.(`Ticket #${created.id} triaged (${diagResp.diagnosis.severity} • ${diagResp.aiProvider})`)
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setSubmitting(false)
      setDiagnosingId(null)
    }
  }

  const handleRunDiagnosis = async (ticketId) => {
    setDiagnosingId(ticketId)
    try {
      const diagResp = await api.diagnoseTicket(ticketId, {})
      setLatestCitations(diagResp.matchedManualCitations || [])
      await loadTickets(ticketId)
      onNotify?.(`AI Triage complete for Ticket #${ticketId}`)
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setDiagnosingId(null)
    }
  }

  const handleSelectTechnician = async (technician) => {
    if (!selectedTicket) return
    setAssigningTechnicianId(technician.technicianId)
    try {
      const assigned = await api.selectTechnician(selectedTicket.id, technician.technicianId)
      setSelectedTicket(assigned)
      await loadTickets(assigned.id)
      onNotify?.(`${technician.fullName} booked • estimated arrival ${technician.estimatedArrivalMinutes} min`)
    } catch (err) {
      onNotify?.(err.message, 'error')
      await loadTickets(selectedTicket.id)
    } finally {
      setAssigningTechnicianId(null)
    }
  }

  const handleDownloadPdf = async (ticketId) => {
    setDownloadingPdf(true)
    try {
      await api.downloadWarrantyPdf(ticketId)
      onNotify?.('Warranty Receipt PDF downloaded.')
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setDownloadingPdf(false)
    }
  }

  const handleResolveByDiy = async (ticketId) => {
    setResolvingDiyId(ticketId)
    try {
      await api.resolveTicketByDiy(ticketId)
      await loadTickets(ticketId)
      onNotify?.(`Ticket #${ticketId} resolved via DIY! Saved a technician visit.`)
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setResolvingDiyId(null)
    }
  }

  const diySavedAmount = tickets
    .filter((t) => t.status === 'RESOLVED_BY_DIY')
    .reduce((sum, t) => sum + Number(t.diagnosis?.estimatedCostMin || 500), 0)

  const activeStepIndex = selectedTicket
    ? Math.max(0, STATUS_STEPS.indexOf(selectedTicket.status))
    : 0

  return (
    <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
      <div className="space-y-6 lg:col-span-5">
        <section className="rounded-2xl border border-ops-border bg-ops-surface p-5 shadow-xl">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <Sparkles className="h-4 w-4 text-ops-cyan" />
              Request a repair
            </h2>
            <span className="text-xs text-slate-500">Usually takes 2 minutes</span>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setApplianceType(preset.applianceType)
                  setBrand(preset.brand)
                  setSymptomDescription(preset.symptomDescription)
                }}
                className="min-h-11 rounded-lg border border-ops-border bg-ops-canvas px-3 py-2 text-xs font-medium text-slate-700 transition hover:border-ops-cyan/50 hover:text-ops-cyan"
              >
                + {preset.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleCreateAndDiagnose} className="mt-4 space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="repair-equipment" className="mb-1 block text-sm font-medium text-slate-700">What needs fixing?</label>
                <input
                  id="repair-equipment"
                  type="text"
                  required
                  value={applianceType}
                  onChange={(e) => setApplianceType(e.target.value)}
                  placeholder="Split AC"
                  className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-sm text-white focus:border-ops-cyan focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="repair-brand" className="mb-1 block text-sm font-medium text-slate-700">Brand (if known)</label>
                <input
                  id="repair-brand"
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="Daikin"
                  className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-sm text-white focus:border-ops-cyan focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="repair-description" className="mb-1 block text-sm font-medium text-slate-700">
                What is happening?
              </label>
              <textarea
                id="repair-description"
                rows={3}
                required
                value={symptomDescription}
                onChange={(e) => setSymptomDescription(e.target.value)}
                placeholder="Tell us what you noticed, including any error code, leak, or unusual noise."
                className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-ops-cyan focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Add a photo <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-ops-border bg-ops-canvas/70 px-3.5 py-2.5 text-sm text-slate-600 transition hover:border-ops-cyan/50 hover:text-slate-800">
                <span className="flex items-center gap-2">
                  <ImagePlus className="h-4 w-4 text-ops-cyan" />
                  {photoData ? 'Photo added — tap to change' : 'Take a photo or choose from your device'}
                </span>
                <input type="file" accept="image/*" capture="environment" onChange={handlePhotoUpload} className="sr-only" />
              </label>
              {photoData && (
                <img
                  src={photoData.previewUrl}
                  alt="Fault preview"
                  className="mt-2 h-24 w-full rounded-xl border border-ops-border object-cover"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ops-border bg-ops-canvas px-3 py-2.5 text-xs">
              <span className="flex items-center gap-1.5 text-slate-600">
                <MapPin className="h-4 w-4 text-ops-rose" /> Service location
              </span>
              {selectedTicket ? (
                <button
                  type="button"
                  onClick={() => setIsSelectingLocation((current) => !current)}
                  aria-pressed={isSelectingLocation}
                  className="min-h-11 rounded-lg border border-ops-border bg-ops-surface px-3 text-xs font-semibold text-ops-cyan hover:bg-ops-elevated"
                >
                  {isSelectingLocation ? 'Done choosing location' : 'Choose on map'}
                </button>
              ) : (
                <span className="text-right text-slate-500">Tap the map below to adjust</span>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ops-cyan to-ops-indigo px-4 py-2.5 text-sm font-bold text-white shadow-ops-glow transition hover:opacity-95 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Checking your request...
                </>
              ) : (
                <>
                  <Cpu className="h-4 w-4" /> Get repair assessment
                </>
              )}
            </button>
          </form>
        </section>

        {/* My Tickets Selector */}
        <section className="rounded-2xl border border-ops-border bg-ops-surface p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-700">
                Your repair requests ({tickets.length})
              </h3>
              {diySavedAmount > 0 && (
                <span className="rounded-md border border-ops-emerald/40 bg-ops-emerald/15 px-2 py-0.5 font-mono text-[10px] font-bold text-ops-emerald">
                  Saved ₹{diySavedAmount} DIY
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => loadTickets(selectedTicket?.id)}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-lg p-1 text-slate-400 hover:bg-ops-elevated hover:text-white"
              title="Refresh tickets"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
            {tickets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSelectedTicket(t)
                  setIsSelectingLocation(false)
                  setLatestCitations([])
                }}
                className={`w-full rounded-xl border p-3.5 text-left transition ${
                  selectedTicket?.id === t.id
                    ? 'border-ops-cyan/60 bg-ops-elevated shadow-ops-glow'
                    : 'border-ops-border bg-ops-canvas/70 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-white">
                    #{t.id} • {t.brand ? `${t.brand} ` : ''}
                    {t.applianceType}
                  </span>
                  <span className="rounded-md border border-ops-border bg-ops-surface px-2 py-0.5 text-[10px] font-medium text-ops-cyan">
                    {STATUS_LABELS[t.status] || t.status}
                  </span>
                </div>
                <p className="mt-1 line-clamp-1 text-xs text-slate-400">{t.symptomDescription}</p>
              </button>
            ))}
            {tickets.length === 0 && (
              <p className="text-xs text-slate-500">No tickets yet. Submit a fault above to begin.</p>
            )}
          </div>
        </section>
      </div>

      <div className="space-y-6 lg:col-span-7">
        <LiveDispatchMap
          issueLat={selectedTicket && !isSelectingLocation ? selectedTicket.issueLat : issueLat}
          issueLng={selectedTicket && !isSelectingLocation ? selectedTicket.issueLng : issueLng}
          nearbyTechnicians={isSelectingLocation ? [] : nearbyTechs}
          assignedTechnician={isSelectingLocation ? null : selectedTicket?.technician || null}
          onSelectLocation={(lat, lng) => {
            setIssueLat(lat)
            setIssueLng(lng)
          }}
        />

        {selectedTicket ? (
          <>
            {/* 5-Stage Live Status Pipeline */}
            <div className="rounded-2xl border border-ops-border bg-ops-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold text-ops-cyan">Request #{selectedTicket.id}</span>
                  <h2 className="text-lg font-bold text-white">
                    {selectedTicket.brand ? `${selectedTicket.brand} ` : ''}
                    {selectedTicket.applianceType}
                  </h2>
                </div>

                {liveTelemetry && (
                  <div className="inline-flex items-center gap-2 rounded-full border border-ops-cyan/40 bg-ops-cyan/10 px-3 py-1 text-xs font-semibold text-ops-cyan">
                    <Navigation className="h-3.5 w-3.5 animate-pulse" />
                    {liveTelemetry.remainingKm} km away • about {liveTelemetry.etaMinutes} min
                  </div>
                )}

                {selectedTicket.status === 'OPEN' && (
                  <button
                    type="button"
                    disabled={diagnosingId === selectedTicket.id}
                    onClick={() => handleRunDiagnosis(selectedTicket.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-ops-cyan/40 bg-ops-cyan/10 px-3 py-1.5 text-xs font-semibold text-ops-cyan hover:bg-ops-cyan/20"
                  >
                    <Cpu className="h-3.5 w-3.5" />
                    {diagnosingId === selectedTicket.id ? 'Checking...' : 'Get repair assessment'}
                  </button>
                )}
              </div>

              <div className="mt-5 overflow-x-auto">
                <div className="grid min-w-[560px] grid-cols-6 gap-2">
                {STATUS_STEPS.map((step, idx) => {
                  const active = idx <= activeStepIndex
                  return (
                    <div key={step} className="space-y-1.5">
                      <div
                        className={`h-1.5 rounded-full transition ${
                          active ? 'bg-gradient-to-r from-ops-cyan to-ops-emerald' : 'bg-ops-border'
                        }`}
                      />
                      <p
                        className={`text-xs ${
                          active ? 'font-semibold text-slate-200' : 'text-slate-500'
                        }`}
                      >
                        {STATUS_LABELS[step]}
                      </p>
                    </div>
                  )
                })}
                </div>
              </div>
            </div>

            {/* AI Diagnosis Dossier */}
            {selectedTicket.diagnosis && (
              <div className="rounded-2xl border border-ops-border bg-ops-surface p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Cpu className="h-4 w-4 text-ops-cyan" />
                    <h3 className="text-sm font-bold text-white">Repair assessment</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-400">
                      Confidence {Math.round((selectedTicket.diagnosis.confidenceScore || 0.8) * 100)}%
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold ${
                        SEVERITY_BADGE[selectedTicket.diagnosis.severity] || SEVERITY_BADGE.MEDIUM
                      }`}
                    >
                      {selectedTicket.diagnosis.severity}
                    </span>
                  </div>
                </div>

                {selectedTicket.diagnosis.safetyWarnings && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-ops-rose/40 bg-ops-rose/10 p-3 text-sm text-rose-800">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-ops-rose" />
                    <div>
                      <span className="font-bold">Safety Warning: </span>
                      {selectedTicket.diagnosis.safetyWarnings}
                    </div>
                  </div>
                )}

                <p className="text-sm leading-relaxed text-slate-200">
                  {selectedTicket.diagnosis.probableCause}
                </p>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-ops-border bg-ops-canvas p-3">
                    <span className="text-[11px] text-slate-400">Recommended Tools</span>
                    <p className="mt-1 text-xs font-medium text-slate-200">
                      {selectedTicket.diagnosis.recommendedTools}
                    </p>
                  </div>
                  <div className="rounded-xl border border-ops-border bg-ops-canvas p-3">
                    <span className="text-[11px] text-slate-400">Estimated Cost</span>
                    <p className="mt-1 font-mono text-sm font-bold text-ops-emerald">
                      ₹{selectedTicket.diagnosis.estimatedCostMin} – ₹{selectedTicket.diagnosis.estimatedCostMax}
                    </p>
                  </div>
                  <div className="rounded-xl border border-ops-border bg-ops-canvas p-3">
                    <span className="text-[11px] text-slate-400">Estimated Duration</span>
                    <p className="mt-1 flex items-center gap-1.5 font-mono text-sm font-bold text-ops-cyan">
                      <Clock className="h-3.5 w-3.5" />
                      ~{selectedTicket.diagnosis.estimatedMinutes} mins
                    </p>
                  </div>
                </div>

                {latestCitations.length > 0 && (
                  <div className="rounded-xl border border-ops-border bg-ops-canvas/80 p-3.5 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-ops-amber">
                      <BookOpen className="h-3.5 w-3.5" />
                      Helpful information from equipment manuals
                    </div>
                    {latestCitations.map((c, idx) => (
                      <div key={idx} className="text-xs text-slate-300">
                        <span className="font-mono text-[11px] text-ops-cyan">
                          [{c.documentTitle} • Page {c.pageNumber}]
                        </span>{' '}
                        {c.excerpt}
                      </div>
                    ))}
                  </div>
                )}

                {/* 2-Tier Triage: Safe DIY Self-Fix Guide OR Safety Gate */}
                {selectedTicket.status === 'RESOLVED_BY_DIY' ? (
                  <div className="flex items-center gap-2.5 rounded-xl border border-ops-emerald/40 bg-ops-emerald/10 p-3.5 text-xs text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-ops-emerald" />
                    <span>
                      <strong>Resolved by You!</strong> You fixed this issue using the AI DIY guide and avoided a technician visit (~₹{selectedTicket.diagnosis.estimatedCostMin} saved).
                    </span>
                  </div>
                ) : selectedTicket.diagnosis.diyEligible &&
                  selectedTicket.diagnosis.diySteps?.length > 0 &&
                  selectedTicket.status === 'AI_DIAGNOSED' ? (
                  <div className="rounded-xl border border-ops-emerald/35 bg-ops-emerald/10 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-ops-emerald">
                        <Sparkles className="h-4 w-4" />
                        Try Safe DIY First (Save ₹{selectedTicket.diagnosis.estimatedCostMin}–₹{selectedTicket.diagnosis.estimatedCostMax})
                      </span>
                      <span className="font-mono text-[10px] text-emerald-300">
                        Non-hazardous check
                      </span>
                    </div>
                    <ol className="space-y-1.5 pl-4 list-decimal text-xs text-slate-200">
                      {selectedTicket.diagnosis.diySteps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={resolvingDiyId === selectedTicket.id}
                        onClick={() => handleResolveByDiy(selectedTicket.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-ops-emerald px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {resolvingDiyId === selectedTicket.id
                          ? 'Closing...'
                          : 'Fixed It Myself! Close & Save'}
                      </button>
                      <a
                        href="#choose-technician-panel"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-ops-border bg-ops-canvas px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-ops-cyan/50"
                      >
                        Still Not Fixed — Dispatch Technician Below
                      </a>
                    </div>
                  </div>
                ) : (
                  !selectedTicket.diagnosis.diyEligible && (
                    <div className="rounded-xl border border-ops-amber/30 bg-ops-amber/10 px-3.5 py-2.5 text-xs text-amber-200">
                      <strong>DIY Blocked for Safety:</strong> This fault requires certified tools/high-voltage handling. Please book a nearby technician below.
                    </div>
                  )
                )}
              </div>
            )}

            {/* Warranty Receipt + PDF Download */}
            {selectedTicket.receipt && (
              <div className="rounded-2xl border border-ops-emerald/40 bg-ops-emerald/10 p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-ops-emerald text-sm font-bold">
                      <CheckCircle2 className="h-4 w-4" />
                      Warranty Certificate Issued • {selectedTicket.receipt.receiptNumber}
                    </div>
                    <p className="text-xs text-slate-300">{selectedTicket.receipt.workSummary}</p>
                    {selectedTicket.receipt.afterPhotoAttached && (
                      <p className="text-[11px] text-ops-emerald">After-repair photo included in receipt</p>
                    )}
                    <p className="font-mono text-[11px] text-slate-400">
                      Paid: ₹{selectedTicket.receipt.totalAmount} • Valid until{' '}
                      {selectedTicket.receipt.validUntil} ({selectedTicket.receipt.warrantyDays} days)
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={downloadingPdf}
                    onClick={() => handleDownloadPdf(selectedTicket.id)}
                    className="inline-flex items-center gap-2 rounded-xl bg-ops-emerald px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
                  >
                    <FileDown className="h-4 w-4" />
                    {downloadingPdf ? 'Generating...' : 'Download Warranty PDF'}
                  </button>
                </div>
              </div>
            )}

            {!selectedTicket.technician &&
              selectedTicket.diagnosis &&
              selectedTicket.status !== 'RESOLVED_BY_DIY' &&
              nearbyTechs.length > 0 && (
              <div id="choose-technician-panel" className="rounded-2xl border border-ops-border bg-ops-surface p-5">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-700">
                  <Wrench className="h-3.5 w-3.5 text-ops-amber" />
                  Choose a technician
                </h3>
                <p className="mb-3 text-xs text-slate-400">
                  Matched by distance and availability. Choose who to book for this repair.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {nearbyTechs.map((tech, index) => (
                    <div
                      key={tech.technicianId}
                      className={`space-y-3 rounded-xl border bg-ops-canvas px-3.5 py-3 ${
                        index === 0 ? 'border-ops-cyan/50' : 'border-ops-border'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-white">{tech.fullName}</p>
                          <p className="text-xs text-slate-400">
                            {tech.specialty} • ★ {tech.rating} ({tech.completedJobs} jobs)
                          </p>
                        </div>
                        {index === 0 && (
                          <span className="rounded border border-ops-cyan/30 bg-ops-cyan/10 px-2 py-1 text-[10px] font-semibold text-ops-cyan">
                            Best match
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <div className="font-mono">
                          <p className="text-xs font-bold text-ops-cyan">{tech.distanceKm} km away</p>
                          <p className="text-[10px] text-slate-400">ETA ~{tech.estimatedArrivalMinutes} min</p>
                        </div>
                        <button
                          type="button"
                          disabled={assigningTechnicianId !== null}
                          onClick={() => handleSelectTechnician(tech)}
                          className="rounded-lg bg-ops-cyan px-3 py-2 text-[11px] font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
                        >
                          {assigningTechnicianId === tech.technicianId ? 'Booking...' : 'Confirm & Book'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : null}
      </div>
    </div>
  )
}
