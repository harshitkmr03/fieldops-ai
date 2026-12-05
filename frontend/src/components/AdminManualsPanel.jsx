import { useCallback, useEffect, useState } from 'react'
import { BookOpen, FileDown, FileUp, Layers, RefreshCw, ShieldCheck } from 'lucide-react'
import { api } from '../services/api'

export default function AdminManualsPanel({ onNotify }) {
  const [manuals, setManuals] = useState([])
  const [tickets, setTickets] = useState([])
  const [file, setFile] = useState(null)
  const [brand, setBrand] = useState('')
  const [applianceType, setApplianceType] = useState('')
  const [title, setTitle] = useState('')
  const [uploading, setUploading] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const [manualList, ticketList] = await Promise.all([api.listManuals(), api.getMyTickets()])
      setManuals(manualList)
      setTickets(ticketList)
    } catch (err) {
      onNotify?.(err.message, 'error')
    }
  }, [onNotify])

  useEffect(() => {
    let active = true
    Promise.all([api.listManuals(), api.getMyTickets()])
      .then(([manualList, ticketList]) => {
        if (!active) return
        setManuals(manualList)
        setTickets(ticketList)
      })
      .catch((err) => {
        if (active) onNotify?.(err.message, 'error')
      })
    return () => {
      active = false
    }
  }, [onNotify])

  const handleUpload = async (e) => {
    e.preventDefault()
    if (!file) {
      onNotify?.('Please select a PDF manual file first', 'error')
      return
    }
    setUploading(true)
    try {
      const res = await api.ingestManualPdf(file, brand, applianceType, title)
      onNotify?.(`Ingested "${res.title}" (${res.totalChunks} pgvector chunks indexed)`)
      setFile(null)
      setBrand('')
      setApplianceType('')
      setTitle('')
      await refresh()
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      {/* Executive Platform KPIs */}
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-ops-border bg-ops-surface p-4">
          <span className="text-xs text-slate-400">Total Service Tickets</span>
          <p className="mt-1 font-mono text-2xl font-bold text-white">{tickets.length}</p>
        </div>
        <div className="rounded-2xl border border-ops-border bg-ops-surface p-4">
          <span className="text-xs text-slate-400">Active / En-Route</span>
          <p className="mt-1 font-mono text-2xl font-bold text-ops-cyan">
            {tickets.filter((t) => ['ASSIGNED', 'EN_ROUTE', 'IN_PROGRESS'].includes(t.status)).length}
          </p>
        </div>
        <div className="rounded-2xl border border-ops-border bg-ops-surface p-4">
          <span className="text-xs text-slate-400">Completed Repairs</span>
          <p className="mt-1 font-mono text-2xl font-bold text-ops-emerald">
            {tickets.filter((t) => t.status === 'COMPLETED').length}
          </p>
        </div>
        <div className="rounded-2xl border border-ops-border bg-ops-surface p-4">
          <span className="text-xs text-slate-400">Indexed PDF Manuals</span>
          <p className="mt-1 font-mono text-2xl font-bold text-ops-amber">{manuals.length}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* PDF Manual Uploader */}
        <section className="rounded-2xl border border-ops-border bg-ops-surface p-5 lg:col-span-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-white">
            <FileUp className="h-4 w-4 text-ops-cyan" />
            Ingest OEM Repair Manual (PDF → pgvector)
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-500">
            Add a manufacturer repair manual so technicians can search it while helping customers.
          </p>

          <form onSubmit={handleUpload} className="mt-4 space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="manual-brand" className="mb-1 block text-sm font-medium text-slate-700">Brand</label>
                <input
                  id="manual-brand"
                  type="text"
                  required
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="Bosch"
                  className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label htmlFor="manual-equipment" className="mb-1 block text-sm font-medium text-slate-700">Equipment</label>
                <input
                  id="manual-equipment"
                  type="text"
                  required
                  value={applianceType}
                  onChange={(e) => setApplianceType(e.target.value)}
                  placeholder="Dishwasher"
                  className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label htmlFor="manual-title" className="mb-1 block text-sm font-medium text-slate-700">Manual title</label>
              <input
                id="manual-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Bosch SilencePlus Service Guide"
                className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs text-white"
              />
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-ops-border bg-ops-canvas px-3.5 py-3 text-xs text-slate-300 hover:border-ops-cyan/50">
              <span>{file ? file.name : 'Choose .pdf repair manual...'}</span>
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>

            <button
              type="submit"
              disabled={uploading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ops-cyan to-ops-indigo px-4 py-2.5 text-xs font-bold text-white shadow-ops-glow disabled:opacity-50"
            >
              <Layers className="h-4 w-4" />
              {uploading ? 'Chunking & Embedding PDF...' : 'Upload & Index into Vector Store'}
            </button>
          </form>
        </section>

        {/* Indexed Manuals & Global Ticket Ledger */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-2xl border border-ops-border bg-ops-surface p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <BookOpen className="h-4 w-4 text-ops-amber" />
                Knowledge Base Manuals
              </h3>
              <button
                type="button"
                onClick={refresh}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-ops-elevated hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-2">
              {manuals.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-xl border border-ops-border bg-ops-canvas px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">{m.title}</p>
                    <p className="text-slate-400">
                      {m.brand} • {m.applianceType}
                    </p>
                  </div>
                  <span className="rounded-md border border-ops-border bg-ops-surface px-2 py-0.5 font-mono text-[11px] text-ops-cyan">
                    {m.totalChunks} chunks
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-ops-border bg-ops-surface p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white mb-3">
              <ShieldCheck className="h-4 w-4 text-ops-emerald" />
              Platform Dispatch Audit Ledger
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-ops-border font-mono text-[11px] text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">ID</th>
                    <th className="py-2 pr-3">Equipment</th>
                    <th className="py-2 pr-3">Requester</th>
                    <th className="py-2 pr-3">Technician</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ops-border/60">
                  {tickets.map((t) => (
                    <tr key={t.id}>
                      <td className="py-2.5 pr-3 font-mono text-ops-cyan">#{t.id}</td>
                      <td className="py-2.5 pr-3 text-white">
                        {t.brand ? `${t.brand} ` : ''}
                        {t.applianceType}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300">{t.requesterName}</td>
                      <td className="py-2.5 pr-3 text-slate-300">
                        {t.technician?.fullName || 'Unassigned'}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[10px] text-slate-200">{t.status}</td>
                      <td className="py-2.5">
                        {t.receipt ? (
                          <button
                            type="button"
                            onClick={() => api.downloadWarrantyPdf(t.id)}
                            className="inline-flex items-center gap-1 text-ops-emerald hover:underline"
                          >
                            <FileDown className="h-3.5 w-3.5" /> PDF
                          </button>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
