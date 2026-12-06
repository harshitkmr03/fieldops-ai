import { useCallback, useEffect, useState } from 'react'
import { BookOpen, Eye, FileUp, Layers, RefreshCw, Search, Trash2, X } from 'lucide-react'
import { api } from '../services/api'

export default function AdminManualsPanel({ onNotify }) {
  const [manuals, setManuals] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
  const [file, setFile] = useState(null)
  const [brand, setBrand] = useState('')
  const [applianceType, setApplianceType] = useState('')
  const [title, setTitle] = useState('')
  const [uploading, setUploading] = useState(false)
  const [previewManual, setPreviewManual] = useState(null)
  const [loadingPreviewId, setLoadingPreviewId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)

  const refresh = useCallback(async () => {
    try {
      const manualList = await api.listManuals()
      setManuals(manualList)
    } catch (err) {
      onNotify?.(err.message, 'error')
    }
  }, [onNotify])

  useEffect(() => {
    let active = true
    api
      .listManuals()
      .then((manualList) => {
        if (active) setManuals(manualList)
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
      onNotify?.(`Added "${res.title}" (${res.totalChunks} searchable sections)`)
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

  const handlePreview = async (manualId) => {
    if (previewManual?.id === manualId) {
      setPreviewManual(null)
      return
    }
    setLoadingPreviewId(manualId)
    try {
      const detail = await api.getManualDetail(manualId)
      setPreviewManual(detail)
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setLoadingPreviewId(null)
    }
  }

  const handleDelete = async (manual) => {
    setDeletingId(manual.id)
    try {
      await api.deleteManual(manual.id)
      if (previewManual?.id === manual.id) setPreviewManual(null)
      onNotify?.(`Removed manual "${manual.title}"`)
      await refresh()
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setDeletingId(null)
    }
  }

  const filteredManuals = manuals.filter((m) => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return true
    return `${m.title} ${m.brand} ${m.applianceType}`.toLowerCase().includes(q)
  })

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* PDF Manual Uploader */}
      <section className="rounded-2xl border border-ops-border bg-ops-surface p-5 shadow-sm lg:col-span-5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <FileUp className="h-4 w-4 text-ops-cyan" />
          Upload Equipment Repair Manual (PDF)
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          Add a manufacturer service PDF so you and other technicians can search error codes and repair steps instantly.
        </p>

        <form onSubmit={handleUpload} className="mt-4 space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="manual-brand" className="mb-1 block text-xs font-medium text-slate-700">
                Brand
              </label>
              <input
                id="manual-brand"
                type="text"
                required
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Bosch"
                className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-ops-cyan focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="manual-equipment" className="mb-1 block text-xs font-medium text-slate-700">
                Equipment
              </label>
              <input
                id="manual-equipment"
                type="text"
                required
                value={applianceType}
                onChange={(e) => setApplianceType(e.target.value)}
                placeholder="Dishwasher"
                className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-ops-cyan focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="manual-title" className="mb-1 block text-xs font-medium text-slate-700">
              Manual title
            </label>
            <input
              id="manual-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Bosch SilencePlus Service Guide"
              className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-ops-cyan focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="manual-pdf-file" className="mb-1 block text-xs font-medium text-slate-700">
              PDF file
            </label>
            <label
              htmlFor="manual-pdf-file"
              className="flex min-h-11 cursor-pointer items-center justify-between rounded-xl border border-dashed border-ops-border bg-ops-canvas px-3.5 py-2.5 text-xs text-slate-700 transition hover:border-ops-cyan/50"
            >
              <span className="truncate">{file ? file.name : 'Choose a .pdf repair manual...'}</span>
              <input
                id="manual-pdf-file"
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={uploading}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ops-cyan to-ops-indigo px-4 py-2.5 text-xs font-bold text-white shadow-ops-glow transition hover:opacity-95 disabled:opacity-50"
          >
            <Layers className="h-4 w-4" />
            {uploading ? 'Processing & indexing PDF...' : 'Upload & Make Searchable'}
          </button>
        </form>
      </section>

      {/* Indexed Manuals with Search, Section Preview, and Delete */}
      <section className="space-y-4 rounded-2xl border border-ops-border bg-ops-surface p-5 shadow-sm lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <BookOpen className="h-4 w-4 text-ops-amber" />
            Available Repair Manuals ({filteredManuals.length})
          </h3>
          <button
            type="button"
            onClick={refresh}
            aria-label="Refresh manual list"
            title="Refresh manual list"
            className="flex min-h-10 min-w-10 items-center justify-center rounded-lg p-1.5 text-slate-500 hover:bg-ops-elevated hover:text-slate-900"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter manuals by brand, appliance, or title..."
            className="w-full rounded-xl border border-ops-border bg-ops-canvas py-2 pl-8 pr-3 text-xs text-slate-900 placeholder-slate-400 focus:border-ops-cyan focus:outline-none"
          />
        </div>

        <div className="space-y-2.5">
          {filteredManuals.map((m) => (
            <div
              key={m.id}
              className="rounded-xl border border-ops-border bg-ops-canvas px-3.5 py-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{m.title}</p>
                  <p className="text-slate-600">
                    {m.brand} • {m.applianceType} •{' '}
                    <span className="font-mono text-ops-cyan">{m.totalChunks} sections</span>
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={loadingPreviewId === m.id}
                    onClick={() => handlePreview(m.id)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-ops-border bg-ops-surface px-2.5 py-1 text-xs font-semibold text-ops-cyan hover:border-ops-cyan"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {loadingPreviewId === m.id
                      ? 'Loading...'
                      : previewManual?.id === m.id
                        ? 'Hide sections'
                        : 'Preview'}
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === m.id}
                    onClick={() => handleDelete(m)}
                    aria-label={`Delete ${m.title}`}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {deletingId === m.id ? 'Removing...' : 'Delete'}
                  </button>
                </div>
              </div>

              {previewManual?.id === m.id && (
                <div className="mt-3 space-y-2 border-t border-ops-border pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-700">
                      Indexed Sections ({previewManual.sections?.length || 0})
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewManual(null)}
                      aria-label="Close manual preview"
                      className="text-slate-500 hover:text-slate-900"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                    {previewManual.sections?.map((sec, idx) => (
                      <div key={idx} className="rounded-lg border border-ops-border bg-ops-surface p-2.5">
                        <span className="font-mono text-[10px] font-bold text-ops-cyan">
                          Page {sec.pageNumber} • Chunk #{sec.chunkIndex + 1}
                        </span>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-700">{sec.content}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
          {filteredManuals.length === 0 && (
            <p className="text-xs text-slate-500">
              {manuals.length === 0
                ? 'No manuals indexed yet. Upload a PDF on the left.'
                : 'No manuals match your filter.'}
            </p>
          )}
        </div>
      </section>
    </div>
  )
}
