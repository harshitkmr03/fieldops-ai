import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, X } from 'lucide-react'
import { Link, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import AuthGate from './components/AuthGate'
import AuthModal from './components/AuthModal'
import CustomerWorkspace from './components/CustomerWorkspace'
import Navbar from './components/Navbar'
import ProfileModal from './components/ProfileModal'
import {
  ContactPage,
  FaqPage,
  NotFoundPage,
  PrivacyPage,
  RefundPolicyPage,
  SafetyDisclaimerPage,
  TermsPage,
} from './components/StaticInfoPages'
import SystemTelemetryDrawer from './components/SystemTelemetryDrawer'
import TechnicianWorkspace from './components/TechnicianWorkspace'
import {
  api,
  clearSession,
  getStoredSession,
  saveSession,
  setUnauthorizedHandler,
  subscribeTelemetryTrace,
} from './services/api'
import { getStoredCurrency, saveStoredCurrency } from './utils/currency'
import { getStoredLanguage, saveStoredLanguage, UI_LABELS } from './utils/languages'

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
  const [showDevTools, setShowDevTools] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('debug') === '1'
    } catch {
      return false
    }
  })
  const [profileOpen, setProfileOpen] = useState(false)
  const [switchingRole, setSwitchingRole] = useState(false)
  const [currency, setCurrency] = useState(() => getStoredCurrency())
  const [language, setLanguage] = useState(() => getStoredLanguage())
  const [pendingGuestCheck, setPendingGuestCheck] = useState(null)
  const [notificationsData, setNotificationsData] = useState({ unreadCount: 0, items: [] })
  const [authModalState, setAuthModalState] = useState({ open: false, mode: 'login' })
  const [customerSection, setCustomerSection] = useState('book') // 'book' | 'repairs' | 'vault'
  const [techSection, setTechSection] = useState('queue') // 'queue' | 'active' | 'history' | 'manuals'
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [location.pathname])

  const notify = useCallback((message, type = 'info') => {
    setToast({ id: Date.now(), message, type })
  }, [])

  const refreshNotifications = useCallback(() => {
    if (!session?.token) return
    api
      .getNotifications()
      .then((res) => {
        setNotificationsData({
          unreadCount: Number(res?.unreadCount || 0),
          items: Array.isArray(res?.items) ? res.items : [],
        })
      })
      .catch(() => {})
  }, [session?.token])

  useEffect(() => {
    if (!session?.token) return undefined
    let active = true
    const load = () => {
      api
        .getNotifications()
        .then((res) => {
          if (!active) return
          setNotificationsData({
            unreadCount: Number(res?.unreadCount || 0),
            items: Array.isArray(res?.items) ? res.items : [],
          })
        })
        .catch(() => {})
    }
    load()
    const timer = setInterval(load, 20000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [session?.token])

  const handleMarkNotificationRead = async (id) => {
    try {
      await api.markNotificationRead(id)
      refreshNotifications()
    } catch {
      // Ignore transient mark-read failures
    }
  }

  const handleMarkAllNotificationsRead = async () => {
    try {
      await api.markAllNotificationsRead()
      refreshNotifications()
    } catch {
      // Ignore transient mark-all failures
    }
  }

  const checkHealth = useCallback(() => {
    setHealth((prev) => (prev?.status === 'UP' ? prev : { status: 'CHECKING' }))
    api
      .health()
      .then((res) => setHealth(res))
      .catch(() => setHealth({ status: 'OFFLINE' }))
  }, [])

  useEffect(() => {
    const stored = getStoredSession()
    if (stored && !USER_FACING_ROLES.has(stored.user?.role)) {
      clearSession()
    }
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession()
      setSession(null)
      setProfileOpen(false)
      notify('Your session expired. Please sign in again.', 'error')
    })
    return () => setUnauthorizedHandler(null)
  }, [notify])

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
    let active = true
    api
      .health()
      .then((res) => {
        if (active) setHealth(res)
      })
      .catch(() => {
        if (active) setHealth({ status: 'OFFLINE' })
      })
    return () => {
      active = false
    }
  }, [])

  // Auto-retry health check periodically while backend is offline or starting up
  useEffect(() => {
    if (health?.status !== 'OFFLINE') return undefined
    const interval = setInterval(checkHealth, 8000)
    return () => clearInterval(interval)
  }, [health?.status, checkHealth])

  const handleAuthenticated = (authResponse) => {
    if (!USER_FACING_ROLES.has(authResponse.role)) {
      clearSession()
      setSession(null)
      notify('Only Customer and Service Pro accounts are available.', 'error')
      return
    }
    const saved = saveSession(authResponse)
    setSession(saved)
    setAuthModalState({ open: false, mode: 'login' })
    setCustomerSection('book')
    setTechSection('queue')
    if (location.pathname !== '/') {
      navigate('/')
    }
    notify(
      `Signed in as ${saved.user.fullName} (${
        saved.user.role === 'TECHNICIAN' ? 'Service Pro' : 'Customer'
      })`
    )
  }

  const handleSwitchDemoRole = async (targetRole) => {
    setSwitchingRole(true)
    try {
      const auth = await api.demoLogin(targetRole)
      handleAuthenticated(auth)
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setSwitchingRole(false)
    }
  }

  const handleLogout = () => {
    clearSession()
    setSession(null)
    setProfileOpen(false)
    setNotificationsData({ unreadCount: 0, items: [] })
    notify('Signed out of FieldOps AI.')
  }

  const handleAccountDeleted = () => {
    clearSession()
    setSession(null)
    setProfileOpen(false)
    setNotificationsData({ unreadCount: 0, items: [] })
    navigate('/')
    notify('Your account has been permanently closed.')
  }

  const handleCurrencyChange = (nextCode) => {
    const saved = saveStoredCurrency(nextCode)
    setCurrency(saved)
  }

  const handleLanguageChange = (nextLang) => {
    const saved = saveStoredLanguage(nextLang)
    setLanguage(saved)
  }

  const handleProfileUpdated = (updatedProfile) => {
    setSession((prev) => {
      if (!prev) return prev
      const nextUser = { ...prev.user, fullName: updatedProfile.fullName }
      try {
        localStorage.setItem('fieldops_user', JSON.stringify(nextUser))
      } catch {
        // Ignore storage errors
      }
      return { ...prev, user: nextUser }
    })
  }

  const labels = UI_LABELS[language] || UI_LABELS.en

  const mainWorkspace = !session?.user ? (
    <AuthGate
      onAuthenticated={handleAuthenticated}
      onSaveGuestCheck={setPendingGuestCheck}
      onOpenAuthModal={(mode = 'login') => setAuthModalState({ open: true, mode })}
      currency={currency}
      language={language}
      onLanguageChange={handleLanguageChange}
    />
  ) : session.user.role === 'TECHNICIAN' ? (
    <TechnicianWorkspace
      onNotify={notify}
      currency={currency}
      activeSection={techSection}
      onChangeSection={setTechSection}
    />
  ) : (
    <CustomerWorkspace
      onNotify={notify}
      currency={currency}
      language={language}
      activeSection={customerSection}
      onChangeSection={setCustomerSection}
      pendingGuestCheck={pendingGuestCheck}
      onClearGuestCheck={() => setPendingGuestCheck(null)}
    />
  )

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar
        user={session?.user || null}
        backendStatus={health?.status || 'CHECKING'}
        onRetryHealth={checkHealth}
        language={language}
        onLanguageChange={handleLanguageChange}
        activeSection={session?.user?.role === 'TECHNICIAN' ? techSection : customerSection}
        onSelectSection={(sec) => {
          if (session?.user?.role === 'TECHNICIAN') {
            setTechSection(sec)
          } else {
            setCustomerSection(sec)
          }
        }}
        onOpenAuthModal={(mode = 'login') => setAuthModalState({ open: true, mode })}
        showDevTools={showDevTools}
        traceCount={traces.length}
        traceOpen={traceOpen}
        onToggleTrace={() => setTraceOpen((v) => !v)}
        notificationsData={notificationsData}
        onRefreshNotifications={refreshNotifications}
        onMarkNotificationRead={handleMarkNotificationRead}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        onOpenProfile={() => setProfileOpen(true)}
        onSwitchDemoRole={handleSwitchDemoRole}
        switchingRole={switchingRole}
        onLogout={handleLogout}
      />

      <main className="flex-1 pb-12">
        <Routes>
          <Route path="/" element={mainWorkspace} />
          <Route path="/privacy" element={<PrivacyPage language={language} />} />
          <Route path="/terms" element={<TermsPage language={language} />} />
          <Route path="/safety-disclaimer" element={<SafetyDisclaimerPage language={language} />} />
          <Route path="/refund-policy" element={<RefundPolicyPage language={language} />} />
          <Route path="/faq" element={<FaqPage language={language} />} />
          <Route path="/contact" element={<ContactPage language={language} onNotify={notify} />} />
          <Route path="*" element={<NotFoundPage language={language} />} />
        </Routes>
      </main>

      <footer className="border-t border-ops-border/70 bg-ops-surface/80 py-5 text-xs text-slate-500">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-6">
          <div className="text-center sm:text-left">
            <span className="font-medium text-slate-600">{labels.footerTagline}</span>
          </div>
          <nav
            aria-label="Website footer navigation"
            className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] font-medium text-slate-600"
          >
            <Link to="/faq" className="hover:text-ops-cyan hover:underline">
              {labels.footerFaq}
            </Link>
            <Link to="/safety-disclaimer" className="hover:text-ops-cyan hover:underline">
              {labels.footerSafety}
            </Link>
            <Link to="/refund-policy" className="hover:text-ops-cyan hover:underline">
              {labels.footerRefunds}
            </Link>
            <Link to="/privacy" className="hover:text-ops-cyan hover:underline">
              {labels.footerPrivacy}
            </Link>
            <Link to="/terms" className="hover:text-ops-cyan hover:underline">
              {labels.footerTerms}
            </Link>
            <Link to="/contact" className="hover:text-ops-cyan hover:underline">
              {labels.footerContact}
            </Link>
            {(session?.user || showDevTools) && (
              <button
                type="button"
                onClick={() => {
                  setShowDevTools(true)
                  setTraceOpen((v) => !v)
                }}
                className="text-[11px] font-medium text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline"
              >
                {traceOpen ? labels.hideTraceLabel : labels.devTraceLabel}
              </button>
            )}
          </nav>
        </div>
      </footer>

      <AuthModal
        open={authModalState.open}
        initialMode={authModalState.mode}
        onClose={() => setAuthModalState({ open: false, mode: 'login' })}
        onAuthenticated={handleAuthenticated}
        language={language}
      />

      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        user={session?.user || null}
        currency={currency}
        onCurrencyChange={handleCurrencyChange}
        onProfileUpdated={handleProfileUpdated}
        onAccountDeleted={handleAccountDeleted}
        onNotify={notify}
      />

      <SystemTelemetryDrawer
        open={traceOpen}
        onClose={() => setTraceOpen(false)}
        traces={traces}
        onClear={() => setTraces([])}
        health={health}
      />

      {/* Floating Operational Toast Notification positioned safely below header */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 top-24 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-ops-border bg-slate-900 px-4 py-3 text-xs text-white shadow-2xl"
        >
          {toast.type === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-slate-300 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}
