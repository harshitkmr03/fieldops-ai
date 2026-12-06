import { useCallback, useEffect, useState } from 'react'
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Crosshair,
  ExternalLink,
  FileDown,
  ImagePlus,
  MapPin,
  Navigation,
  Phone,
  Play,
  Radio,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  Wrench,
} from 'lucide-react'
import { api, resizeImageToBase64 } from '../services/api'
import { CURRENCIES, formatMoney } from '../utils/currency'
import AdminManualsPanel from './AdminManualsPanel'
import LiveDispatchMap from './LiveDispatchMap'
import TicketChatPanel from './TicketChatPanel'

function haversineKm(lat1, lng1, lat2, lng2) {
  if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) return null
  const R = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10
}

function inferTicketCategory(ticket) {
  const text = `${ticket?.applianceType || ''} ${ticket?.symptomDescription || ''}`.toLowerCase()
  if (/(washing machine|washer|fridge|refrigerator|freezer|dishwasher|microwave|water heater|geyser)/.test(text)) {
    return 'APPLIANCE'
  }
  if (/\b(ac|split ac|hvac|air conditioner|compressor|condenser)\b/.test(text)) {
    return 'HVAC'
  }
  if (/(electrical|mcb|breaker|wiring|socket)/.test(text)) {
    return 'ELECTRICAL'
  }
  if (/(plumbing|pipe|tap|drainage)/.test(text)) {
    return 'PLUMBING'
  }
  return (ticket?.diagnosis?.faultCategory || 'APPLIANCE').toUpperCase()
}

const RAG_SUGGESTIONS = [
  'Daikin Split AC flashing E4 error code — what should I inspect?',
  'LG washer showing OE drain timeout — what resistance should the pump read?',
]

const STATUS_LABELS = {
  OPEN: 'New request',
  AI_DIAGNOSED: 'Assessed',
  ASSIGNED: 'Booked',
  EN_ROUTE: 'En route',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
}

function buildDemoRepairPhoto(job) {
  const canvas = document.createElement('canvas')
  canvas.width = 720
  canvas.height = 420
  const ctx = canvas.getContext('2d')

  ctx.fillStyle = '#0f172a'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  ctx.fillStyle = '#065f46'
  ctx.fillRect(0, 0, canvas.width, 84)

  ctx.fillStyle = '#ecfdf5'
  ctx.font = 'bold 26px sans-serif'
  ctx.fillText('FIELDOPS VERIFIED AFTER-REPAIR PHOTO', 32, 52)

  ctx.fillStyle = '#e2e8f0'
  ctx.font = 'bold 24px monospace'
  ctx.fillText(
    `Request #${job?.id ?? 'DEMO'} • ${job?.brand ? `${job.brand} ` : ''}${job?.applianceType || 'Appliance'}`,
    32,
    144
  )

  ctx.fillStyle = '#94a3b8'
  ctx.font = '18px sans-serif'
  ctx.fillText(`Customer: ${job?.requesterName || 'Demo Customer'}`, 32, 188)
  ctx.fillText('Checks passed: Power isolation, Component replacement, Thermal/Drain test', 32, 224)

  ctx.strokeStyle = '#10b981'
  ctx.lineWidth = 3
  ctx.strokeRect(32, 260, 260, 62)
  ctx.fillStyle = '#34d399'
  ctx.font = 'bold 22px monospace'
  ctx.fillText('STATUS: VERIFIED OK', 48, 300)

  ctx.fillStyle = '#cbd5e1'
  ctx.font = '16px monospace'
  ctx.fillText(`Captured: ${new Date().toISOString()}`, 32, 375)

  const previewUrl = canvas.toDataURL('image/jpeg', 0.85)
  const [, base64] = previewUrl.split(',')
  return { previewUrl, base64, mimeType: 'image/jpeg' }
}

export default function TechnicianWorkspace({
  onNotify,
  currency = 'INR',
  activeSection = 'queue',
  onChangeSection,
}) {
  const [openTickets, setOpenTickets] = useState([])
  const [myJobs, setMyJobs] = useState([])
  const [activeJob, setActiveJob] = useState(null)
  const [techProfile, setTechProfile] = useState(null)
  const [specialtyFilter, setSpecialtyFilter] = useState('ALL') // 'ALL' | 'MINE'
  const [available, setAvailable] = useState(true)
  const [togglingAvailability, setTogglingAvailability] = useState(false)
  const [resettingDemo, setResettingDemo] = useState(false)

  const [claimingId, setClaimingId] = useState(null)
  const [movingGps, setMovingGps] = useState(false)
  const [startingRepair, setStartingRepair] = useState(false)
  const [completing, setCompleting] = useState(false)

  const [workSummary, setWorkSummary] = useState('')
  const [afterPhoto, setAfterPhoto] = useState(null)
  const [visitingFeeAmount, setVisitingFeeAmount] = useState('299')
  const [partsAmount, setPartsAmount] = useState('')
  const [laborAmount, setLaborAmount] = useState('')
  const [totalAmount, setTotalAmount] = useState('')
  const [warrantyDays, setWarrantyDays] = useState('90')

  // Repair Manual Assistant State
  const [question, setQuestion] = useState('')
  const [ragBrand, setRagBrand] = useState('')
  const [ragLoading, setRagLoading] = useState(false)
  const [ragResult, setRagResult] = useState(null)

  const currencyMeta = CURRENCIES[currency] || CURRENCIES.INR

  const syncFormForJob = useCallback((job) => {
    setWorkSummary('')
    setAfterPhoto(null)
    setWarrantyDays('90')
    const visitFee = job?.technician?.visitingFee ?? 299
    setVisitingFeeAmount(String(visitFee))
    setPartsAmount('')
    setLaborAmount('')
    if (job?.diagnosis?.estimatedCostMin != null) {
      setTotalAmount(String(job.diagnosis.estimatedCostMin))
    } else {
      setTotalAmount('')
    }
  }, [])

  const refreshAll = useCallback(
    async (keepActiveId = null) => {
      try {
        const [openList, assignedList, profile] = await Promise.all([
          api.getOpenDispatchTickets(),
          api.getMyTickets(),
          api.getProfile().catch(() => null),
        ])
        setOpenTickets(openList)
        setMyJobs(assignedList)
        if (profile) {
          setTechProfile(profile)
          if (typeof profile.available === 'boolean') {
            setAvailable(profile.available)
          }
        }
        if (assignedList.length > 0) {
          const preferred =
            (keepActiveId && assignedList.find((j) => j.id === keepActiveId)) ||
            assignedList.find((j) => j.status !== 'COMPLETED') ||
            assignedList[0]
          setActiveJob((prev) => {
            if (!prev || prev.id !== preferred.id) {
              syncFormForJob(preferred)
            }
            return preferred
          })
        } else {
          setActiveJob(null)
        }
      } catch (err) {
        onNotify?.(err.message, 'error')
      }
    },
    [onNotify, syncFormForJob]
  )

  useEffect(() => {
    let active = true
    Promise.all([
      api.getOpenDispatchTickets(),
      api.getMyTickets(),
      api.getProfile().catch(() => null),
    ])
      .then(([openList, assignedList, profile]) => {
        if (!active) return
        setOpenTickets(openList)
        setMyJobs(assignedList)
        if (profile) {
          setTechProfile(profile)
          if (typeof profile.available === 'boolean') {
            setAvailable(profile.available)
          }
        }
        if (assignedList.length > 0) {
          const initial = assignedList.find((j) => j.status !== 'COMPLETED') || assignedList[0]
          setActiveJob(initial)
          syncFormForJob(initial)
        }
      })
      .catch((err) => {
        if (active) onNotify?.(err.message, 'error')
      })
    return () => {
      active = false
    }
  }, [onNotify, syncFormForJob])

  const handleToggleAvailability = async () => {
    setTogglingAvailability(true)
    try {
      const next = !available
      await api.updateAvailability({ available: next })
      setAvailable(next)
      onNotify?.(
        next ? 'You are now Online and visible to customers.' : 'You are now marked Busy.'
      )
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setTogglingAvailability(false)
    }
  }

  const handleClaim = async (ticketId) => {
    setClaimingId(ticketId)
    try {
      const claimed = await api.claimTicket(ticketId)
      onNotify?.(`Accepted Request #${claimed.id}. Ready to head out!`)
      await refreshAll(claimed.id)
      onChangeSection?.('active')
    } catch (err) {
      onNotify?.(err.message, 'error')
      await refreshAll()
    } finally {
      setClaimingId(null)
    }
  }

  const handleShareRealGps = () => {
    if (!activeJob) return
    if (!navigator.geolocation) {
      onNotify?.('GPS is not supported by your browser. Use the demo movement button instead.', 'error')
      return
    }
    setMovingGps(true)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const updated = await api.updateTechnicianLocation(
            activeJob.id,
            Number(pos.coords.latitude.toFixed(5)),
            Number(pos.coords.longitude.toFixed(5))
          )
          setActiveJob(updated)
          await refreshAll(updated.id)
          onNotify?.(`Shared your live GPS location for Request #${updated.id}.`)
        } catch (err) {
          onNotify?.(err.message, 'error')
        } finally {
          setMovingGps(false)
        }
      },
      () => {
        setMovingGps(false)
        onNotify?.('Could not read GPS location. Check browser location permissions.', 'error')
      },
      { enableHighAccuracy: true, timeout: 8000 }
    )
  }

  const handleResetDemo = async () => {
    setResettingDemo(true)
    try {
      await api.resetDemo()
      await refreshAll(activeJob?.id)
      onNotify?.('Demo queue restored & technicians marked Online.')
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setResettingDemo(false)
    }
  }

  const handleSimulateGpsStep = async () => {
    if (!activeJob?.technician) return
    setMovingGps(true)
    try {
      const curLat = activeJob.technician.currentLat
      const curLng = activeJob.technician.currentLng
      const dLat = activeJob.issueLat - curLat
      const dLng = activeJob.issueLng - curLng
      const remaining = Math.hypot(dLat, dLng)
      const nextLat = remaining <= 0.0025 ? activeJob.issueLat - 0.0001 : curLat + dLat * 0.6
      const nextLng = remaining <= 0.0025 ? activeJob.issueLng - 0.0001 : curLng + dLng * 0.6

      const updated = await api.updateTechnicianLocation(activeJob.id, nextLat, nextLng)
      setActiveJob(updated)
      await refreshAll(updated.id)
      onNotify?.(`Location updated for Request #${updated.id} (${STATUS_LABELS[updated.status] || updated.status})`)
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setMovingGps(false)
    }
  }

  const handleStartRepair = async () => {
    if (!activeJob) return
    setStartingRepair(true)
    try {
      const updated = await api.startRepair(activeJob.id)
      setActiveJob(updated)
      await refreshAll(updated.id)
      onNotify?.(`Marked Request #${updated.id} as In Progress.`)
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setStartingRepair(false)
    }
  }

  const updateItemizedTotal = (vFee, parts, labor) => {
    const sum = (Number(vFee) || 0) + (Number(parts) || 0) + (Number(labor) || 0)
    if (sum > 0) setTotalAmount(String(sum))
  }

  const handleCompleteJob = async (e) => {
    e.preventDefault()
    if (!activeJob) return
    if (activeJob.status !== 'IN_PROGRESS') {
      onNotify?.("Please click 'Arrived & Start Repair' before finishing the job.", 'error')
      return
    }
    if (!afterPhoto || afterPhoto.ticketId !== activeJob.id) {
      onNotify?.('Please attach an after-repair photo before completing the job.', 'error')
      return
    }
    setCompleting(true)
    try {
      const completed = await api.completeTicket(activeJob.id, {
        workSummary,
        visitingFeeAmount: visitingFeeAmount !== '' ? Number(visitingFeeAmount) : null,
        partsAmount: partsAmount !== '' ? Number(partsAmount) : null,
        laborAmount: laborAmount !== '' ? Number(laborAmount) : null,
        totalAmount: Number(totalAmount),
        warrantyDays: Number(warrantyDays),
        afterPhotoBase64: afterPhoto.base64,
      })
      setAfterPhoto(null)
      onNotify?.(
        `Request #${completed.id} completed • Warranty ${completed.receipt?.receiptNumber} issued`
      )
      await refreshAll(completed.id)
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setCompleting(false)
    }
  }

  const handleAfterPhotoUpload = async (e) => {
    const file = e.target.files?.[0]
    const ticketId = activeJob?.id
    if (!file || !ticketId) return
    try {
      const photo = await resizeImageToBase64(file)
      setAfterPhoto({ ...photo, ticketId })
    } catch (err) {
      onNotify?.(err.message, 'error')
    }
  }

  const handleUseSamplePhoto = () => {
    const ticketId = activeJob?.id
    if (!ticketId) return
    try {
      const photo = buildDemoRepairPhoto(activeJob)
      setAfterPhoto({ ...photo, ticketId })
      if (!workSummary.trim()) {
        setWorkSummary('Inspected unit, replaced faulty component, and verified normal cooling & safety test.')
      }
      const visit = visitingFeeAmount !== '' ? Number(visitingFeeAmount) : 299
      if (partsAmount === '' && laborAmount === '') {
        const est = Number(activeJob?.diagnosis?.estimatedCostMin ?? 700)
        const laborVal = Math.max(200, est - visit)
        setVisitingFeeAmount(String(visit))
        setPartsAmount('0')
        setLaborAmount(String(laborVal))
        setTotalAmount(String(visit + laborVal))
      } else if (totalAmount === '') {
        setTotalAmount(String(activeJob?.diagnosis?.estimatedCostMin ?? 1250))
      }
      onNotify?.('Sample after-repair verification photo attached.')
    } catch (err) {
      onNotify?.(err.message || 'Unable to generate sample photo.', 'error')
    }
  }

  const handleAskRag = async (e, overridePrompt = null) => {
    if (e) e.preventDefault()
    const q = (overridePrompt || question).trim()
    if (!q) return
    setRagLoading(true)
    try {
      const res = await api.askManualRag({
        question: q,
        brand: ragBrand || null,
        topK: 3,
      })
      setRagResult(res)
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setRagLoading(false)
    }
  }

  const activeJobsList = myJobs.filter((j) => j.status !== 'COMPLETED')
  const completedJobsList = myJobs.filter((j) => j.status === 'COMPLETED')
  const totalBilledInr = completedJobsList.reduce(
    (sum, j) => sum + Number(j.receipt?.totalAmount || j.paidAmount || 0),
    0
  )

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
      {/* Technician Quick Status & Queue Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ops-border bg-ops-surface px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-slate-900">
            {techProfile?.specialty ? `${techProfile.specialty} Pro Console` : 'Service Pro Console'}
          </span>
          <span className="rounded-full border border-ops-border bg-ops-canvas px-2.5 py-0.5 font-mono text-[11px] text-slate-600">
            Open Queue: {openTickets.length}
          </span>
          <span className="rounded-full border border-ops-cyan/30 bg-ops-cyan/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ops-cyan">
            Active: {activeJobsList.length}
          </span>
          <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-800">
            Completed: {completedJobsList.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={resettingDemo}
            onClick={handleResetDemo}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-ops-border bg-ops-canvas px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-ops-cyan/50 hover:text-ops-cyan disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${resettingDemo ? 'animate-spin' : ''}`} />
            {resettingDemo ? 'Resetting...' : 'Reset demo queue'}
          </button>

          <button
            type="button"
            disabled={togglingAvailability}
            onClick={handleToggleAvailability}
            className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              available
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${available ? 'bg-emerald-600' : 'bg-amber-600'}`} />
            {available ? 'Online • Accepting new requests' : 'Busy • Paused new matches'}
          </button>
        </div>
      </div>

      {activeSection === 'manuals' ? (
        <AdminManualsPanel onNotify={onNotify} />
      ) : activeSection === 'history' ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-ops-border bg-ops-surface p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Completed Repairs</p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-slate-900">{completedJobsList.length}</p>
            </div>
            <div className="rounded-2xl border border-ops-border bg-ops-surface p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Customer Rating</p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-amber-600">
                ★ {techProfile?.rating ?? '4.9'}
              </p>
            </div>
            <div className="rounded-2xl border border-ops-border bg-ops-surface p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Total Billed</p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-700">
                {formatMoney(totalBilledInr, currency)}
              </p>
            </div>
          </div>

          <section className="rounded-2xl border border-ops-border bg-ops-surface p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                Completed Job History &amp; Payouts ({completedJobsList.length})
              </h2>
              <button
                type="button"
                onClick={() => onChangeSection?.('queue')}
                className="text-xs font-semibold text-ops-cyan hover:underline"
              >
                Back to Job Queue →
              </button>
            </div>

            {completedJobsList.length === 0 ? (
              <p className="rounded-xl border border-dashed border-ops-border bg-ops-canvas p-6 text-center text-xs text-slate-500">
                No completed jobs yet. Accept an open request and issue a warranty receipt to record your first payout.
              </p>
            ) : (
              <div className="space-y-3">
                {completedJobsList.map((job) => (
                  <div
                    key={job.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-ops-border bg-ops-canvas p-4 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          #{job.id} • {job.brand ? `${job.brand} ` : ''}{job.applianceType}
                        </span>
                        <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          {job.receipt?.receiptNumber || 'Completed'}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                            job.paymentStatus === 'PAID'
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                              : job.paymentStatus === 'PAY_ON_VISIT'
                                ? 'border-amber-300 bg-amber-50 text-amber-800'
                                : 'border-slate-300 bg-white text-slate-700'
                          }`}
                        >
                          {job.paymentStatus || 'UNPAID'}
                          {job.paymentMethod ? ` • ${job.paymentMethod}` : ''}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700">
                        Customer: <strong>{job.requesterName}</strong> • {job.receipt?.workSummary || job.symptomDescription}
                      </p>
                      {job.customerRating && (
                        <p className="text-[11px] font-semibold text-amber-700">
                          Rated ★ {job.customerRating}/5{job.customerReview ? ` — "${job.customerReview}"` : ''}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {job.receipt?.totalAmount != null && (
                        <span className="rounded-lg bg-slate-900 px-3 py-1.5 font-mono text-xs font-bold text-white">
                          {formatMoney(job.receipt.totalAmount, currency)}
                        </span>
                      )}
                      {job.receipt && (
                        <button
                          type="button"
                          onClick={() => api.downloadWarrantyPdf(job.id, currency)}
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-ops-border bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-ops-cyan"
                        >
                          <FileDown className="h-3.5 w-3.5 text-emerald-700" />
                          PDF
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className={`min-w-0 space-y-6 ${activeSection === 'queue' ? 'lg:col-span-12' : 'lg:col-span-7'}`}>
            {/* Open Unassigned Queue (Primary view when activeSection === 'queue') */}
            {activeSection === 'queue' && (
            <section className="rounded-2xl border border-ops-border bg-ops-surface p-5 shadow-sm">
              {(() => {
                const filteredOpen = openTickets.filter((t) =>
                  specialtyFilter === 'MINE' && techProfile?.specialty
                    ? inferTicketCategory(t) === techProfile.specialty.toUpperCase()
                    : true
                )
                return (
                  <>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                        <Radio className="h-4 w-4 animate-pulse text-ops-amber" />
                        Available repair requests ({filteredOpen.length})
                      </h2>
                      <div className="flex items-center gap-2">
                        {techProfile?.specialty && (
                          <button
                            type="button"
                            onClick={() => setSpecialtyFilter((f) => (f === 'ALL' ? 'MINE' : 'ALL'))}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                              specialtyFilter === 'MINE'
                                ? 'border-ops-cyan bg-ops-cyan/10 text-ops-cyan'
                                : 'border-ops-border bg-ops-canvas text-slate-600 hover:border-ops-cyan/40'
                            }`}
                          >
                            {specialtyFilter === 'MINE' ? `Showing ${techProfile.specialty}` : 'All specialties'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => refreshAll(activeJob?.id)}
                          className="flex min-h-10 min-w-10 items-center justify-center rounded-lg p-1.5 text-slate-500 hover:bg-ops-elevated hover:text-slate-900"
                          aria-label="Refresh repair requests"
                          title="Refresh repair requests"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {!available && (
                      <p className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        You are marked <strong>Busy</strong>. Toggle back to Online above to receive new customer bookings.
                      </p>
                    )}

                    <div className="space-y-2.5">
                      {filteredOpen.map((t) => {
                        const km = haversineKm(
                          techProfile?.currentLat,
                          techProfile?.currentLng,
                          t.issueLat,
                          t.issueLng
                        )
                        return (
                          <div
                            key={t.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ops-border bg-ops-canvas p-3.5"
                          >
                            <div className="flex min-w-0 flex-1 items-start gap-3">
                              {t.beforePhotoBase64 && (
                                <img
                                  src={`data:image/jpeg;base64,${t.beforePhotoBase64}`}
                                  alt="Customer fault"
                                  className="h-14 w-14 shrink-0 rounded-lg border border-ops-border object-cover"
                                />
                              )}
                              <div className="min-w-0 max-w-md space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-xs font-bold text-ops-cyan">#{t.id}</span>
                                  <span className="text-sm font-semibold text-slate-900">
                                    {t.brand ? `${t.brand} ` : ''}
                                    {t.applianceType}
                                  </span>
                                  <span className="rounded border border-ops-border bg-ops-surface px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                                    {STATUS_LABELS[t.status] || t.status}
                                  </span>
                                  {t.diagnosis?.severity && (
                                    <span className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-900">
                                      {t.diagnosis.severity}
                                    </span>
                                  )}
                                  {km != null && (
                                    <span className="font-mono text-[10px] font-semibold text-ops-cyan">
                                      {km} km away
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-600">{t.symptomDescription}</p>
                                {(t.serviceAddress || t.preferredSlot) && (
                                  <p className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                                    {t.serviceAddress && (
                                      <span className="inline-flex items-center gap-1">
                                        <MapPin className="h-3 w-3 text-ops-cyan" />
                                        {t.serviceAddress}
                                      </span>
                                    )}
                                    {t.preferredSlot && (
                                      <span className="inline-flex items-center gap-1">
                                        <Clock className="h-3 w-3 text-ops-amber" />
                                        {t.preferredSlot}
                                      </span>
                                    )}
                                  </p>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              disabled={claimingId === t.id}
                              onClick={() => handleClaim(t.id)}
                              className="min-h-10 rounded-xl bg-ops-amber px-4 py-2 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                            >
                              {claimingId === t.id ? 'Accepting...' : 'Accept job'}
                            </button>
                          </div>
                        )
                      })}
                      {filteredOpen.length === 0 && (
                        <p className="text-xs text-slate-500">
                          {openTickets.length > 0 && specialtyFilter === 'MINE'
                            ? `No open ${techProfile?.specialty || ''} requests right now. Switch to "All specialties" to see other open requests.`
                            : 'No unassigned requests right now. Check your assigned jobs below.'}
                        </p>
                      )}
                    </div>
                  </>
                )
              })()}
            </section>
            )}

            {activeSection === 'queue' && activeJobsList.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ops-cyan/30 bg-ops-surface px-4 py-3 text-xs shadow-sm">
                <span className="font-medium text-slate-700">
                  You have <strong>{activeJobsList.length}</strong> active assigned job(s) in progress.
                </span>
                <button
                  type="button"
                  onClick={() => onChangeSection?.('active')}
                  className="rounded-lg bg-ops-cyan px-3 py-1.5 font-bold text-white hover:opacity-90"
                >
                  Open Active Dispatch →
                </button>
              </div>
            )}

            {/* My Assigned Jobs & Active Dispatch Detail (shown on 'active') */}
            {activeSection === 'active' && myJobs.length > 0 && (
              <section className="rounded-2xl border border-ops-border bg-ops-surface p-5 shadow-sm">
                <h3 className="mb-3 text-sm font-bold text-slate-900">My assigned jobs ({myJobs.length})</h3>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {myJobs.map((job) => (
                    <button
                      key={job.id}
                      type="button"
                      onClick={() => {
                        setActiveJob(job)
                        syncFormForJob(job)
                      }}
                      className={`rounded-xl border p-3 text-left transition ${
                        activeJob?.id === job.id
                          ? 'border-ops-cyan bg-ops-cyan/5 shadow-sm'
                          : 'border-ops-border bg-ops-canvas hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          #{job.id} • {job.applianceType}
                        </span>
                        <span className="rounded border border-ops-border bg-ops-surface px-2 py-0.5 text-[10px] font-semibold text-ops-cyan">
                          {STATUS_LABELS[job.status] || job.status}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs text-slate-600">
                        Customer: {job.requesterName}
                      </p>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Active Job Detail & Completion (shown on 'active') */}
            {activeSection === 'active' && (activeJob ? (
              <section className="space-y-4 rounded-2xl border border-ops-border bg-ops-surface p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold text-ops-cyan">
                      ACTIVE JOB #{activeJob.id} • {STATUS_LABELS[activeJob.status] || activeJob.status}
                    </span>
                    <h3 className="text-base font-bold text-slate-900">
                      {activeJob.brand ? `${activeJob.brand} ` : ''}
                      {activeJob.applianceType} — {activeJob.requesterName}
                    </h3>
                    <p className="mt-1 text-xs text-slate-700">{activeJob.symptomDescription}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      {activeJob.serviceAddress && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-ops-cyan" />
                          {activeJob.serviceAddress}
                        </span>
                      )}
                      {activeJob.preferredSlot && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-ops-amber" />
                          {activeJob.preferredSlot}
                        </span>
                      )}
                      {activeJob.contactPhone && (
                        <a
                          href={`tel:${activeJob.contactPhone}`}
                          className="inline-flex items-center gap-1 font-semibold text-ops-cyan hover:underline"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          {activeJob.contactPhone}
                        </a>
                      )}
                    </div>
                  </div>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${activeJob.issueLat},${activeJob.issueLng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-ops-border bg-ops-canvas px-3 py-1.5 text-xs font-semibold text-ops-cyan hover:border-ops-cyan"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open in Google Maps
                  </a>
                </div>

                {activeJob.beforePhotoBase64 && (
                  <div>
                    <span className="mb-1 block text-xs font-semibold text-slate-700">
                      Customer Before-Repair Photo
                    </span>
                    <img
                      src={`data:image/jpeg;base64,${activeJob.beforePhotoBase64}`}
                      alt="Customer fault"
                      className="h-36 w-full rounded-xl border border-ops-border object-cover sm:w-72"
                    />
                  </div>
                )}

                {activeJob.diagnosis && (
                  <div className="space-y-2 rounded-xl border border-ops-border bg-ops-canvas p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">AI Assessment Summary</span>
                      <span className="font-mono font-semibold text-ops-cyan">
                        {activeJob.diagnosis.faultCategory} • {activeJob.diagnosis.severity}
                      </span>
                    </div>
                    <p className="text-slate-700">{activeJob.diagnosis.probableCause}</p>
                    {activeJob.diagnosis.recommendedTools && (
                      <p className="text-slate-600">
                        <strong>Suggested tools:</strong> {activeJob.diagnosis.recommendedTools}
                      </p>
                    )}
                    {activeJob.diagnosis.safetyWarnings && (
                      <div className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 p-2.5 text-rose-900">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                        <span>
                          <strong>Safety:</strong> {activeJob.diagnosis.safetyWarnings}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <LiveDispatchMap
                  issueLat={activeJob.issueLat}
                  issueLng={activeJob.issueLng}
                  assignedTechnician={activeJob.technician}
                  heightClass="h-[280px]"
                />

                {activeJob.status !== 'COMPLETED' ? (
                  <div className="space-y-4">
                    <div className="grid gap-2 sm:grid-cols-3">
                      <button
                        type="button"
                        disabled={movingGps}
                        onClick={handleShareRealGps}
                        className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-ops-cyan/40 bg-ops-cyan/10 px-3 py-2 text-xs font-bold text-ops-cyan transition hover:bg-ops-cyan/20 disabled:opacity-50"
                      >
                        <Crosshair className="h-4 w-4" />
                        {movingGps ? 'Updating...' : 'Share my GPS'}
                      </button>

                      <button
                        type="button"
                        disabled={movingGps}
                        onClick={handleSimulateGpsStep}
                        className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-ops-cyan/40 hover:text-ops-cyan disabled:opacity-50"
                      >
                        <Navigation className="h-4 w-4" />
                        Simulate step (Demo)
                      </button>

                      {(activeJob.status === 'ASSIGNED' || activeJob.status === 'EN_ROUTE') && (
                        <button
                          type="button"
                          disabled={startingRepair}
                          onClick={handleStartRepair}
                          className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-ops-indigo px-3 py-2 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                        >
                          <Play className="h-4 w-4" />
                          {startingRepair ? 'Starting...' : 'Arrived & Start Repair'}
                        </button>
                      )}
                    </div>

                    <form
                      onSubmit={handleCompleteJob}
                      className="space-y-3 rounded-xl border border-ops-border bg-ops-canvas p-4"
                    >
                      <h4 className="flex items-center gap-2 text-sm font-bold text-emerald-800">
                        <ClipboardCheck className="h-4 w-4" />
                        Finish repair &amp; issue warranty
                      </h4>
                      {activeJob.status !== 'IN_PROGRESS' && (
                        <p className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-900">
                          Click <strong>Arrived &amp; Start Repair</strong> above once you reach the customer to enable job completion.
                        </p>
                      )}
                      <div>
                        <label htmlFor="tech-work-summary" className="mb-1 block text-xs font-medium text-slate-700">
                          Work performed
                        </label>
                        <textarea
                          id="tech-work-summary"
                          rows={2}
                          required
                          disabled={activeJob.status !== 'IN_PROGRESS'}
                          value={workSummary}
                          onChange={(e) => setWorkSummary(e.target.value)}
                          placeholder="Describe the parts replaced, tests run, and final result..."
                          className="w-full rounded-lg border border-ops-border bg-ops-surface px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-emerald-600 focus:outline-none disabled:opacity-60"
                        />
                      </div>

                      <div>
                        <span className="mb-1 block text-xs font-medium text-slate-700">
                          After-repair photo <span className="font-normal text-rose-700">(required)</span>
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <label
                            htmlFor="tech-after-photo"
                            className="flex min-h-11 min-w-[200px] flex-1 cursor-pointer items-center justify-between rounded-xl border border-dashed border-ops-border bg-ops-surface px-3 py-2.5 text-xs text-slate-700 hover:border-emerald-600/50"
                          >
                            <span className="flex items-center gap-2">
                              <ImagePlus className="h-4 w-4 text-emerald-700" />
                              {afterPhoto?.ticketId === activeJob.id
                                ? 'After-repair photo attached'
                                : 'Take photo or upload completed repair'}
                            </span>
                            <input
                              id="tech-after-photo"
                              type="file"
                              accept="image/*"
                              capture="environment"
                              disabled={activeJob.status !== 'IN_PROGRESS'}
                              onChange={handleAfterPhotoUpload}
                              className="sr-only"
                            />
                          </label>
                          {afterPhoto?.ticketId !== activeJob.id && (
                            <button
                              type="button"
                              disabled={activeJob.status !== 'IN_PROGRESS'}
                              onClick={handleUseSamplePhoto}
                              className="flex min-h-11 items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                              Use sample repair photo (Demo)
                            </button>
                          )}
                          {afterPhoto?.ticketId === activeJob.id && (
                            <button
                              type="button"
                              onClick={() => setAfterPhoto(null)}
                              aria-label="Remove after-repair photo"
                              className="flex min-h-11 items-center gap-1 rounded-xl border border-ops-border bg-ops-surface px-3 text-xs font-medium text-rose-700 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Remove
                            </button>
                          )}
                        </div>
                        {afterPhoto?.ticketId === activeJob.id && (
                          <img
                            src={afterPhoto.previewUrl}
                            alt="Completed repair"
                            className="mt-2 h-32 w-full rounded-xl border border-ops-border object-cover"
                          />
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label htmlFor="repair-visit-fee" className="mb-1 block text-[11px] font-medium text-slate-700">
                            Visit fee ({currencyMeta.symbol})
                          </label>
                          <input
                            id="repair-visit-fee"
                            type="number"
                            step="1"
                            min="0"
                            disabled={activeJob.status !== 'IN_PROGRESS'}
                            value={visitingFeeAmount}
                            onChange={(e) => {
                              setVisitingFeeAmount(e.target.value)
                              updateItemizedTotal(e.target.value, partsAmount, laborAmount)
                            }}
                            className="w-full rounded-lg border border-ops-border bg-ops-surface px-2.5 py-2 font-mono text-xs text-slate-900 disabled:opacity-60"
                          />
                        </div>
                        <div>
                          <label htmlFor="repair-parts-cost" className="mb-1 block text-[11px] font-medium text-slate-700">
                            Parts ({currencyMeta.symbol})
                          </label>
                          <input
                            id="repair-parts-cost"
                            type="number"
                            step="1"
                            min="0"
                            placeholder="0"
                            disabled={activeJob.status !== 'IN_PROGRESS'}
                            value={partsAmount}
                            onChange={(e) => {
                              setPartsAmount(e.target.value)
                              updateItemizedTotal(visitingFeeAmount, e.target.value, laborAmount)
                            }}
                            className="w-full rounded-lg border border-ops-border bg-ops-surface px-2.5 py-2 font-mono text-xs text-slate-900 disabled:opacity-60"
                          />
                        </div>
                        <div>
                          <label htmlFor="repair-labor-cost" className="mb-1 block text-[11px] font-medium text-slate-700">
                            Labor ({currencyMeta.symbol})
                          </label>
                          <input
                            id="repair-labor-cost"
                            type="number"
                            step="1"
                            min="0"
                            placeholder="400"
                            disabled={activeJob.status !== 'IN_PROGRESS'}
                            value={laborAmount}
                            onChange={(e) => {
                              setLaborAmount(e.target.value)
                              updateItemizedTotal(visitingFeeAmount, partsAmount, e.target.value)
                            }}
                            className="w-full rounded-lg border border-ops-border bg-ops-surface px-2.5 py-2 font-mono text-xs text-slate-900 disabled:opacity-60"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="repair-total" className="mb-1 block text-xs font-medium text-slate-700">
                            Total amount ({currencyMeta.code} {currencyMeta.symbol})
                          </label>
                          <input
                            id="repair-total"
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            disabled={activeJob.status !== 'IN_PROGRESS'}
                            placeholder="1250.00"
                            value={totalAmount}
                            onChange={(e) => setTotalAmount(e.target.value)}
                            className="w-full rounded-lg border border-ops-border bg-ops-surface px-3 py-2 font-mono text-xs text-slate-900 placeholder-slate-400 disabled:opacity-60"
                          />
                        </div>
                        <div>
                          <label htmlFor="repair-warranty-days" className="mb-1 block text-xs font-medium text-slate-700">
                            Warranty (days)
                          </label>
                          <input
                            id="repair-warranty-days"
                            type="number"
                            min="0"
                            max="1825"
                            required
                            disabled={activeJob.status !== 'IN_PROGRESS'}
                            value={warrantyDays}
                            onChange={(e) => setWarrantyDays(e.target.value)}
                            className="w-full rounded-lg border border-ops-border bg-ops-surface px-3 py-2 font-mono text-xs text-slate-900 disabled:opacity-60"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={completing || activeJob.status !== 'IN_PROGRESS' || afterPhoto?.ticketId !== activeJob.id}
                        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {completing ? 'Issuing Receipt...' : 'Complete Job & Generate Warranty PDF'}
                      </button>
                    </form>

                    <TicketChatPanel
                      ticketId={activeJob.id}
                      viewerRole="TECHNICIAN"
                      onNotify={onNotify}
                    />
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">
                      <div>
                        <p className="font-bold">
                          Repair complete • Warranty {activeJob.receipt?.receiptNumber}
                        </p>
                        <p className="text-xs text-emerald-800">
                          Total: {formatMoney(activeJob.receipt?.totalAmount, currency)} • Valid until{' '}
                          {activeJob.receipt?.validUntil}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => api.downloadWarrantyPdf(activeJob.id, currency)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                      >
                        <FileDown className="h-4 w-4" />
                        Download PDF
                      </button>
                    </div>
                    <TicketChatPanel
                      ticketId={activeJob.id}
                      viewerRole="TECHNICIAN"
                      onNotify={onNotify}
                      readOnly
                    />
                  </div>
                )}
              </section>
            ) : (
              <div className="rounded-2xl border border-dashed border-ops-border bg-ops-surface p-8 text-center text-sm text-slate-600">
                No active job selected. Accept an open repair request from Job Queue to start dispatch.
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => onChangeSection?.('queue')}
                    className="rounded-xl bg-ops-cyan px-4 py-2 text-xs font-bold text-white hover:opacity-90"
                  >
                    Go to Job Queue
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Repair Manual Assistant (shown beside Active Dispatch) */}
          {activeSection === 'active' && (
          <div className="min-w-0 lg:col-span-5">
            <section className="sticky top-24 space-y-4 rounded-2xl border border-ops-border bg-ops-surface p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <BookOpen className="h-4 w-4 text-ops-cyan" />
                  Repair manual assistant
                </h2>
                <button
                  type="button"
                  onClick={() => onChangeSection?.('manuals')}
                  className="text-xs font-semibold text-ops-cyan hover:underline"
                >
                  Upload PDF →
                </button>
              </div>

              <p className="text-xs text-slate-600">
                Search uploaded manufacturer manuals for error codes, specs, and disassembly steps.
              </p>

              <div className="flex flex-wrap gap-2">
                {RAG_SUGGESTIONS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => {
                      setQuestion(prompt)
                      handleAskRag(null, prompt)
                    }}
                    className="rounded-lg border border-ops-border bg-ops-canvas px-2.5 py-1.5 text-left text-[11px] text-slate-700 transition hover:border-ops-cyan/50 hover:text-ops-cyan"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <form onSubmit={(e) => handleAskRag(e)} className="space-y-3">
                <div>
                  <label htmlFor="rag-brand-filter" className="mb-1 block text-xs font-medium text-slate-700">
                    Brand filter <span className="font-normal text-slate-500">(optional)</span>
                  </label>
                  <input
                    id="rag-brand-filter"
                    type="text"
                    value={ragBrand}
                    onChange={(e) => setRagBrand(e.target.value)}
                    placeholder="e.g., Daikin, LG, Bosch"
                    className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-ops-cyan focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="rag-question-input" className="mb-1 block text-xs font-medium text-slate-700">
                    Your question
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="rag-question-input"
                      type="text"
                      required
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      placeholder="Ask error code, resistance spec, or teardown steps..."
                      className="flex-1 rounded-xl border border-ops-border bg-ops-canvas px-3 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:border-ops-cyan focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={ragLoading}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-ops-cyan px-4 py-2.5 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {ragLoading ? '...' : 'Ask'}
                    </button>
                  </div>
                </div>
              </form>

              {ragResult && (
                <div className="space-y-3 rounded-xl border border-ops-border bg-ops-canvas p-4">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-bold ${
                        ragResult.groundedInManual
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-amber-300 bg-amber-50 text-amber-800'
                      }`}
                    >
                      {ragResult.groundedInManual
                        ? 'Verified OEM Manual Match'
                        : 'No Manual Match • Refused to Guess'}
                    </span>
                    <span className="font-mono text-slate-500">
                      {ragResult.aiProvider === 'grounded-fallback' ? 'Offline manual search' : ragResult.aiProvider}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-800">{ragResult.answer}</p>

                  {ragResult.citations?.length > 0 && (
                    <div className="space-y-2 border-t border-ops-border pt-3">
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                        <Wrench className="h-3 w-3 text-ops-amber" /> Manual Excerpts
                      </span>
                      {ragResult.citations.map((cit, i) => (
                        <div
                          key={i}
                          className="rounded-lg border border-ops-border bg-ops-surface p-2.5 text-[11px]"
                        >
                          <div className="flex items-center justify-between font-mono text-[10px] font-semibold text-ops-cyan">
                            <span>
                              {cit.documentTitle} • Page {cit.pageNumber}
                            </span>
                            <span>Match: {(cit.similarity * 100).toFixed(0)}%</span>
                          </div>
                          <p className="mt-1 text-slate-700">{cit.excerpt}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
          )}
        </div>
      )}
    </div>
  )
}
