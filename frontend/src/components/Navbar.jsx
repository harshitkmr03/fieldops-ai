import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity,
  Bell,
  BookOpen,
  CheckCheck,
  ChevronDown,
  ClipboardList,
  Globe,
  HelpCircle,
  History,
  LogIn,
  LogOut,
  Menu,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  UserCheck,
  UserCog,
  Wrench,
  X,
} from 'lucide-react'
import { LANGUAGES, UI_LABELS } from '../utils/languages'

const ROLE_STYLES = {
  CUSTOMER: 'border-ops-cyan/30 bg-ops-cyan/10 text-ops-cyan',
  TECHNICIAN: 'border-ops-amber/30 bg-ops-amber/10 text-ops-amber',
}

const DEMO_EMAILS = new Set(['customer@fieldops.ai', 'tech.hvac@fieldops.ai', 'tech.appliance@fieldops.ai'])

export default function Navbar({
  user,
  backendStatus,
  onRetryHealth,
  language = 'en',
  onLanguageChange,
  activeSection,
  onSelectSection,
  onOpenAuthModal,
  showDevTools,
  traceCount,
  traceOpen,
  onToggleTrace,
  notificationsData = { unreadCount: 0, items: [] },
  onRefreshNotifications,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onOpenProfile,
  onSwitchDemoRole,
  switchingRole,
  onLogout,
}) {
  const [notifOpen, setNotifOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()

  const isDemoAccount = user?.email && DEMO_EMAILS.has(user.email.toLowerCase())
  const labels = UI_LABELS[language] || UI_LABELS.en
  const unreadCount = notificationsData?.unreadCount || 0
  const notificationItems = notificationsData?.items || []

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setNotifOpen(false)
        setAccountOpen(false)
        setMobileMenuOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const menuItems = !user
    ? [
        { kind: 'route', to: '/', label: labels.navQuickCheck, icon: Sparkles },
        { kind: 'route', to: '/faq', label: labels.footerFaq, icon: HelpCircle },
        { kind: 'route', to: '/safety-disclaimer', label: labels.footerSafety, icon: ShieldAlert },
        { kind: 'route', to: '/contact', label: labels.footerContact, icon: ClipboardList },
      ]
    : user.role === 'TECHNICIAN'
      ? [
          { kind: 'section', id: 'queue', label: labels.navProQueue, icon: Radio },
          { kind: 'section', id: 'active', label: labels.navProActive, icon: Wrench },
          { kind: 'section', id: 'history', label: labels.navProHistory, icon: History },
          { kind: 'section', id: 'manuals', label: labels.navProManuals, icon: BookOpen },
        ]
      : [
          { kind: 'section', id: 'book', label: labels.navBookRepair, icon: Sparkles },
          { kind: 'section', id: 'repairs', label: labels.navMyRepairs, icon: History },
          { kind: 'section', id: 'vault', label: labels.navAppliances, icon: ShieldCheck },
          { kind: 'route', to: '/faq', label: labels.footerFaq, icon: HelpCircle },
        ]

  const isMenuItemActive = (item) => {
    if (item.kind === 'route') {
      return location.pathname === item.to
    }
    return location.pathname === '/' && activeSection === item.id
  }

  const handleMenuClick = (item) => {
    setMobileMenuOpen(false)
    setAccountOpen(false)
    setNotifOpen(false)
    if (item.kind === 'route') {
      navigate(item.to)
      return
    }
    onSelectSection?.(item.id)
    if (location.pathname !== '/') {
      navigate('/')
    }
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-ops-border/80 bg-ops-surface/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2 sm:px-6 sm:py-2.5">
          {/* Left Side: Mobile Menu Trigger + Brand + Left-Aligned Desktop Menu */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-3 lg:gap-5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-xl border border-ops-border bg-ops-canvas text-slate-700 hover:border-ops-cyan/50 hover:text-ops-cyan lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link
              to="/"
              onClick={() => {
                if (user) {
                  onSelectSection?.(user.role === 'TECHNICIAN' ? 'queue' : 'book')
                }
              }}
              className="flex shrink-0 items-center gap-2.5"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-ops-cyan/15 to-ops-indigo/15 text-ops-cyan ring-1 ring-ops-cyan/25 sm:h-10 sm:w-10">
                <Wrench className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="whitespace-nowrap text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                    FieldOps AI
                  </span>
                  <span className="hidden whitespace-nowrap rounded-full border border-ops-border bg-ops-canvas px-2 py-0.5 text-[10px] font-medium text-slate-600 sm:inline-block">
                    {labels.appBadge}
                  </span>
                </div>
              </div>
            </Link>

            <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
              {menuItems.map((item) => {
                const Icon = item.icon
                const active = isMenuItemActive(item)
                return (
                  <button
                    key={item.id || item.to}
                    type="button"
                    onClick={() => handleMenuClick(item)}
                    className={`inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-ops-cyan/12 text-ops-cyan ring-1 ring-ops-cyan/25'
                        : 'text-slate-600 hover:bg-ops-canvas hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    {item.label}
                  </button>
                )
              })}
            </nav>
          </div>

          {/* Right Side: Language, Service Status, Dev Trace (if enabled), Notifications, Auth / Account */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {onLanguageChange && (
              <div className="inline-flex shrink-0 flex-nowrap items-center gap-1 whitespace-nowrap rounded-full border border-ops-border bg-ops-canvas px-2.5 py-1.5 text-xs text-slate-700">
                <Globe className="h-3.5 w-3.5 shrink-0 text-ops-cyan" aria-hidden="true" />
                <label htmlFor="navbar-language-select" className="sr-only">
                  Preferred language
                </label>
                <select
                  id="navbar-language-select"
                  value={language}
                  onChange={(e) => onLanguageChange(e.target.value)}
                  className="w-auto min-w-0 whitespace-nowrap bg-transparent text-[11px] font-semibold text-slate-800 focus:outline-none"
                >
                  {Object.values(LANGUAGES).map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-ops-border bg-ops-canvas px-2.5 py-1.5 text-xs text-slate-600 xl:inline-flex">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  backendStatus === 'UP'
                    ? 'bg-emerald-600 animate-pulse'
                    : backendStatus === 'OFFLINE'
                      ? 'bg-rose-600'
                      : 'bg-amber-500'
                }`}
              />
              <Activity className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span className="text-[11px] font-medium">
                {backendStatus === 'UP'
                  ? labels.serviceOnline
                  : backendStatus === 'OFFLINE'
                    ? labels.serviceOffline
                    : labels.connecting}
              </span>
              {backendStatus === 'OFFLINE' && onRetryHealth && (
                <button
                  type="button"
                  onClick={onRetryHealth}
                  aria-label="Retry server connection"
                  className="inline-flex items-center gap-1 rounded-full bg-ops-surface px-2 py-0.5 text-[11px] font-semibold text-ops-cyan hover:bg-ops-elevated"
                >
                  <RefreshCw className="h-3 w-3" /> Retry
                </button>
              )}
            </div>

            {showDevTools && (
              <button
                type="button"
                onClick={onToggleTrace}
                className={`hidden min-h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition sm:inline-flex ${
                  traceOpen
                    ? 'border-ops-cyan bg-ops-cyan/15 text-ops-cyan'
                    : 'border-ops-border bg-ops-canvas text-slate-600 hover:border-slate-400'
                }`}
                aria-label="Toggle developer trace"
              >
                <Terminal className="h-3.5 w-3.5" />
                <span className="rounded bg-ops-surface px-1.5 py-0.5 text-[10px] text-slate-700">{traceCount}</span>
              </button>
            )}

            {!user ? (
              <button
                type="button"
                onClick={() => onOpenAuthModal?.('login')}
                className="inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-ops-cyan to-ops-indigo px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:opacity-95"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>{labels.headerSignIn}</span>
              </button>
            ) : (
              <>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !notifOpen
                      setNotifOpen(next)
                      setAccountOpen(false)
                      if (next) onRefreshNotifications?.()
                    }}
                    title="Notifications"
                    aria-label="Notifications"
                    aria-expanded={notifOpen}
                    className="relative flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-ops-border bg-ops-canvas p-1.5 text-slate-600 transition hover:border-ops-cyan/40 hover:text-slate-900"
                  >
                    <Bell className="h-4 w-4" />
                    {unreadCount > 0 && (
                      <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>
                  {notifOpen && (
                    <div className="absolute right-0 top-12 z-50 w-72 rounded-2xl border border-ops-border bg-ops-surface p-3 shadow-xl sm:w-80">
                      <div className="flex items-center justify-between border-b border-ops-border pb-2">
                        <span className="text-xs font-bold text-slate-900">Notifications</span>
                        {unreadCount > 0 && onMarkAllNotificationsRead && (
                          <button
                            type="button"
                            onClick={onMarkAllNotificationsRead}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-ops-cyan hover:underline"
                          >
                            <CheckCheck className="h-3 w-3" /> Mark all read
                          </button>
                        )}
                      </div>
                      <div className="mt-2 max-h-64 space-y-1.5 overflow-y-auto">
                        {notificationItems.length === 0 ? (
                          <p className="py-4 text-center text-xs text-slate-500">No alerts yet.</p>
                        ) : (
                          notificationItems.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => !item.read && onMarkNotificationRead?.(item.id)}
                              className={`w-full rounded-xl border px-3 py-2 text-left text-xs transition ${
                                item.read
                                  ? 'border-ops-border/60 bg-ops-canvas/50 text-slate-600'
                                  : 'border-ops-cyan/30 bg-ops-cyan/5 text-slate-900'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold">{item.title}</span>
                                {!item.read && <span className="h-2 w-2 shrink-0 rounded-full bg-ops-cyan" />}
                              </div>
                              <p className="mt-0.5 text-[11px] text-slate-600">{item.body}</p>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* User Account Dropdown Menu */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setAccountOpen((v) => !v)
                      setNotifOpen(false)
                    }}
                    aria-expanded={accountOpen}
                    aria-label="Account menu"
                    className="flex min-h-10 items-center gap-2 rounded-xl border border-ops-border bg-ops-canvas px-2.5 py-1 text-left transition hover:border-ops-cyan/40 sm:px-3"
                  >
                    <div className="hidden flex-col text-right sm:flex">
                      <span className="whitespace-nowrap text-xs font-semibold leading-tight text-slate-900">
                        {user.fullName}
                      </span>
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
                      {user.role === 'TECHNICIAN' ? 'PRO' : 'USER'}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                  </button>

                  {accountOpen && (
                    <div className="absolute right-0 top-12 z-50 w-64 rounded-2xl border border-ops-border bg-ops-surface p-2 shadow-xl">
                      <div className="border-b border-ops-border px-3 py-2">
                        <p className="truncate text-xs font-bold text-slate-900">{user.fullName}</p>
                        <p className="truncate text-[11px] text-slate-500">{user.email}</p>
                      </div>

                      <div className="mt-1 space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setAccountOpen(false)
                            onOpenProfile?.()
                          }}
                          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-ops-canvas hover:text-slate-900"
                        >
                          <UserCog className="h-4 w-4 text-ops-cyan" />
                          {labels.navAccountSettings}
                        </button>

                        {isDemoAccount && onSwitchDemoRole && (
                          <button
                            type="button"
                            disabled={switchingRole}
                            onClick={() => {
                              setAccountOpen(false)
                              onSwitchDemoRole(user.role === 'TECHNICIAN' ? 'CUSTOMER' : 'TECHNICIAN')
                            }}
                            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-ops-cyan hover:bg-ops-cyan/10 disabled:opacity-50"
                          >
                            {user.role === 'TECHNICIAN' ? (
                              <>
                                <UserCheck className="h-4 w-4" />
                                {labels.switchToCustomer}
                              </>
                            ) : (
                              <>
                                <Radio className="h-4 w-4" />
                                {labels.switchToPro}
                              </>
                            )}
                          </button>
                        )}

                        <Link
                          to="/contact"
                          onClick={() => setAccountOpen(false)}
                          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-ops-canvas hover:text-slate-900"
                        >
                          <HelpCircle className="h-4 w-4 text-slate-500" />
                          {labels.footerContact}
                        </Link>

                        <button
                          type="button"
                          onClick={() => {
                            setAccountOpen(false)
                            onLogout?.()
                          }}
                          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          <LogOut className="h-4 w-4" />
                          {labels.navSignOut}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Left-Side Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-slate-900/50 backdrop-blur-sm lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile menu"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false)
          }}
        >
          <aside className="flex h-full w-72 flex-col justify-between border-r border-ops-border bg-ops-surface p-4 shadow-2xl">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-ops-border pb-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-ops-cyan/15 to-ops-indigo/15 text-ops-cyan">
                    <Wrench className="h-4 w-4" />
                  </div>
                  <span className="text-sm font-bold text-slate-900">FieldOps AI</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="flex min-h-10 min-w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-ops-elevated"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <nav className="space-y-1">
                {menuItems.map((item) => {
                  const Icon = item.icon
                  const active = isMenuItemActive(item)
                  return (
                    <button
                      key={item.id || item.to}
                      type="button"
                      onClick={() => handleMenuClick(item)}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                        active
                          ? 'bg-ops-cyan/12 text-ops-cyan ring-1 ring-ops-cyan/25'
                          : 'text-slate-700 hover:bg-ops-canvas'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {item.label}
                    </button>
                  )
                })}
              </nav>
            </div>

            <div className="space-y-2 border-t border-ops-border pt-3">
              {!user ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false)
                    onOpenAuthModal?.('login')
                  }}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ops-cyan to-ops-indigo px-4 py-2 text-xs font-bold text-white"
                >
                  <LogIn className="h-4 w-4" />
                  {labels.headerSignIn}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false)
                      onOpenProfile?.()
                    }}
                    className="flex w-full items-center gap-2 rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs font-semibold text-slate-700"
                  >
                    <UserCog className="h-4 w-4 text-ops-cyan" />
                    {labels.navAccountSettings}
                  </button>
                  {isDemoAccount && onSwitchDemoRole && (
                    <button
                      type="button"
                      disabled={switchingRole}
                      onClick={() => {
                        setMobileMenuOpen(false)
                        onSwitchDemoRole(user.role === 'TECHNICIAN' ? 'CUSTOMER' : 'TECHNICIAN')
                      }}
                      className="flex w-full items-center gap-2 rounded-xl border border-ops-cyan/30 bg-ops-cyan/10 px-3 py-2 text-xs font-semibold text-ops-cyan"
                    >
                      {user.role === 'TECHNICIAN' ? labels.switchToCustomer : labels.switchToPro}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false)
                      onLogout?.()
                    }}
                    className="flex w-full items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                  >
                    <LogOut className="h-4 w-4" />
                    {labels.navSignOut}
                  </button>
                </>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  )
}
