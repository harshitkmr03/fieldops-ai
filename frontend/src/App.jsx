import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, X } from 'lucide-react'
import AuthGate from './components/AuthGate'
import CustomerWorkspace from './components/CustomerWorkspace'
import Navbar from './components/Navbar'
import SystemTelemetryDrawer from './components/SystemTelemetryDrawer'
import TechnicianWorkspace from './components/TechnicianWorkspace'
import {
  api,
  clearSession,
  getStoredSession,
  saveSession,
  subscribeTelemetryTrace,
} from './services/api'

const USER_FACING_ROLES = new Set(['CUSTOMER', 'TECHNICIAN'])

export default function App() {
  const [session, setSession] = useState(() => {
    const stored = getStoredSession()
    return stored && USER_FACING_ROLES.has(stored.user?.role) ? stored : null
  })
  const [health, setHealth] = useState(null)
  const [toast, setToast] = useState(null)
  const [traces, setTraces] = useState([])
  const [traceOpen, setTraceOpen] = useState(false)

  const notify = useCallback((message, type = 'info') => {
    setToast({ id: Date.now(), message, type })
  }, [])

  useEffect(() => {
    const stored = getStoredSession()
    if (stored && !USER_FACING_ROLES.has(stored.user?.role)) {
      clearSession()
    }
  }, [])

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(null), 4500)
    return () => clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    const unsubscribe = subscribeTelemetryTrace((entry) => {
      setTraces((prev) => [entry, ...prev].slice(0, 40))
    })
    return unsubscribe
  }, [])

  useEffect(() => {
    api
      .health()
      .then((res) => setHealth(res))
      .catch(() => setHealth({ status: 'OFFLINE' }))
  }, [])

  const handleAuthenticated = (authResponse) => {
    if (!USER_FACING_ROLES.has(authResponse.role)) {
      clearSession()
      setSession(null)
      notify('Only User and Technician accounts are available.')
      return
    }
    const saved = saveSession(authResponse)
    setSession(saved)
    notify(`Signed in as ${saved.user.fullName} (${saved.user.role === 'TECHNICIAN' ? 'Technician' : 'User'})`)
  }

  const handleLogout = () => {
    clearSession()
    setSession(null)
    notify('Signed out of FieldOps AI.')
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar
        user={session?.user || null}
        backendStatus={health?.status || 'CHECKING'}
        traceCount={traces.length}
        traceOpen={traceOpen}
        onToggleTrace={() => setTraceOpen((v) => !v)}
        onLogout={handleLogout}
      />

      <main className="flex-1 pb-12">
        {!session?.user ? (
          <AuthGate onAuthenticated={handleAuthenticated} />
        ) : session.user.role === 'TECHNICIAN' ? (
          <TechnicianWorkspace onNotify={notify} />
        ) : (
          <CustomerWorkspace onNotify={notify} />
        )}
      </main>

      <SystemTelemetryDrawer
        open={traceOpen}
        onClose={() => setTraceOpen(false)}
        traces={traces}
        onClear={() => setTraces([])}
        health={health}
      />

      {/* Floating Operational Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-ops-border bg-ops-elevated px-4 py-3 text-xs text-white shadow-2xl">
          {toast.type === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-ops-rose" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-ops-emerald" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}
