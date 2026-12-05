import { Cpu, Database, Radio, Terminal, Trash2, X } from 'lucide-react'

/**
 * Interactive Developer Telemetry & Architecture Drawer.
 * Surfaces live REST latencies, SSE stream frames, and active system guarantees
 * so technical interviewers can watch the architecture working in real time.
 */
export default function SystemTelemetryDrawer({ open, onClose, traces, onClear, health }) {
  if (!open) return null

  return (
    <aside className="fixed bottom-0 left-0 right-0 z-50 border-t border-ops-cyan/30 bg-ops-canvas/95 backdrop-blur-xl shadow-2xl">
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ops-border pb-3">
          <div className="flex items-center gap-2.5">
            <Terminal className="h-4 w-4 text-ops-cyan" />
            <span className="font-mono text-xs font-bold uppercase tracking-wider text-white">
              Live Engineering Telemetry &amp; Architecture Trace
            </span>
            <span className="rounded border border-ops-emerald/40 bg-ops-emerald/10 px-2 py-0.5 font-mono text-[10px] text-ops-emerald">
              {health?.databaseMode || 'h2-local'} • {health?.aiProvider || 'fallback'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center gap-1 rounded-lg border border-ops-border bg-ops-surface px-2.5 py-1 text-[11px] text-slate-300 hover:text-white"
            >
              <Trash2 className="h-3 w-3" /> Clear
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-ops-border bg-ops-surface p-1 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-3 grid gap-4 lg:grid-cols-12">
          {/* Architecture Guarantees Strip */}
          <div className="space-y-2 lg:col-span-4">
            <div className="rounded-xl border border-ops-border bg-ops-surface p-3 text-xs">
              <div className="flex items-center gap-2 font-semibold text-ops-cyan">
                <Cpu className="h-3.5 w-3.5" /> Polyglot AI Boundary
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                Java 25 Spring Boot delegates multimodal triage &amp; PDF RAG to FastAPI over{' '}
                <code className="text-slate-200">X-Internal-Secret</code> with deterministic fallback.
              </p>
            </div>
            <div className="rounded-xl border border-ops-border bg-ops-surface p-3 text-xs">
              <div className="flex items-center gap-2 font-semibold text-ops-amber">
                <Database className="h-3.5 w-3.5" /> Concurrency &amp; Vector Store
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                Ticket claims use JPA <code className="text-slate-200">@Version</code> optimistic locks
                (409 Conflict); manuals query <code className="text-slate-200">pgvector</code> HNSW cosine index.
              </p>
            </div>
          </div>

          {/* Real-Time Request & SSE Stream Log */}
          <div className="rounded-xl border border-ops-border bg-ops-surface p-3 lg:col-span-8">
            <div className="mb-2 flex items-center justify-between font-mono text-[11px] text-slate-400">
              <span className="flex items-center gap-1.5">
                <Radio className="h-3 w-3 text-ops-emerald animate-pulse" />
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
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ops-border/70 bg-ops-canvas px-2.5 py-1.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        t.channel === 'SSE'
                          ? 'bg-ops-emerald/15 text-ops-emerald'
                          : 'bg-ops-cyan/15 text-ops-cyan'
                      }`}
                    >
                      {t.channel}
                    </span>
                    <span className="truncate text-slate-200">{t.label}</span>
                  </div>
                  <div className="flex items-center gap-3 text-[10px] text-slate-400">
                    <span className={t.status >= 400 ? 'text-ops-rose' : 'text-ops-emerald'}>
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
