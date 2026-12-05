import { Activity, LogOut, Radio, Terminal, UserCheck, Wrench } from 'lucide-react'

const ROLE_STYLES = {
  CUSTOMER: 'border-ops-cyan/30 bg-ops-cyan/10 text-ops-cyan',
  TECHNICIAN: 'border-ops-amber/30 bg-ops-amber/10 text-ops-amber',
}

export default function Navbar({
  user,
  backendStatus,
  traceCount,
  traceOpen,
  onToggleTrace,
  onLogout,
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-ops-border/80 bg-ops-canvas/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-ops-cyan/15 to-ops-indigo/15 text-ops-cyan ring-1 ring-ops-cyan/25">
            <Wrench className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-white">FieldOps AI</span>
              <span className="hidden rounded-full border border-ops-border bg-ops-surface px-2 py-0.5 text-[10px] font-medium text-slate-500 sm:inline-block">
                Appliance care
              </span>
            </div>
            <p className="text-xs text-slate-500">Repairs, tracked from request to resolution</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-full border border-ops-border bg-ops-surface px-2.5 py-2 text-xs text-slate-500 sm:px-3 sm:py-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                backendStatus === 'UP' ? 'bg-ops-emerald animate-pulse' : 'bg-ops-amber'
              }`}
            />
            <Activity className="hidden h-3.5 w-3.5 text-slate-400 sm:block" />
            <span className="text-[11px] font-medium">
              {backendStatus === 'UP'
                ? 'Service online'
                : backendStatus === 'OFFLINE'
                  ? 'Service unavailable'
                  : 'Connecting'}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleTrace}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition ${
              traceOpen
                ? 'border-ops-cyan bg-ops-cyan/15 text-ops-cyan'
                : 'border-ops-border bg-ops-surface text-slate-500 hover:border-slate-400'
            }`}
            aria-label="Open system details"
          >
            <Terminal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">System details</span>
            <span className="rounded bg-ops-canvas px-1.5 py-0.5 text-[10px] text-slate-300">
              {traceCount}
            </span>
          </button>

          {user && (
            <div className="flex min-h-11 items-center gap-2 rounded-xl border border-ops-border bg-ops-surface px-2.5 py-1.5 sm:gap-2.5 sm:px-3">
                <div className="flex flex-col text-right">
                  <span className="text-xs font-semibold text-white leading-tight">{user.fullName}</span>
                  <span className="hidden text-[10px] text-slate-500 leading-tight sm:block">{user.email}</span>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                    ROLE_STYLES[user.role] || ROLE_STYLES.CUSTOMER
                  }`}
                >
                  {user.role === 'TECHNICIAN' ? (
                    <Radio className="h-3 w-3" />
                  ) : (
                    <UserCheck className="h-3 w-3" />
                  )}
                  {user.role === 'TECHNICIAN' ? 'TECHNICIAN' : 'USER'}
                </span>
                <button
                  type="button"
                  onClick={onLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="ml-1 flex min-h-11 min-w-11 items-center justify-center rounded-lg p-1.5 text-slate-400 transition hover:bg-ops-elevated hover:text-rose-400"
                >
                  <LogOut className="h-4 w-4" />
                </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
