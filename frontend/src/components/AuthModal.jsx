import { useEffect, useState } from 'react'
import { ArrowRight, Eye, EyeOff, Radio, UserCheck, Wrench, X } from 'lucide-react'
import { api } from '../services/api'
import { UI_LABELS } from '../utils/languages'
import LocationPicker from './LocationPicker'

function AuthModalContent({ initialMode = 'login', onClose, onAuthenticated, language = 'en' }) {
  const [mode, setMode] = useState(initialMode)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [forgotOpen, setForgotOpen] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [resetCode, setResetCode] = useState('')
  const [resetNewPassword, setResetNewPassword] = useState('')
  const [resetInfo, setResetInfo] = useState('')
  const [demoRecoveryCode, setDemoRecoveryCode] = useState('')
  const [resetBusy, setResetBusy] = useState(false)

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [role, setRole] = useState('CUSTOMER')
  const [specialty, setSpecialty] = useState('HVAC')
  const [techLat, setTechLat] = useState(28.618)
  const [techLng, setTechLng] = useState(77.215)
  const [techLocationLabel, setTechLocationLabel] = useState('')

  const labels = UI_LABELS[language] || UI_LABELS.en

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const handleDemo = async (demoRole) => {
    setError('')
    setLoading(true)
    try {
      const auth = await api.demoLogin(demoRole)
      onAuthenticated(auth)
      onClose?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (mode === 'register' && fullName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).')
      return
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.')
      return
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.')
      return
    }

    setLoading(true)
    try {
      const auth =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register({
              fullName,
              email,
              password,
              role,
              specialty: role === 'TECHNICIAN' ? specialty : null,
              currentLat: role === 'TECHNICIAN' ? techLat : null,
              currentLng: role === 'TECHNICIAN' ? techLng : null,
            })
      onAuthenticated(auth)
      onClose?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-ops-border bg-ops-surface p-5 shadow-2xl sm:p-6">
        <div className="flex items-center justify-between gap-2 border-b border-ops-border pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-ops-cyan/15 to-ops-indigo/15 text-ops-cyan">
              <Wrench className="h-4 w-4" />
            </div>
            <h2 id="auth-modal-title" className="text-base font-bold text-slate-900">
              {mode === 'login' ? labels.signInTab : labels.createAccountTab}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="flex min-h-10 min-w-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-ops-elevated hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-ops-cyan/25 bg-ops-canvas p-3.5">
          <span className="text-xs font-bold text-ops-cyan">{labels.oneClickTitle}</span>
          <p className="mt-0.5 text-[11px] text-slate-600">{labels.oneClickDesc}</p>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => handleDemo('CUSTOMER')}
              className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-ops-border bg-ops-surface px-2.5 py-2 text-xs font-semibold text-slate-800 transition hover:border-ops-cyan/50 hover:bg-ops-elevated disabled:opacity-50"
            >
              <UserCheck className="h-4 w-4 text-ops-cyan" />
              {labels.customerDemo}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleDemo('TECHNICIAN')}
              className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-ops-border bg-ops-surface px-2.5 py-2 text-xs font-semibold text-slate-800 transition hover:border-ops-amber/50 hover:bg-ops-elevated disabled:opacity-50"
            >
              <Radio className="h-4 w-4 text-ops-amber" />
              {labels.proDemo}
            </button>
          </div>
        </div>

        <div className="mt-4 flex rounded-xl border border-ops-border bg-ops-canvas p-1">
          <button
            type="button"
            aria-pressed={mode === 'login'}
            onClick={() => {
              setMode('login')
              setError('')
              setPasswordVisible(false)
            }}
            className={`min-h-10 flex-1 rounded-lg py-1.5 text-sm font-semibold transition ${
              mode === 'login' ? 'bg-ops-surface text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {labels.signInTab}
          </button>
          <button
            type="button"
            aria-pressed={mode === 'register'}
            onClick={() => {
              setMode('register')
              setError('')
              setPasswordVisible(false)
            }}
            className={`min-h-10 flex-1 rounded-lg py-1.5 text-sm font-semibold transition ${
              mode === 'register'
                ? 'bg-ops-surface text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {labels.createAccountTab}
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-3.5">
          {mode === 'register' && (
            <div>
              <label htmlFor="modal-auth-fullname" className="mb-1 block text-xs font-medium text-slate-700">
                {labels.fullNameLabel}
              </label>
              <input
                id="modal-auth-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Rohan Sharma"
                autoComplete="name"
                className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-ops-cyan focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="modal-auth-email" className="mb-1 block text-xs font-medium text-slate-700">
              {labels.emailLabel}
            </label>
            <input
              id="modal-auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              autoComplete="email"
              className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-ops-cyan focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="modal-auth-password" className="text-xs font-medium text-slate-700">
                {labels.passwordLabel}
              </label>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => setForgotOpen((v) => !v)}
                  className="text-[11px] font-medium text-ops-cyan hover:underline"
                >
                  {labels.forgotPassword}
                </button>
              )}
            </div>
            <div className="relative">
              <input
                id="modal-auth-password"
                type={passwordVisible ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3.5 py-2 pr-12 text-sm text-slate-900 placeholder-slate-400 focus:border-ops-cyan focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setPasswordVisible((visible) => !visible)}
                aria-label={passwordVisible ? 'Hide password' : 'Show password'}
                aria-pressed={passwordVisible}
                aria-controls="modal-auth-password"
                className="absolute inset-y-0 right-1 flex min-h-10 min-w-10 items-center justify-center self-center rounded-lg text-slate-500 transition hover:bg-ops-elevated hover:text-slate-900"
              >
                {passwordVisible ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>

            {forgotOpen && mode === 'login' && (
              <div className="mt-2 space-y-2.5 rounded-xl border border-ops-cyan/25 bg-ops-canvas p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">Reset your password</span>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotOpen(false)
                      setResetInfo('')
                      setDemoRecoveryCode('')
                    }}
                    className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                  >
                    Close
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    type="email"
                    value={resetEmail || email}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="Registered email"
                    className="min-w-0 flex-1 rounded-lg border border-ops-border bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    disabled={resetBusy}
                    onClick={async () => {
                      const target = (resetEmail || email).trim()
                      if (!target) {
                        setError('Enter your registered email to receive a reset code.')
                        return
                      }
                      setError('')
                      setResetBusy(true)
                      try {
                        const res = await api.forgotPassword(target)
                        setResetEmail(target)
                        setResetInfo(res.message || 'Recovery code sent.')
                        setDemoRecoveryCode(res.demoResetCode || '')
                      } catch (err) {
                        setError(err.message)
                      } finally {
                        setResetBusy(false)
                      }
                    }}
                    className="shrink-0 rounded-lg bg-ops-cyan px-3 py-1.5 text-[11px] font-bold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {resetBusy ? 'Sending...' : 'Send code'}
                  </button>
                </div>
                {resetInfo && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-900">
                    {resetInfo}
                    {demoRecoveryCode && (
                      <div className="mt-1 font-mono font-bold">Recovery code: {demoRecoveryCode}</div>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    placeholder="6-digit code"
                    className="rounded-lg border border-ops-border bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                  <input
                    type="password"
                    value={resetNewPassword}
                    onChange={(e) => setResetNewPassword(e.target.value)}
                    placeholder="New password (6+ chars)"
                    className="rounded-lg border border-ops-border bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>
                <button
                  type="button"
                  disabled={resetBusy || !resetCode.trim() || resetNewPassword.length < 6}
                  onClick={async () => {
                    const target = (resetEmail || email).trim()
                    setError('')
                    setResetBusy(true)
                    try {
                      const auth = await api.resetPassword(target, resetCode.trim(), resetNewPassword)
                      onAuthenticated(auth)
                      onClose?.()
                    } catch (err) {
                      setError(err.message)
                    } finally {
                      setResetBusy(false)
                    }
                  }}
                  className="w-full rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  Update password &amp; sign in
                </button>
              </div>
            )}
          </div>

          {mode === 'register' && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="modal-auth-role" className="mb-1 block text-xs font-medium text-slate-700">
                    Account type
                  </label>
                  <select
                    id="modal-auth-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-sm text-slate-900 focus:border-ops-cyan focus:outline-none"
                  >
                    <option value="CUSTOMER">Customer (Homeowner)</option>
                    <option value="TECHNICIAN">Service Pro (Technician)</option>
                  </select>
                </div>
                {role === 'TECHNICIAN' && (
                  <div>
                    <label htmlFor="modal-auth-specialty" className="mb-1 block text-xs font-medium text-slate-700">
                      Trade specialty
                    </label>
                    <select
                      id="modal-auth-specialty"
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                      className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-sm text-slate-900 focus:border-ops-cyan focus:outline-none"
                    >
                      <option value="HVAC">HVAC (AC &amp; Heating)</option>
                      <option value="APPLIANCE">Appliance Repair</option>
                      <option value="ELECTRICAL">Electrical</option>
                      <option value="PLUMBING">Plumbing</option>
                    </select>
                  </div>
                )}
              </div>

              {role === 'TECHNICIAN' && (
                <LocationPicker
                  lat={techLat}
                  lng={techLng}
                  locationLabel={techLocationLabel}
                  label="Your service area"
                  compact
                  onChange={(nextLat, nextLng, nextLabel) => {
                    setTechLat(nextLat)
                    setTechLng(nextLng)
                    setTechLocationLabel(nextLabel)
                  }}
                />
              )}
            </>
          )}

          {error && (
            <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs text-rose-800">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ops-cyan to-ops-indigo px-4 py-2.5 text-sm font-bold text-white shadow-ops-glow transition hover:opacity-95 disabled:opacity-50"
          >
            <Wrench className="h-4 w-4" />
            {loading ? 'Please wait...' : mode === 'login' ? labels.signInBtn : labels.createAccountBtn}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  )
}

export default function AuthModal({ open, initialMode = 'login', ...props }) {
  if (!open) return null
  return <AuthModalContent key={initialMode} initialMode={initialMode} {...props} />
}
