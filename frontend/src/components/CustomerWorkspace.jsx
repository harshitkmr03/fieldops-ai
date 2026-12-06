import { useCallback, useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Cpu,
  CreditCard,
  FileDown,
  ImagePlus,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react'
import { api, resizeImageToBase64, subscribeToTicketStream } from '../services/api'
import { formatMoney } from '../utils/currency'
import { getApplianceLabel, getScenariosForAppliance, UI_LABELS } from '../utils/languages'
import ApplianceVaultPanel from './ApplianceVaultPanel'
import DiyVisualPlayer from './DiyVisualPlayer'
import LiveDispatchMap from './LiveDispatchMap'
import LocationPicker from './LocationPicker'
import TicketChatPanel from './TicketChatPanel'
import VoiceInputButton from './VoiceInputButton'

const APPLIANCE_OPTIONS = [
  'Split AC',
  'Washing Machine',
  'Refrigerator',
  'Dishwasher',
  'Microwave',
  'Water Heater',
  'Electrical Panel',
  'Plumbing',
]

const BRAND_SUGGESTIONS = ['Daikin', 'LG', 'Samsung', 'Bosch', 'Whirlpool', 'Voltas', 'IFB', 'Carrier']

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
  ASSIGNED: 'Pro booked',
  EN_ROUTE: 'On the way',
  IN_PROGRESS: 'Repair in progress',
  COMPLETED: 'Complete',
  CANCELLED: 'Cancelled',
}

const SEVERITY_BADGE = {
  CRITICAL: 'border-rose-300 bg-rose-50 text-rose-800',
  HIGH: 'border-amber-300 bg-amber-50 text-amber-800',
  MEDIUM: 'border-cyan-300 bg-cyan-50 text-cyan-800',
  LOW: 'border-emerald-300 bg-emerald-50 text-emerald-800',
}

const RADIUS_OPTIONS = [15, 30, 50, 100]
const VISIT_SLOTS = [
  'ASAP (within 1 hr)',
  'Today 2–5 PM',
  'Today 5–8 PM',
  'Tomorrow 10 AM–1 PM',
]
const CANCEL_REASONS = [
  'Fixed it myself via DIY',
  'Need to reschedule visit time',
  'Taking a second quote',
  'Other',
]

function calcApproxKm(lat1, lng1, lat2, lng2) {
  if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) return null
  const R = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10
}

export default function CustomerWorkspace({
  onNotify,
  currency = 'INR',
  language = 'en',
  activeSection = 'book',
  onChangeSection,
  pendingGuestCheck = null,
  onClearGuestCheck,
}) {
  const [ticketFilter, setTicketFilter] = useState('all') // 'all' | 'active' | 'history'
  const [tickets, setTickets] = useState([])
  const [selectedTicket, setSelectedTicket] = useState(null)
  const [nearbyTechs, setNearbyTechs] = useState([])
  const [liveTelemetry, setLiveTelemetry] = useState(null)
  const [searchRadiusKm, setSearchRadiusKm] = useState(15)
  const [showAllSpecialties, setShowAllSpecialties] = useState(false)
  const [showOnboarding, setShowOnboarding] = useState(() => {
    try {
      return localStorage.getItem('fieldops_hide_guide') !== '1'
    } catch {
      return true
    }
  })

  const [applianceType, setApplianceType] = useState(
    () => pendingGuestCheck?.applianceType || 'Split AC'
  )
  const [brand, setBrand] = useState(() => pendingGuestCheck?.brand || '')
  const [symptomDescription, setSymptomDescription] = useState(
    () => pendingGuestCheck?.symptomDescription || ''
  )
  const [serviceAddress, setServiceAddress] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [preferredSlot, setPreferredSlot] = useState('ASAP (within 1 hr)')
  const [warrantyClaimSourceId, setWarrantyClaimSourceId] = useState(null)
  const [issueLat, setIssueLat] = useState(28.6139)
  const [issueLng, setIssueLng] = useState(77.209)
  const [issueLocationLabel, setIssueLocationLabel] = useState('')
  const [isSelectingLocation, setIsSelectingLocation] = useState(false)
  const [photoData, setPhotoData] = useState(() => pendingGuestCheck?.photoData || null)
  const [fromQuickCheck, setFromQuickCheck] = useState(() => Boolean(pendingGuestCheck?.symptomDescription))
  const [ticketPhotos, setTicketPhotos] = useState({})

  useEffect(() => {
    if (pendingGuestCheck) {
      onClearGuestCheck?.()
    }
  }, [pendingGuestCheck, onClearGuestCheck])

  const [submitting, setSubmitting] = useState(false)
  const [assigningTechnicianId, setAssigningTechnicianId] = useState(null)
  const [bookingModalTech, setBookingModalTech] = useState(null)
  const [bookingSlot, setBookingSlot] = useState('ASAP (within 1 hr)')
  const [bookingAddress, setBookingAddress] = useState('')
  const [bookingPhone, setBookingPhone] = useState('')
  const [cancelModalTicket, setCancelModalTicket] = useState(null)
  const [cancelReason, setCancelReason] = useState(CANCEL_REASONS[0])
  const [paymentModalTicket, setPaymentModalTicket] = useState(null)
  const [paymentMethod, setPaymentMethod] = useState('UPI')
  const [payingTicketId, setPayingTicketId] = useState(null)

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setBookingModalTech(null)
        setCancelModalTicket(null)
        setPaymentModalTicket(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
  const [diagnosingId, setDiagnosingId] = useState(null)
  const [resolvingDiyId, setResolvingDiyId] = useState(null)
  const [cancellingId, setCancellingId] = useState(null)
  const [latestCitations, setLatestCitations] = useState([])
  const [downloadingPdf, setDownloadingPdf] = useState(false)
  const [checkedDiySteps, setCheckedDiySteps] = useState({})
  const [reopenDiyGuide, setReopenDiyGuide] = useState(false)
  const [chatRefreshKey, setChatRefreshKey] = useState(0)
  const [ratingValue, setRatingValue] = useState(5)
  const [ratingReview, setRatingReview] = useState('')
  const [submittingRating, setSubmittingRating] = useState(false)
  const [micNote, setMicNote] = useState('')
  const assessmentRef = useRef(null)

  const labels = UI_LABELS[language] || UI_LABELS.en
  const scenarios = getScenariosForAppliance(applianceType, language)

  const loadTickets = useCallback(
    async (keepId = null) => {
      try {
        const list = await api.getMyTickets()
        setTickets(list)
        if (list.length > 0) {
          const match = keepId ? list.find((t) => t.id === keepId) : null
          setSelectedTicket((prev) =>
            match || (prev ? list.find((t) => t.id === prev.id) || list[0] : list[0])
          )
        } else {
          setSelectedTicket(null)
        }
      } catch (err) {
        onNotify?.(err.message, 'error')
      }
    },
    [onNotify]
  )

  useEffect(() => {
    let active = true
    api
      .getMyTickets()
      .then((list) => {
        if (!active) return
        setTickets(list)
        if (list.length > 0) {
          setSelectedTicket((prev) =>
            prev ? list.find((t) => t.id === prev.id) || list[0] : list[0]
          )
        }
      })
      .catch((err) => {
        if (active) onNotify?.(err.message, 'error')
      })
    return () => {
      active = false
    }
  }, [onNotify])

  // Refresh nearby technicians whenever selected ticket, pin, search radius, or specialty filter changes
  useEffect(() => {
    let active = true
    const lat = selectedTicket && !isSelectingLocation ? selectedTicket.issueLat : issueLat
    const lng = selectedTicket && !isSelectingLocation ? selectedTicket.issueLng : issueLng
    const spec = showAllSpecialties ? '' : selectedTicket?.diagnosis?.faultCategory || ''
    api
      .getNearbyTechnicians(lat, lng, searchRadiusKm, spec)
      .then((techs) => {
        if (active) setNearbyTechs(techs)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [selectedTicket, issueLat, issueLng, searchRadiusKm, isSelectingLocation, showAllSpecialties])

  // Subscribe to real-time SSE stream for active non-terminal tickets
  useEffect(() => {
    const status = selectedTicket?.status
    if (
      !selectedTicket?.id ||
      status === 'COMPLETED' ||
      status === 'CANCELLED' ||
      status === 'RESOLVED_BY_DIY'
    ) {
      return undefined
    }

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
      } else if (eventName === 'ticket_message') {
        setChatRefreshKey((k) => k + 1)
        if (payload.senderRole === 'TECHNICIAN') {
          onNotify?.(`Note from ${payload.senderName}: ${payload.message}`)
        }
      } else {
        loadTickets(selectedTicket.id)
        if (eventName === 'ticket_status') {
          const msg = payload.technicianName
            ? `Request #${payload.ticketId} updated: ${STATUS_LABELS[payload.status] || payload.status} (${payload.technicianName})`
            : `Request #${payload.ticketId} updated: ${STATUS_LABELS[payload.status] || payload.status}`
          onNotify?.(msg)
        } else if (eventName === 'receipt_issued') {
          onNotify?.(`Repair completed! Warranty receipt ${payload.receiptNumber} issued.`)
        } else if (eventName === 'ticket_payment') {
          onNotify?.(`Payment updated: ${payload.paymentStatus} (${payload.paymentMethod})`)
        }
      }
    })

    return unsubscribe
  }, [selectedTicket?.id, selectedTicket?.status, loadTickets, onNotify])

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
        beforePhotoBase64: photoData?.base64 || null,
        serviceAddress,
        contactPhone,
        preferredSlot,
        warrantyClaimSourceId,
        issueLat,
        issueLng,
      })

      if (photoData?.previewUrl) {
        setTicketPhotos((prev) => ({ ...prev, [created.id]: photoData.previewUrl }))
      }

      setDiagnosingId(created.id)
      const diagResp = await api.diagnoseTicket(created.id, {
        imageBase64: photoData?.base64 || null,
        imageMimeType: photoData?.mimeType || 'image/jpeg',
        language,
      })

      setLatestCitations(diagResp.matchedManualCitations || [])
      await loadTickets(created.id)
      setSymptomDescription('')
      setPhotoData(null)
      setWarrantyClaimSourceId(null)
      setIsSelectingLocation(false)
      setFromQuickCheck(false)
      setCheckedDiySteps({})
      setReopenDiyGuide(false)
      onNotify?.(`Request #${created.id} assessed (${diagResp.diagnosis.severity} priority)`)
      setTimeout(() => {
        assessmentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 120)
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
      const diagResp = await api.diagnoseTicket(ticketId, { language })
      setLatestCitations(diagResp.matchedManualCitations || [])
      await loadTickets(ticketId)
      onNotify?.(`Repair assessment complete for Request #${ticketId}`)
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setDiagnosingId(null)
    }
  }

  const openBookingModal = (technician) => {
    setBookingModalTech(technician)
    setBookingSlot(selectedTicket?.preferredSlot || preferredSlot || VISIT_SLOTS[0])
    setBookingAddress(selectedTicket?.serviceAddress || serviceAddress || issueLocationLabel || '')
    setBookingPhone(selectedTicket?.contactPhone || contactPhone || '')
  }

  const handleConfirmBooking = async (e) => {
    e.preventDefault()
    if (!selectedTicket || !bookingModalTech) return
    setAssigningTechnicianId(bookingModalTech.technicianId)
    try {
      const assigned = await api.selectTechnician(
        selectedTicket.id,
        bookingModalTech.technicianId,
        searchRadiusKm,
        {
          preferredSlot: bookingSlot,
          serviceAddress: bookingAddress,
          contactPhone: bookingPhone,
        }
      )
      setSelectedTicket(assigned)
      setBookingModalTech(null)
      await loadTickets(assigned.id)
      onNotify?.(
        `${bookingModalTech.fullName} booked (${bookingSlot}) • ETA ~${bookingModalTech.estimatedArrivalMinutes} min`
      )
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
      await api.downloadWarrantyPdf(ticketId, currency)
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
      onNotify?.(`Request #${ticketId} marked as fixed via DIY!`)
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setResolvingDiyId(null)
    }
  }

  const handleConfirmCancel = async (e) => {
    e.preventDefault()
    if (!cancelModalTicket) return
    const ticketId = cancelModalTicket.id
    setCancellingId(ticketId)
    try {
      await api.cancelTicket(ticketId, cancelReason)
      setCancelModalTicket(null)
      await loadTickets(ticketId)
      onNotify?.(`Request #${ticketId} cancelled.`)
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setCancellingId(null)
    }
  }

  const handleRateTechnician = async (e) => {
    e.preventDefault()
    if (!selectedTicket) return
    setSubmittingRating(true)
    try {
      const updated = await api.rateTicket(selectedTicket.id, ratingValue, ratingReview)
      setSelectedTicket(updated)
      setRatingReview('')
      await loadTickets(updated.id)
      onNotify?.('Thank you! Your technician rating was saved.')
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setSubmittingRating(false)
    }
  }

  const handleConfirmPayment = async (e) => {
    e.preventDefault()
    if (!paymentModalTicket) return
    setPayingTicketId(paymentModalTicket.id)
    try {
      const updated = await api.payTicket(paymentModalTicket.id, paymentMethod)
      setSelectedTicket(updated)
      setPaymentModalTicket(null)
      await loadTickets(updated.id)
      onNotify?.(
        updated.paymentStatus === 'PAID'
          ? `Payment confirmed (${updated.paymentReference})`
          : `Selected Pay on Visit (${updated.paymentReference})`
      )
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setPayingTicketId(null)
    }
  }

  const handleClaimWarranty = (ticket) => {
    onChangeSection?.('book')
    setApplianceType(ticket.applianceType || 'Split AC')
    setBrand(ticket.brand || '')
    setServiceAddress(ticket.serviceAddress || '')
    setContactPhone(ticket.contactPhone || '')
    setWarrantyClaimSourceId(ticket.id)
    setSymptomDescription(
      `Warranty follow-up for Receipt ${ticket.receipt?.receiptNumber || `#${ticket.id}`}: previous issue recurred (${ticket.symptomDescription}).`
    )
    onNotify?.(`Pre-filled 1-tap warranty claim from Receipt ${ticket.receipt?.receiptNumber || `#${ticket.id}`}.`)
  }

  const diySavedAmount = tickets
    .filter((t) => t.status === 'RESOLVED_BY_DIY')
    .reduce((sum, t) => sum + Number(t.diagnosis?.estimatedCostMin || 500), 0)

  const activeStepIndex = selectedTicket
    ? Math.max(0, STATUS_STEPS.indexOf(selectedTicket.status))
    : 0

  const displayedCitations =
    selectedTicket?.matchedManualCitations?.length > 0
      ? selectedTicket.matchedManualCitations
      : latestCitations

  const canCancel =
    selectedTicket && ['OPEN', 'AI_DIAGNOSED', 'ASSIGNED'].includes(selectedTicket.status)

  const dismissOnboarding = () => {
    setShowOnboarding(false)
    try {
      localStorage.setItem('fieldops_hide_guide', '1')
    } catch {
      // Ignore storage errors
    }
  }

  const activeTickets = tickets.filter(
    (t) => !['COMPLETED', 'CANCELLED', 'RESOLVED_BY_DIY'].includes(t.status)
  )
  const historyTickets = tickets.filter((t) =>
    ['COMPLETED', 'CANCELLED', 'RESOLVED_BY_DIY'].includes(t.status)
  )
  const filteredTickets =
    ticketFilter === 'active'
      ? activeTickets
      : ticketFilter === 'history'
        ? historyTickets
        : tickets

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
      {showOnboarding && activeSection === 'book' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ops-cyan/30 bg-ops-surface px-4 py-3 text-xs shadow-sm">
          <div className="flex flex-wrap items-center gap-2 text-slate-700">
            <span className="rounded-full bg-ops-cyan/10 px-2.5 py-0.5 font-semibold text-ops-cyan">
              How it works
            </span>
            <span>
              <strong>1.</strong> Describe your appliance problem &amp; address →{' '}
              <strong>2.</strong> Try safe DIY steps first →{' '}
              <strong>3.</strong> Book a verified pro with upfront fees &amp; warranty vault.
            </span>
          </div>
          <button
            type="button"
            onClick={dismissOnboarding}
            className="text-xs font-semibold text-slate-500 hover:text-slate-900"
          >
            Hide tips
          </button>
        </div>
      )}

      {activeSection === 'vault' ? (
        <ApplianceVaultPanel
          tickets={tickets}
          currency={currency}
          language={language}
          onDownloadPdf={handleDownloadPdf}
          onClaimWarranty={handleClaimWarranty}
        />
      ) : (
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-5">
          {activeSection === 'book' && (
          <section className="rounded-2xl border border-ops-border bg-ops-surface p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Sparkles className="h-4 w-4 text-ops-cyan" />
                {labels.requestHeading}
              </h2>
              <span className="text-xs text-slate-500">Takes ~1 minute</span>
            </div>

            {warrantyClaimSourceId && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                <span>Warranty follow-up linked to Request #{warrantyClaimSourceId}.</span>
                <button
                  type="button"
                  onClick={() => setWarrantyClaimSourceId(null)}
                  className="shrink-0 font-semibold text-amber-900 underline"
                >
                  Clear
                </button>
              </div>
            )}

            {fromQuickCheck && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-ops-cyan/30 bg-ops-cyan/10 px-3 py-2 text-xs text-slate-800">
                <span>Pre-filled from your Quick Symptom Check — confirm your location and submit below.</span>
                <button
                  type="button"
                  onClick={() => setFromQuickCheck(false)}
                  className="shrink-0 font-semibold text-ops-cyan hover:underline"
                >
                  Dismiss
                </button>
              </div>
            )}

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
                  className="min-h-9 rounded-lg border border-ops-border bg-ops-canvas px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-ops-cyan/50 hover:text-ops-cyan"
                >
                  Try: {preset.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleCreateAndDiagnose} className="mt-4 space-y-4">
              <div>
                <span className="mb-1.5 block text-xs font-medium text-slate-700">
                  {labels.step1Appliance}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {APPLIANCE_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setApplianceType(opt)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                        applianceType === opt
                          ? 'border-ops-cyan bg-ops-cyan/10 text-ops-cyan'
                          : 'border-ops-border bg-ops-canvas text-slate-600 hover:border-slate-400'
                      }`}
                    >
                      {getApplianceLabel(opt, language)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="repair-equipment" className="mb-1 block text-xs font-medium text-slate-700">
                    What needs fixing?
                  </label>
                  <input
                    id="repair-equipment"
                    type="text"
                    required
                    value={applianceType}
                    onChange={(e) => setApplianceType(e.target.value)}
                    placeholder="e.g. Split AC"
                    className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-ops-cyan focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="repair-brand" className="mb-1 block text-xs font-medium text-slate-700">
                    Brand <span className="font-normal text-slate-500">(optional)</span>
                  </label>
                  <input
                    id="repair-brand"
                    type="text"
                    list="brand-suggestions"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="e.g. Daikin, LG, Bosch"
                    className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-ops-cyan focus:outline-none"
                  />
                  <datalist id="brand-suggestions">
                    {BRAND_SUGGESTIONS.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700">{labels.tapScenario}</span>
                  <VoiceInputButton
                    language={language}
                    onTranscript={(spoken) =>
                      setSymptomDescription((prev) => (prev ? `${prev} ${spoken}` : spoken))
                    }
                    onStatusNote={setMicNote}
                  />
                </div>
                {micNote && <p className="mb-2 text-xs text-ops-cyan">{micNote}</p>}
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {scenarios.map((sc) => (
                    <button
                      key={sc.label}
                      type="button"
                      onClick={() => setSymptomDescription(sc.symptom)}
                      className="rounded-lg border border-ops-border bg-ops-canvas px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-ops-cyan hover:text-ops-cyan"
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="repair-description" className="mb-1 block text-xs font-medium text-slate-700">
                  What is happening?
                </label>
                <textarea
                  id="repair-description"
                  rows={3}
                  required
                  value={symptomDescription}
                  onChange={(e) => setSymptomDescription(e.target.value)}
                  placeholder="Describe what you see or hear (error codes, leaks, unusual noises, burning smell)..."
                  className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-ops-cyan focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="repair-photo-input" className="mb-1 block text-xs font-medium text-slate-700">
                  Add a photo <span className="font-normal text-slate-500">(optional, helps accuracy)</span>
                </label>
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="repair-photo-input"
                    className="flex min-h-11 flex-1 cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-ops-border bg-ops-canvas px-3.5 py-2 text-xs text-slate-700 transition hover:border-ops-cyan/50"
                  >
                    <span className="flex items-center gap-2">
                      <ImagePlus className="h-4 w-4 text-ops-cyan" />
                      {photoData ? 'Photo added — tap to change' : 'Take a photo or choose from device'}
                    </span>
                    <input
                      id="repair-photo-input"
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoUpload}
                      className="sr-only"
                    />
                  </label>
                  {photoData && (
                    <button
                      type="button"
                      onClick={() => setPhotoData(null)}
                      aria-label="Remove attached photo"
                      className="flex min-h-11 items-center gap-1 rounded-xl border border-ops-border bg-ops-canvas px-3 text-xs font-medium text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  )}
                </div>
                {photoData && (
                  <img
                    src={photoData.previewUrl}
                    alt="Uploaded appliance issue"
                    className="mt-2 h-28 w-full rounded-xl border border-ops-border object-cover"
                  />
                )}
              </div>

              <LocationPicker
                lat={issueLat}
                lng={issueLng}
                locationLabel={issueLocationLabel}
                label="Service address / pin"
                onChange={(nextLat, nextLng, nextLabel) => {
                  setIssueLat(nextLat)
                  setIssueLng(nextLng)
                  setIssueLocationLabel(nextLabel)
                }}
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="repair-street-address" className="mb-1 block text-xs font-medium text-slate-700">
                    Flat / Street Address &amp; Landmark <span className="font-normal text-slate-500">(optional)</span>
                  </label>
                  <input
                    id="repair-street-address"
                    type="text"
                    value={serviceAddress}
                    onChange={(e) => setServiceAddress(e.target.value)}
                    placeholder="e.g., Flat 402, Lotus Towers, near Central Park"
                    className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-ops-cyan focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="repair-contact-phone" className="mb-1 block text-xs font-medium text-slate-700">
                    Phone <span className="font-normal text-slate-500">(optional)</span>
                  </label>
                  <input
                    id="repair-contact-phone"
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-ops-cyan focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="repair-visit-slot" className="mb-1 block text-xs font-medium text-slate-700">
                    Preferred Visit Time
                  </label>
                  <select
                    id="repair-visit-slot"
                    value={preferredSlot}
                    onChange={(e) => setPreferredSlot(e.target.value)}
                    className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs font-medium text-slate-900 focus:border-ops-cyan focus:outline-none"
                  >
                    {VISIT_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedTicket && (
                <div className="flex items-center justify-between rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs">
                  <span className="flex items-center gap-1.5 text-slate-600">
                    <MapPin className="h-3.5 w-3.5 text-ops-cyan" />
                    Adjust new request pin on the map
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsSelectingLocation((current) => !current)}
                    aria-pressed={isSelectingLocation}
                    className="min-h-9 rounded-lg border border-ops-border bg-ops-surface px-3 text-xs font-semibold text-ops-cyan hover:bg-ops-elevated"
                  >
                    {isSelectingLocation ? 'Done adjusting map' : 'Pick on map'}
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ops-cyan to-ops-indigo px-4 py-2.5 text-sm font-bold text-white shadow-ops-glow transition hover:opacity-95 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> {labels.checkingBtn}
                  </>
                ) : (
                  <>
                    <Cpu className="h-4 w-4" /> {labels.submitRequestBtn}
                  </>
                )}
              </button>
            </form>
          </section>
          )}

          {/* My Repair Requests & History Selector (primary on 'repairs', compact link strip on 'book') */}
          {activeSection === 'book' && tickets.length > 0 && (
            <section className="flex items-center justify-between gap-3 rounded-2xl border border-ops-border bg-ops-surface px-4 py-3 text-xs shadow-sm">
              <div>
                <span className="font-bold text-slate-900">
                  {tickets.length} {labels.yourRequests}
                </span>
                {diySavedAmount > 0 && (
                  <span className="ml-2 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-800">
                    Saved {formatMoney(diySavedAmount, currency)} DIY
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => onChangeSection?.('repairs')}
                className="shrink-0 font-bold text-ops-cyan hover:underline"
              >
                View history →
              </button>
            </section>
          )}

          {activeSection === 'repairs' && (
          <section className="rounded-2xl border border-ops-border bg-ops-surface p-5 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  {labels.yourRequests} ({filteredTickets.length})
                </h3>
                {diySavedAmount > 0 && (
                  <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-800">
                    Saved {formatMoney(diySavedAmount, currency)} DIY
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeSection?.('book')}
                  className="rounded-lg border border-ops-cyan/40 bg-ops-cyan/10 px-2.5 py-1 text-[11px] font-bold text-ops-cyan hover:bg-ops-cyan/20"
                >
                  + New
                </button>
                <button
                  type="button"
                  onClick={() => loadTickets(selectedTicket?.id)}
                  aria-label="Refresh repair requests"
                  title="Refresh repair requests"
                  className="flex min-h-9 min-w-9 items-center justify-center rounded-lg p-1 text-slate-500 hover:bg-ops-elevated hover:text-slate-900"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="mb-3 flex gap-1.5">
              {[
                { id: 'all', label: `All (${tickets.length})` },
                { id: 'active', label: `Active (${activeTickets.length})` },
                { id: 'history', label: `History (${historyTickets.length})` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTicketFilter(f.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    ticketFilter === f.id
                      ? 'bg-slate-900 text-white'
                      : 'border border-ops-border bg-ops-canvas text-slate-600 hover:border-slate-400'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="max-h-[460px] space-y-2.5 overflow-y-auto pr-1">
              {filteredTickets.map((t) => (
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
                      ? 'border-ops-cyan bg-ops-cyan/5 shadow-sm'
                      : 'border-ops-border bg-ops-canvas hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900">
                      #{t.id} • {t.brand ? `${t.brand} ` : ''}
                      {t.applianceType}
                    </span>
                    <span className="rounded-md border border-ops-border bg-ops-surface px-2 py-0.5 text-[11px] font-semibold text-ops-cyan">
                      {STATUS_LABELS[t.status] || t.status}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-1 text-xs text-slate-600">{t.symptomDescription}</p>
                </button>
              ))}
              {filteredTickets.length === 0 && (
                <p className="text-xs text-slate-500">
                  No matching repair requests yet. Use Check &amp; Book to create one.
                </p>
              )}
            </div>
          </section>
          )}
        </div>

        <div className="min-w-0 space-y-6 lg:col-span-7">
          <LiveDispatchMap
            issueLat={selectedTicket && !isSelectingLocation ? selectedTicket.issueLat : issueLat}
            issueLng={selectedTicket && !isSelectingLocation ? selectedTicket.issueLng : issueLng}
            radiusKm={searchRadiusKm}
            nearbyTechnicians={isSelectingLocation ? [] : nearbyTechs}
            assignedTechnician={isSelectingLocation ? null : selectedTicket?.technician || null}
            onSelectLocation={
              !selectedTicket || isSelectingLocation
                ? (lat, lng) => {
                    setIssueLat(lat)
                    setIssueLng(lng)
                    setIssueLocationLabel('Pinned on map')
                  }
                : null
            }
          />

          {selectedTicket ? (
            <>
              {/* Live Status Card */}
              <div ref={assessmentRef} className="rounded-2xl border border-ops-border bg-ops-surface p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold text-ops-cyan">Request #{selectedTicket.id}</span>
                    <h2 className="text-lg font-bold text-slate-900">
                      {selectedTicket.brand ? `${selectedTicket.brand} ` : ''}
                      {selectedTicket.applianceType}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-600">{selectedTicket.symptomDescription}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {liveTelemetry && (
                      <div className="inline-flex items-center gap-2 rounded-full border border-ops-cyan/40 bg-ops-cyan/10 px-3 py-1 text-xs font-semibold text-ops-cyan">
                        <Navigation className="h-3.5 w-3.5 animate-pulse" />
                        {liveTelemetry.remainingKm} km away • ~{liveTelemetry.etaMinutes} min ETA
                      </div>
                    )}

                    {selectedTicket.status === 'OPEN' && (
                      <button
                        type="button"
                        disabled={diagnosingId === selectedTicket.id}
                        onClick={() => handleRunDiagnosis(selectedTicket.id)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-ops-cyan/40 bg-ops-cyan/10 px-3 py-1.5 text-xs font-semibold text-ops-cyan hover:bg-ops-cyan/20"
                      >
                        <Cpu className="h-3.5 w-3.5" />
                        {diagnosingId === selectedTicket.id ? 'Checking...' : 'Run repair check'}
                      </button>
                    )}

                    {canCancel && (
                      <button
                        type="button"
                        disabled={cancellingId === selectedTicket.id}
                        onClick={() => {
                          setCancelReason(CANCEL_REASONS[0])
                          setCancelModalTicket(selectedTicket)
                        }}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        {cancellingId === selectedTicket.id ? 'Cancelling...' : labels.cancelRequest}
                      </button>
                    )}
                  </div>
                </div>

                {(selectedTicket.serviceAddress || selectedTicket.preferredSlot || selectedTicket.contactPhone) && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    {selectedTicket.serviceAddress && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-ops-cyan" />
                        {selectedTicket.serviceAddress}
                      </span>
                    )}
                    {selectedTicket.preferredSlot && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-ops-amber" />
                        {selectedTicket.preferredSlot}
                      </span>
                    )}
                    {selectedTicket.contactPhone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5 text-slate-500" />
                        {selectedTicket.contactPhone}
                      </span>
                    )}
                  </div>
                )}

                {(selectedTicket.beforePhotoBase64 || ticketPhotos[selectedTicket.id]) && (
                  <img
                    src={
                      selectedTicket.beforePhotoBase64
                        ? `data:image/jpeg;base64,${selectedTicket.beforePhotoBase64}`
                        : ticketPhotos[selectedTicket.id]
                    }
                    alt="Submitted issue"
                    className="mt-3 h-36 w-full rounded-xl border border-ops-border object-cover sm:w-64"
                  />
                )}

                {selectedTicket.status === 'CANCELLED' ? (
                  <div className="mt-4 rounded-xl border border-slate-300 bg-ops-canvas px-4 py-3 text-xs text-slate-700">
                    This repair request was cancelled
                    {selectedTicket.cancelReason ? ` (${selectedTicket.cancelReason})` : ''}. You can submit a new request anytime on the left.
                  </div>
                ) : selectedTicket.status === 'RESOLVED_BY_DIY' ? (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                    Marked resolved via safe DIY steps.
                  </div>
                ) : (
                  <div className="mt-5 overflow-x-auto">
                    <div className="grid min-w-[540px] grid-cols-6 gap-2">
                      {STATUS_STEPS.map((step, idx) => {
                        const active = idx <= activeStepIndex
                        return (
                          <div key={step} className="space-y-1.5">
                            <div
                              className={`h-1.5 rounded-full transition ${
                                active
                                  ? 'bg-gradient-to-r from-ops-cyan to-emerald-600'
                                  : 'bg-ops-border'
                              }`}
                            />
                            <p
                              className={`text-xs ${
                                active ? 'font-semibold text-slate-900' : 'text-slate-500'
                              }`}
                            >
                              {STATUS_LABELS[step]}
                            </p>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>

                  {/* AI Assessment Card */}
              {selectedTicket.diagnosis && (
                <div className="space-y-4 rounded-2xl border border-ops-border bg-ops-surface p-5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Cpu className="h-4 w-4 text-ops-cyan" />
                      <h3 className="text-sm font-bold text-slate-900">{labels.repairAssessment}</h3>
                      {displayedCitations.length > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          <BookOpen className="h-3 w-3" /> {labels.groundedManualBadge}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          {labels.generalEstimateBadge}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-slate-500">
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
                    <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                      <div>
                        <span className="font-bold">{labels.safetyWarning} </span>
                        {selectedTicket.diagnosis.safetyWarnings}
                      </div>
                    </div>
                  )}

                  <p className="text-sm leading-relaxed text-slate-800">
                    {selectedTicket.diagnosis.probableCause}
                  </p>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-ops-border bg-ops-canvas p-3">
                      <span className="text-[11px] text-slate-500">{labels.recommendedTools}</span>
                      <p className="mt-1 text-xs font-medium text-slate-800">
                        {selectedTicket.diagnosis.recommendedTools}
                      </p>
                    </div>
                    <div className="rounded-xl border border-ops-border bg-ops-canvas p-3">
                      <span className="text-[11px] text-slate-500">{labels.estimatedCost}</span>
                      <p className="mt-1 font-mono text-sm font-bold text-emerald-800">
                        {formatMoney(selectedTicket.diagnosis.estimatedCostMin, currency)} –{' '}
                        {formatMoney(selectedTicket.diagnosis.estimatedCostMax, currency)}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-500">{labels.estimateRangeNote}</p>
                    </div>
                    <div className="rounded-xl border border-ops-border bg-ops-canvas p-3">
                      <span className="text-[11px] text-slate-500">{labels.estimatedTime}</span>
                      <p className="mt-1 flex items-center gap-1.5 font-mono text-sm font-bold text-ops-cyan">
                        <Clock className="h-3.5 w-3.5" />
                        ~{selectedTicket.diagnosis.estimatedMinutes} mins
                      </p>
                    </div>
                  </div>

                  {displayedCitations.length > 0 && (
                    <div className="space-y-2 rounded-xl border border-ops-border bg-ops-canvas p-3.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-ops-amber">
                        <BookOpen className="h-3.5 w-3.5" />
                        Helpful notes from equipment manuals
                      </div>
                      {displayedCitations.map((c, idx) => (
                        <div key={idx} className="text-xs text-slate-700">
                          <span className="font-mono text-[11px] font-semibold text-ops-cyan">
                            [{c.documentTitle} • Page {c.pageNumber}]
                          </span>{' '}
                          {c.excerpt}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Watch & Listen DIY Guide OR Safety Gate */}
                  {selectedTicket.status === 'RESOLVED_BY_DIY' ? (
                    <div className="space-y-3 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs text-emerald-900">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                          <span>
                            <strong>Resolved by You!</strong> Fixed using the DIY guide (~
                            {formatMoney(selectedTicket.diagnosis.estimatedCostMin, currency)} saved).
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setReopenDiyGuide((v) => !v)}
                          className="font-semibold text-emerald-800 underline hover:text-emerald-950"
                        >
                          {reopenDiyGuide ? 'Hide DIY guide' : 'View DIY guide again'}
                        </button>
                      </div>
                      {reopenDiyGuide && (
                        <DiyVisualPlayer
                          applianceType={selectedTicket.applianceType}
                          symptomDescription={selectedTicket.symptomDescription}
                          diyEligible={selectedTicket.diagnosis.diyEligible}
                          customSteps={selectedTicket.diagnosis.diySteps || []}
                          language={language}
                        />
                      )}
                    </div>
                  ) : selectedTicket.diagnosis.diyEligible &&
                    selectedTicket.diagnosis.diySteps?.length > 0 &&
                    selectedTicket.status === 'AI_DIAGNOSED' ? (
                    <div className="space-y-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                          <Sparkles className="h-4 w-4 text-emerald-700" />
                          Try Safe DIY First (Save {formatMoney(selectedTicket.diagnosis.estimatedCostMin, currency)}–
                          {formatMoney(selectedTicket.diagnosis.estimatedCostMax, currency)})
                        </span>
                        <span className="font-mono text-[11px] font-medium text-emerald-800">
                          Watch &amp; Listen
                        </span>
                      </div>

                      <DiyVisualPlayer
                        applianceType={selectedTicket.applianceType}
                        symptomDescription={selectedTicket.symptomDescription}
                        diyEligible={selectedTicket.diagnosis.diyEligible}
                        customSteps={selectedTicket.diagnosis.diySteps || []}
                        language={language}
                        checkedSteps={checkedDiySteps}
                        onToggleStep={(idx, checked) =>
                          setCheckedDiySteps((prev) => ({ ...prev, [idx]: checked }))
                        }
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-xs font-bold text-emerald-900">{labels.didFix}</span>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={resolvingDiyId === selectedTicket.id}
                            onClick={() => handleResolveByDiy(selectedTicket.id)}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {resolvingDiyId === selectedTicket.id ? 'Closing...' : labels.fixedBtn}
                          </button>
                          <a
                            href="#choose-technician-panel"
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-ops-border bg-ops-surface px-3.5 py-2 text-xs font-semibold text-slate-800 hover:border-ops-cyan/50"
                          >
                            {labels.bookProBtn}
                          </a>
                        </div>
                      </div>
                    </div>
                  ) : (
                    !selectedTicket.diagnosis.diyEligible &&
                    !selectedTicket.technician &&
                    !['RESOLVED_BY_DIY', 'CANCELLED', 'COMPLETED'].includes(selectedTicket.status) && (
                      <div className="space-y-3">
                        <DiyVisualPlayer
                          applianceType={selectedTicket.applianceType}
                          symptomDescription={selectedTicket.symptomDescription}
                          diyEligible={false}
                          language={language}
                        />
                        <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                          <strong>Safety Notice:</strong> This issue requires certified tools or high-voltage
                          handling. Please book a nearby technician below.
                        </div>
                      </div>
                    )
                  )}
                </div>
              )}

              {/* Assigned Service Pro Card + Persistent Live ETA + Chat */}
              {selectedTicket.technician && (
                <div className="space-y-4 rounded-2xl border border-ops-cyan/35 bg-ops-surface p-5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-ops-cyan">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                        {labels.assignedPro} • Verified Pro
                      </span>
                      <h3 className="text-base font-bold text-slate-900">
                        {selectedTicket.technician.fullName}
                      </h3>
                      <p className="text-xs text-slate-600">
                        {selectedTicket.technician.specialty} Specialist • ★ {selectedTicket.technician.rating} • Visit fee:{' '}
                        {formatMoney(selectedTicket.technician.visitingFee ?? 299, currency)}
                      </p>
                      {selectedTicket.status !== 'COMPLETED' && (() => {
                        const km =
                          liveTelemetry?.remainingKm ??
                          calcApproxKm(
                            selectedTicket.issueLat,
                            selectedTicket.issueLng,
                            selectedTicket.technician.currentLat,
                            selectedTicket.technician.currentLng
                          )
                        const eta =
                          liveTelemetry?.etaMinutes ?? (km != null ? 10 + Math.round(km * 3) : null)
                        return km != null ? (
                          <p className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-ops-cyan">
                            <Navigation className="h-3.5 w-3.5" />
                            {km} km away • Estimated arrival ~{eta} min
                          </p>
                        ) : null
                      })()}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedTicket.paymentStatus === 'PAID' ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Paid ({selectedTicket.paymentMethod}) • {selectedTicket.paymentReference}
                        </span>
                      ) : selectedTicket.paymentStatus === 'PAY_ON_VISIT' ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                          Pay on Visit • {selectedTicket.paymentReference}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentMethod('UPI')
                            setPaymentModalTicket(selectedTicket)
                          }}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-gradient-to-r from-ops-cyan to-ops-indigo px-3.5 py-1 text-xs font-bold text-white shadow-sm hover:opacity-95"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          {selectedTicket.receipt ? 'Pay Final Invoice' : 'Pay Visit Fee'}
                        </button>
                      )}
                      <span className="rounded-full border border-ops-cyan/30 bg-ops-cyan/10 px-3 py-1 text-xs font-semibold text-ops-cyan">
                        {STATUS_LABELS[selectedTicket.status] || selectedTicket.status}
                      </span>
                    </div>
                  </div>

                  <TicketChatPanel
                    ticketId={selectedTicket.id}
                    viewerRole="CUSTOMER"
                    refreshKey={chatRefreshKey}
                    onNotify={onNotify}
                    readOnly={selectedTicket.status === 'COMPLETED' || selectedTicket.status === 'CANCELLED'}
                  />
                </div>
              )}

              {/* Warranty Receipt, Inline Before/After Photos, Itemized Bill, Rating & Claim */}
              {selectedTicket.receipt && (
                <div className="space-y-4 rounded-2xl border border-emerald-300 bg-emerald-50 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
                        <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                        {labels.warrantyIssued} • {selectedTicket.receipt.receiptNumber}
                      </div>
                      <p className="text-xs text-slate-800">{selectedTicket.receipt.workSummary}</p>
                      <div className="flex flex-wrap gap-2 pt-1 font-mono text-[11px] text-slate-700">
                        {selectedTicket.receipt.visitingFeeAmount != null && (
                          <span className="rounded bg-white/80 px-2 py-0.5">
                            Visit: {formatMoney(selectedTicket.receipt.visitingFeeAmount, currency)}
                          </span>
                        )}
                        {selectedTicket.receipt.partsAmount != null && (
                          <span className="rounded bg-white/80 px-2 py-0.5">
                            Parts: {formatMoney(selectedTicket.receipt.partsAmount, currency)}
                          </span>
                        )}
                        {selectedTicket.receipt.laborAmount != null && (
                          <span className="rounded bg-white/80 px-2 py-0.5">
                            Labor: {formatMoney(selectedTicket.receipt.laborAmount, currency)}
                          </span>
                        )}
                        <span className="rounded bg-emerald-700 px-2 py-0.5 font-bold text-white">
                          Total Paid: {formatMoney(selectedTicket.receipt.totalAmount, currency)}
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-slate-600">
                        Valid until {selectedTicket.receipt.validUntil} ({selectedTicket.receipt.warrantyDays} days)
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={downloadingPdf}
                        onClick={() => handleDownloadPdf(selectedTicket.id)}
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:opacity-50"
                      >
                        <FileDown className="h-4 w-4" />
                        {downloadingPdf ? 'Generating...' : labels.downloadPdf}
                      </button>
                      {selectedTicket.receipt.validUntil >= new Date().toISOString().slice(0, 10) && (
                        <button
                          type="button"
                          onClick={() => handleClaimWarranty(selectedTicket)}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-50"
                        >
                          <Wrench className="h-3.5 w-3.5 text-amber-700" />
                          Claim Warranty
                        </button>
                      )}
                    </div>
                  </div>

                  {(selectedTicket.beforePhotoBase64 || selectedTicket.receipt.afterPhotoBase64) && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {selectedTicket.beforePhotoBase64 && (
                        <div className="rounded-xl border border-emerald-200 bg-white p-2">
                          <span className="mb-1 block text-[10px] font-bold uppercase text-slate-500">
                            Before Repair
                          </span>
                          <img
                            src={`data:image/jpeg;base64,${selectedTicket.beforePhotoBase64}`}
                            alt="Before repair"
                            className="h-32 w-full rounded-lg object-cover"
                          />
                        </div>
                      )}
                      {selectedTicket.receipt.afterPhotoBase64 && (
                        <div className="rounded-xl border border-emerald-200 bg-white p-2">
                          <span className="mb-1 block text-[10px] font-bold uppercase text-emerald-800">
                            After Repair (Verified)
                          </span>
                          <img
                            src={`data:image/jpeg;base64,${selectedTicket.receipt.afterPhotoBase64}`}
                            alt="After repair"
                            className="h-32 w-full rounded-lg object-cover"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {selectedTicket.customerRating ? (
                    <div className="rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 text-xs text-slate-800">
                      <span className="inline-flex items-center gap-1 font-bold text-amber-800">
                        <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                        You rated {selectedTicket.technician?.fullName}: {selectedTicket.customerRating}/5
                      </span>
                      {selectedTicket.customerReview && (
                        <p className="mt-0.5 text-slate-600">&ldquo;{selectedTicket.customerReview}&rdquo;</p>
                      )}
                    </div>
                  ) : (
                    <form
                      onSubmit={handleRateTechnician}
                      className="space-y-2 rounded-xl border border-emerald-200 bg-white p-3.5 text-xs"
                    >
                      <span className="block font-bold text-slate-900">
                        Rate {selectedTicket.technician?.fullName || 'Service Pro'}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRatingValue(star)}
                            aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
                            className="rounded-lg border border-ops-border px-2 py-1 hover:border-amber-400"
                          >
                            <Star
                              className={`h-4 w-4 ${
                                star <= ratingValue ? 'fill-amber-500 text-amber-500' : 'text-slate-300'
                              }`}
                            />
                          </button>
                        ))}
                        <span className="ml-1 font-mono font-semibold text-slate-700">{ratingValue}/5</span>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={ratingReview}
                          onChange={(e) => setRatingReview(e.target.value)}
                          placeholder="Optional quick feedback (e.g., on-time & explained the fault)..."
                          className="min-w-0 flex-1 rounded-lg border border-ops-border bg-ops-canvas px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-emerald-600 focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={submittingRating}
                          className="rounded-lg bg-ops-amber px-3.5 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                        >
                          {submittingRating ? 'Saving...' : 'Submit Rating'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {/* Technician Picker (or Helpful Empty State) */}
              {!selectedTicket.technician &&
                selectedTicket.diagnosis &&
                !['RESOLVED_BY_DIY', 'CANCELLED', 'COMPLETED'].includes(selectedTicket.status) && (
                  <div
                    id="choose-technician-panel"
                    className="rounded-2xl border border-ops-border bg-ops-surface p-5 shadow-sm"
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                          <Wrench className="h-4 w-4 text-ops-amber" />
                          {labels.choosePro}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-600">
                          Upfront inspection fees &amp; arrival times within {searchRadiusKm} km. Final quote approved before work starts.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowAllSpecialties((v) => !v)}
                          aria-pressed={showAllSpecialties}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                            showAllSpecialties
                              ? 'border-ops-cyan bg-ops-cyan/10 text-ops-cyan'
                              : 'border-ops-border bg-ops-canvas text-slate-700 hover:border-ops-cyan/40'
                          }`}
                        >
                          {showAllSpecialties ? 'Showing all pros' : 'Show all specialties'}
                        </button>
                        <label htmlFor="search-radius-select" className="text-xs text-slate-600">
                          Radius:
                        </label>
                        <select
                          id="search-radius-select"
                          value={searchRadiusKm}
                          onChange={(e) => setSearchRadiusKm(Number(e.target.value))}
                          className="rounded-lg border border-ops-border bg-ops-canvas px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                        >
                          {RADIUS_OPTIONS.map((km) => (
                            <option key={km} value={km}>
                              {km} km
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {nearbyTechs.length > 0 ? (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {nearbyTechs.map((tech, index) => (
                          <div
                            key={tech.technicianId}
                            className={`space-y-3 rounded-xl border bg-ops-canvas px-3.5 py-3 ${
                              index === 0 ? 'border-ops-cyan/50' : 'border-ops-border'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="text-sm font-semibold text-slate-900">{tech.fullName}</p>
                                  {tech.verified && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                                      <ShieldCheck className="h-3 w-3" />
                                      Verified
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-600">
                                  {tech.specialty} • ★ {tech.rating} ({tech.ratingCount ?? tech.completedJobs} reviews)
                                </p>
                              </div>
                              {index === 0 && (
                                <span className="shrink-0 rounded border border-ops-cyan/30 bg-ops-cyan/10 px-2 py-1 text-[10px] font-semibold text-ops-cyan">
                                  Best match
                                </span>
                              )}
                            </div>
                            <div className="flex items-center justify-between gap-3">
                              <div className="font-mono">
                                <p className="text-xs font-bold text-ops-cyan">
                                  {tech.distanceKm} km away • ETA ~{tech.estimatedArrivalMinutes}m
                                </p>
                                <p className="text-[11px] font-semibold text-slate-700">
                                  Visit fee: {formatMoney(tech.visitingFee ?? 299, currency)}
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={assigningTechnicianId !== null}
                                onClick={() => openBookingModal(tech)}
                                className="min-h-10 rounded-lg bg-ops-cyan px-3.5 py-2 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                              >
                                {assigningTechnicianId === tech.technicianId ? 'Booking...' : 'Book this Pro'}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-3 rounded-xl border border-dashed border-ops-border bg-ops-canvas p-4 text-xs text-slate-600">
                        <p>
                          No available {showAllSpecialties ? '' : `${selectedTicket.diagnosis.faultCategory} `}
                          technicians found within <strong>{searchRadiusKm} km</strong> of your pinned location.
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          {!showAllSpecialties && (
                            <button
                              type="button"
                              onClick={() => setShowAllSpecialties(true)}
                              className="rounded-lg border border-ops-cyan/40 bg-ops-surface px-3 py-1.5 font-semibold text-ops-cyan hover:bg-ops-cyan/10"
                            >
                              Show all specialties
                            </button>
                          )}
                          {searchRadiusKm < 100 && (
                            <button
                              type="button"
                              onClick={() => setSearchRadiusKm(100)}
                              className="rounded-lg border border-ops-cyan/40 bg-ops-surface px-3 py-1.5 font-semibold text-ops-cyan hover:bg-ops-cyan/10"
                            >
                              Expand search to 100 km
                            </button>
                          )}
                          <span>
                            Your request is also visible on the open dispatch board for any technician to claim.
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-ops-border bg-ops-surface p-8 text-center text-sm text-slate-600">
              Submit a repair request on the left to see your assessment, nearby professionals, and live status here.
            </div>
          )}
        </div>
      </div>
      )}

      {/* Booking Confirmation Modal */}
      {bookingModalTech && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="booking-modal-title"
        >
          <form
            onSubmit={handleConfirmBooking}
            className="w-full max-w-md space-y-4 rounded-2xl border border-ops-border bg-ops-surface p-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wide text-ops-cyan">
                  Confirm Service Pro Booking
                </span>
                <h3 id="booking-modal-title" className="text-base font-bold text-slate-900">
                  {bookingModalTech.fullName} ({bookingModalTech.specialty})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBookingModalTech(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
              <p className="font-bold">
                Upfront inspection fee: {formatMoney(bookingModalTech.visitingFee ?? 299, currency)}
              </p>
              <p className="mt-0.5 text-[11px] text-emerald-800">
                Adjusted in final repair bill if you approve the repair. No surprise charges before your approval.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="modal-visit-slot" className="mb-1 block text-xs font-medium text-slate-700">
                  Preferred visit time slot
                </label>
                <select
                  id="modal-visit-slot"
                  value={bookingSlot}
                  onChange={(e) => setBookingSlot(e.target.value)}
                  className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs font-medium text-slate-900"
                >
                  {VISIT_SLOTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="modal-address" className="mb-1 block text-xs font-medium text-slate-700">
                  Flat / Street Address
                </label>
                <input
                  id="modal-address"
                  type="text"
                  value={bookingAddress}
                  onChange={(e) => setBookingAddress(e.target.value)}
                  placeholder="House/Flat No, Floor, Landmark..."
                  className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="modal-phone" className="mb-1 block text-xs font-medium text-slate-700">
                  Contact Phone (optional)
                </label>
                <input
                  id="modal-phone"
                  type="tel"
                  value={bookingPhone}
                  onChange={(e) => setBookingPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBookingModalTech(null)}
                className="min-h-10 rounded-xl border border-ops-border px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-ops-canvas"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={assigningTechnicianId !== null}
                className="min-h-10 rounded-xl bg-ops-cyan px-4 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
              >
                {assigningTechnicianId !== null ? 'Confirming...' : 'Confirm & Book Pro'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Cancel Request Confirmation Modal */}
      {cancelModalTicket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-modal-title"
        >
          <form
            onSubmit={handleConfirmCancel}
            className="w-full max-w-md space-y-4 rounded-2xl border border-ops-border bg-ops-surface p-5 shadow-xl"
          >
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wide text-rose-700">
                Cancel Request #{cancelModalTicket.id}
              </span>
              <h3 id="cancel-modal-title" className="text-base font-bold text-slate-900">
                Why are you cancelling?
              </h3>
            </div>

            <div className="space-y-2">
              {CANCEL_REASONS.map((r) => (
                <label
                  key={r}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs text-slate-800"
                >
                  <input
                    type="radio"
                    name="cancel-reason"
                    checked={cancelReason === r}
                    onChange={() => setCancelReason(r)}
                    className="accent-rose-600"
                  />
                  {r}
                </label>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCancelModalTicket(null)}
                className="min-h-10 rounded-xl border border-ops-border px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-ops-canvas"
              >
                Keep Request
              </button>
                <button
                  type="submit"
                  disabled={cancellingId !== null}
                  className="min-h-10 rounded-xl bg-rose-700 px-4 py-2 text-xs font-bold text-white hover:bg-rose-800 disabled:opacity-50"
                >
                  {cancellingId !== null ? 'Cancelling...' : 'Confirm Cancel'}
                </button>
              </div>
            </form>
          </div>
        )}

      {/* Payment Checkout Modal */}
      {paymentModalTicket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="payment-modal-title"
        >
          <form
            onSubmit={handleConfirmPayment}
            className="w-full max-w-md space-y-4 rounded-2xl border border-ops-border bg-ops-surface p-5 shadow-xl"
          >
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wide text-ops-cyan">
                Checkout • Ticket #{paymentModalTicket.id}
              </span>
              <h3 id="payment-modal-title" className="text-base font-bold text-slate-900">
                {paymentModalTicket.receipt ? 'Pay Repair Invoice' : 'Pre-Pay Visit Inspection Fee'}
              </h3>
              <p className="mt-1 font-mono text-sm font-bold text-slate-800">
                Amount:{' '}
                {formatMoney(
                  paymentModalTicket.receipt?.totalAmount ??
                    paymentModalTicket.technician?.visitingFee ??
                    299,
                  currency
                )}
              </p>
            </div>

            <div className="space-y-2">
              {[
                { id: 'UPI', label: 'UPI Instant Pay (GPay / PhonePe / Paytm)' },
                { id: 'CARD', label: 'Credit / Debit Card' },
                { id: 'CASH_ON_VISIT', label: 'Cash / Pay Pro on Visit' },
              ].map((opt) => (
                <label
                  key={opt.id}
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-ops-border bg-ops-canvas px-3 py-2.5 text-xs font-medium text-slate-800"
                >
                  <input
                    type="radio"
                    name="payment-method"
                    checked={paymentMethod === opt.id}
                    onChange={() => setPaymentMethod(opt.id)}
                    className="accent-ops-cyan"
                  />
                  {opt.label}
                </label>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPaymentModalTicket(null)}
                className="min-h-10 rounded-xl border border-ops-border px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-ops-canvas"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={payingTicketId !== null}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-ops-cyan to-ops-indigo px-4 py-2 text-xs font-bold text-white hover:opacity-95 disabled:opacity-50"
              >
                <CreditCard className="h-3.5 w-3.5" />
                {payingTicketId !== null ? 'Processing...' : 'Confirm Payment'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
