import { Cpu, Database, Radio, Terminal, Trash2, X } from 'lucide-react'

/**
 * Interactive Developer Telemetry & Architecture Drawer (hidden behind ?debug=1 or footer link).
 */
export default function SystemTelemetryDrawer({ open, onClose, traces, onClear, health }) {
  if (!open) return null

  return (
    <aside
      aria-label="Developer telemetry"
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-ops-cyan/30 bg-ops-surface/95 shadow-2xl backdrop-blur-xl"
    >
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ops-border pb-3">
          <div className="flex items-center gap-2.5">
            <Terminal className="h-4 w-4 text-ops-cyan" />
            <span className="font-mono text-xs font-bold uppercase tracking-wider text-slate-900">
              Developer Telemetry &amp; Architecture Trace
            </span>
            <span className="rounded border border-emerald-600/30 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
              {health?.databaseMode || 'h2-local'} • {health?.aiProvider || 'fallback'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center gap-1 rounded-lg border border-ops-border bg-ops-canvas px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:text-slate-900"
            >
              <Trash2 className="h-3 w-3" /> Clear
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close developer telemetry drawer"
              className="rounded-lg border border-ops-border bg-ops-canvas p-1 text-slate-600 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-3 grid gap-4 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-4">
            <div className="rounded-xl border border-ops-border bg-ops-canvas p-3 text-xs">
              <div className="flex items-center gap-2 font-semibold text-ops-cyan">
                <Cpu className="h-3.5 w-3.5" /> Polyglot AI Boundary
              </div>
              <p className="mt-1 text-[11px] text-slate-600">
                Spring Boot delegates multimodal triage &amp; PDF RAG to FastAPI over{' '}
                <code className="font-mono text-slate-900">X-Internal-Secret</code> with deterministic fallback.
              </p>
            </div>
            <div className="rounded-xl border border-ops-border bg-ops-canvas p-3 text-xs">
              <div className="flex items-center gap-2 font-semibold text-ops-amber">
                <Database className="h-3.5 w-3.5" /> Concurrency &amp; Vector Store
              </div>
              <p className="mt-1 text-[11px] text-slate-600">
                Ticket claims use JPA <code className="font-mono text-slate-900">@Version</code> optimistic locks
                (409 Conflict); manuals query <code className="font-mono text-slate-900">pgvector</code> HNSW cosine index.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-ops-border bg-ops-canvas p-3 lg:col-span-8">
            <div className="mb-2 flex items-center justify-between font-mono text-[11px] text-slate-600">
              <span className="flex items-center gap-1.5">
                <Radio className="h-3 w-3 animate-pulse text-emerald-600" />
                Captured REST &amp; SSE Frames ({traces.length})
              </span>
              <span>Newest first</span>
            </div>
            <div className="max-h-40 space-y-1.5 overflow-y-auto font-mono text-[11px]">
              {traces.length === 0 && (
                <p className="text-slate-500">Interact with the app to stream live REST and SSE events...</p>
              )}
              {traces.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ops-border bg-ops-surface px-2.5 py-1.5"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        t.channel === 'SSE'
                          ? 'bg-emerald-50 text-emerald-800'
                          : 'bg-cyan-50 text-cyan-800'
                      }`}
                    >
                      {t.channel}
                    </span>
                    <span className="truncate text-slate-800">{t.label}</span>
                  </div>
                  <div className="flex items-center gap-3 text-[10px] text-slate-500">
                    <span className={t.status >= 400 ? 'font-semibold text-rose-700' : 'font-semibold text-emerald-700'}>
                      {t.status}
                    </span>
                    {t.channel === 'REST' && <span>{t.durationMs}ms</span>}
                    <span>{t.timestamp}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}
