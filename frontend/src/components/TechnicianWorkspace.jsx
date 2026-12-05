import { useCallback, useEffect, useState } from 'react'
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  ImagePlus,
  Navigation,
  Radio,
  RefreshCw,
  Send,
  Wrench,
} from 'lucide-react'
import { api, resizeImageToBase64 } from '../services/api'
import LiveDispatchMap from './LiveDispatchMap'

const RAG_SUGGESTIONS = [
  'Daikin Split AC flashing E4 error code — what should I inspect?',
  'LG washer showing OE drain timeout — what resistance should the pump read?',
]

export default function TechnicianWorkspace({ onNotify }) {
  const [openTickets, setOpenTickets] = useState([])
  const [myJobs, setMyJobs] = useState([])
  const [activeJob, setActiveJob] = useState(null)

  const [claimingId, setClaimingId] = useState(null)
  const [movingGps, setMovingGps] = useState(false)
  const [completing, setCompleting] = useState(false)

  const [workSummary, setWorkSummary] = useState(
    'Flushed blocked condensate drain line, tested float switch continuity, and verified cooling.'
  )
  const [afterPhoto, setAfterPhoto] = useState(null)
  const [totalAmount, setTotalAmount] = useState('1250.00')
  const [warrantyDays, setWarrantyDays] = useState('90')

  // PDF Manual RAG Assistant State
  const [question, setQuestion] = useState('')
  const [ragBrand, setRagBrand] = useState('')
  const [ragLoading, setRagLoading] = useState(false)
  const [ragResult, setRagResult] = useState(null)

  const refreshAll = useCallback(async (keepActiveId = null) => {
    try {
      const [openList, assignedList] = await Promise.all([
        api.getOpenDispatchTickets(),
        api.getMyTickets(),
      ])
      setOpenTickets(openList)
      setMyJobs(assignedList)
      if (assignedList.length > 0) {
        const preferred =
          (keepActiveId && assignedList.find((j) => j.id === keepActiveId)) ||
          assignedList.find((j) => j.status !== 'COMPLETED') ||
          assignedList[0]
        setActiveJob(preferred)
      }
    } catch (err) {
      onNotify?.(err.message, 'error')
    }
  }, [onNotify])

  useEffect(() => {
    let active = true
    Promise.all([api.getOpenDispatchTickets(), api.getMyTickets()])
      .then(([openList, assignedList]) => {
        if (!active) return
        setOpenTickets(openList)
        setMyJobs(assignedList)
        if (assignedList.length > 0) {
          setActiveJob(assignedList.find((j) => j.status !== 'COMPLETED') || assignedList[0])
        }
      })
      .catch((err) => {
        if (active) onNotify?.(err.message, 'error')
      })
    return () => {
      active = false
    }
  }, [onNotify])

  const handleClaim = async (ticketId) => {
    setClaimingId(ticketId)
    try {
      const claimed = await api.claimTicket(ticketId)
      onNotify?.(`Claimed Ticket #${claimed.id}. Ready to dispatch!`)
      await refreshAll(claimed.id)
    } catch (err) {
      onNotify?.(err.message, 'error')
      await refreshAll()
    } finally {
      setClaimingId(null)
    }
  }

  /**
   * Simulates realistic field movement: steps 40% closer from technician's current
   * coordinates toward the customer's issue coordinates and triggers live SSE broadcast.
   */
  const handleSimulateGpsStep = async () => {
    if (!activeJob?.technician) return
    setMovingGps(true)
    try {
      const curLat = activeJob.technician.currentLat
      const curLng = activeJob.technician.currentLng
      const nextLat = curLat + (activeJob.issueLat - curLat) * 0.45
      const nextLng = curLng + (activeJob.issueLng - curLng) * 0.45

      const updated = await api.updateTechnicianLocation(activeJob.id, nextLat, nextLng)
      setActiveJob(updated)
      await refreshAll(updated.id)
      onNotify?.(`Live GPS streamed for Ticket #${updated.id} (${updated.status})`)
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setMovingGps(false)
    }
  }

  const handleCompleteJob = async (e) => {
    e.preventDefault()
    if (!activeJob) return
    if (!afterPhoto || afterPhoto.ticketId !== activeJob.id) {
      onNotify?.('Attach an after-repair photo before completing the job', 'error')
      return
    }
    setCompleting(true)
    try {
      const completed = await api.completeTicket(activeJob.id, {
        workSummary,
        totalAmount: Number(totalAmount),
        warrantyDays: Number(warrantyDays),
        afterPhotoBase64: afterPhoto.base64,
      })
      setAfterPhoto(null)
      onNotify?.(`Ticket #${completed.id} completed • Receipt ${completed.receipt?.receiptNumber} issued`)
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

  return (
    <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
      <div className="space-y-6 lg:col-span-7">
        <section className="rounded-2xl border border-ops-border bg-ops-surface p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <Radio className="h-4 w-4 text-ops-amber animate-pulse" />
              Available repair requests ({openTickets.length})
            </h2>
            <button
              type="button"
              onClick={() => refreshAll(activeJob?.id)}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-ops-elevated hover:text-white"
              aria-label="Refresh repair requests"
              title="Refresh repair requests"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-2.5">
            {openTickets.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ops-border bg-ops-canvas p-3.5"
              >
                <div className="space-y-0.5 max-w-md">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-ops-cyan">#{t.id}</span>
                    <span className="text-sm font-semibold text-white">
                      {t.brand ? `${t.brand} ` : ''}
                      {t.applianceType}
                    </span>
                    <span className="rounded bg-ops-surface px-2 py-0.5 font-mono text-[10px] text-slate-300">
                      {t.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{t.symptomDescription}</p>
                </div>

                <button
                  type="button"
                  disabled={claimingId === t.id}
                  onClick={() => handleClaim(t.id)}
                  className="rounded-xl bg-ops-amber px-4 py-2 text-xs font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
                >
                  {claimingId === t.id ? 'Taking job...' : 'Take this job'}
                </button>
              </div>
            ))}
            {openTickets.length === 0 && (
              <p className="text-xs text-slate-500">
                No open unassigned tickets right now. Check your active missions below.
              </p>
            )}
          </div>
        </section>

        {activeJob && (
          <section className="rounded-2xl border border-ops-border bg-ops-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-semibold text-ops-cyan">
                  CURRENT REPAIR #{activeJob.id} • {activeJob.status.replace(/_/g, ' ')}
                </span>
                <h3 className="text-base font-bold text-white">
                  {activeJob.brand ? `${activeJob.brand} ` : ''}
                  {activeJob.applianceType} — {activeJob.requesterName}
                </h3>
              </div>

              {myJobs.length > 1 && (
                <select
                  value={activeJob.id}
                  onChange={(e) => {
                    const found = myJobs.find((j) => j.id === Number(e.target.value))
                    if (found) setActiveJob(found)
                  }}
                  className="rounded-lg border border-ops-border bg-ops-canvas px-2.5 py-1.5 text-xs text-slate-200"
                >
                  {myJobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      #{j.id} ({j.status})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <LiveDispatchMap
              issueLat={activeJob.issueLat}
              issueLng={activeJob.issueLng}
              assignedTechnician={activeJob.technician}
              heightClass="h-[290px]"
            />

            {activeJob.status !== 'COMPLETED' ? (
              <div className="space-y-4">
                <button
                  type="button"
                  disabled={movingGps}
                  onClick={handleSimulateGpsStep}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-ops-cyan/40 bg-ops-cyan/15 px-4 py-2.5 text-xs font-bold text-ops-cyan transition hover:bg-ops-cyan/25 disabled:opacity-50"
                >
                  <Navigation className="h-4 w-4" />
                  {movingGps
                    ? 'Streaming GPS Coordinate...'
                    : 'Update demo location'}
                </button>

                <form
                  onSubmit={handleCompleteJob}
                  className="rounded-xl border border-ops-border bg-ops-canvas p-4 space-y-3"
                >
                  <h4 className="flex items-center gap-2 text-sm font-bold text-ops-emerald">
                    <ClipboardCheck className="h-4 w-4" />
                    Finish repair
                  </h4>
                  <textarea
                    rows={2}
                    required
                    value={workSummary}
                    onChange={(e) => setWorkSummary(e.target.value)}
                    aria-label="Repair work summary"
                    placeholder="Describe the work completed"
                    className="w-full rounded-lg border border-ops-border bg-ops-surface px-3 py-2 text-xs text-white focus:border-ops-emerald focus:outline-none"
                  />
                  <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-ops-border bg-ops-surface px-3 py-2.5 text-xs text-slate-300 hover:border-ops-emerald/50">
                    <span className="flex items-center gap-2">
                      <ImagePlus className="h-4 w-4 text-ops-emerald" />
                      {afterPhoto?.ticketId === activeJob.id
                        ? 'After-repair photo attached'
                        : 'Add required after-repair photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAfterPhotoUpload}
                      className="sr-only"
                    />
                  </label>
                  {afterPhoto?.ticketId === activeJob.id && (
                    <img
                      src={afterPhoto.previewUrl}
                      alt="Completed repair"
                      className="h-32 w-full rounded-xl border border-ops-border object-cover"
                    />
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="repair-total" className="mb-1 block text-sm text-slate-600">Total amount (INR)</label>
                      <input
                        id="repair-total"
                        type="number"
                        step="0.01"
                        required
                        value={totalAmount}
                        onChange={(e) => setTotalAmount(e.target.value)}
                        className="w-full rounded-lg border border-ops-border bg-ops-surface px-3 py-1.5 font-mono text-xs text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="repair-warranty-days" className="mb-1 block text-sm text-slate-600">Warranty (days)</label>
                      <input
                        id="repair-warranty-days"
                        type="number"
                        required
                        value={warrantyDays}
                        onChange={(e) => setWarrantyDays(e.target.value)}
                        className="w-full rounded-lg border border-ops-border bg-ops-surface px-3 py-1.5 font-mono text-xs text-white"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={completing || afterPhoto?.ticketId !== activeJob.id}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-ops-emerald px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {completing ? 'Issuing Receipt...' : 'Complete Job & Generate Warranty PDF'}
                  </button>
                </form>
              </div>
            ) : (
              <div className="rounded-xl border border-ops-emerald/40 bg-ops-emerald/10 p-3.5 text-sm text-emerald-800">
                Repair complete • Warranty certificate{' '}
                <span className="font-mono font-bold">{activeJob.receipt?.receiptNumber}</span> issued.
              </div>
            )}
          </section>
        )}
      </div>

      <div className="lg:col-span-5">
        <section className="sticky top-24 rounded-2xl border border-ops-border bg-ops-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <BookOpen className="h-4 w-4 text-ops-cyan" />
              Repair manual help
            </h2>
            <span className="rounded border border-ops-cyan/30 bg-ops-cyan/10 px-2 py-0.5 font-mono text-[10px] text-ops-cyan">
              pgvector
            </span>
          </div>

          <p className="text-xs text-slate-400">
            Find troubleshooting guidance in manufacturer service manuals.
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
                className="rounded-lg border border-ops-border bg-ops-canvas px-2.5 py-1.5 text-left text-[11px] text-slate-300 transition hover:border-ops-cyan/50 hover:text-ops-cyan"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form onSubmit={(e) => handleAskRag(e)} className="space-y-3">
            <input
              type="text"
              value={ragBrand}
              onChange={(e) => setRagBrand(e.target.value)}
              placeholder="Optional brand filter (e.g., Daikin, LG, Bosch)"
              className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-ops-cyan focus:outline-none"
            />
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask error code, resistance spec, or teardown steps..."
                className="flex-1 rounded-xl border border-ops-border bg-ops-canvas px-3 py-2.5 text-xs text-white placeholder-slate-500 focus:border-ops-cyan focus:outline-none"
              />
              <button
                type="submit"
                disabled={ragLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-ops-cyan px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {ragLoading ? '...' : 'Ask'}
              </button>
            </div>
          </form>

          {ragResult && (
            <div className="space-y-3 rounded-xl border border-ops-border bg-ops-canvas p-4">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-ops-emerald">
                  {ragResult.groundedInManual ? 'Grounded in OEM Manual' : 'No Manual Match'}
                </span>
                <span className="font-mono text-slate-400">{ragResult.aiProvider}</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-200">{ragResult.answer}</p>

              {ragResult.citations?.length > 0 && (
                <div className="space-y-2 border-t border-ops-border pt-3">
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                    <Wrench className="h-3 w-3 text-ops-amber" /> Retrieved PDF Excerpts
                  </span>
                  {ragResult.citations.map((cit, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-ops-border bg-ops-surface p-2.5 text-[11px]"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] text-ops-cyan">
                        <span>
                          {cit.documentTitle} • Page {cit.pageNumber}
                        </span>
                        <span>Sim: {(cit.similarity * 100).toFixed(0)}%</span>
                      </div>
                      <p className="mt-1 text-slate-300">{cit.excerpt}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
