import { useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  Cpu,
  Eye,
  EyeOff,
  FileCheck2,
  MapPin,
  Radio,
  Sparkles,
  UserCheck,
  Wrench,
} from 'lucide-react'
import { api } from '../services/api'

const CAPABILITIES = [
  {
    icon: Cpu,
    title: 'Know what might be wrong',
    desc: 'Share a photo and a few details to get an initial assessment and helpful safety guidance.',
    accent: 'text-ops-cyan',
  },
  {
    icon: MapPin,
    title: 'Find help nearby',
    desc: 'Compare available technicians, choose who to book, and follow their arrival on the map.',
    accent: 'text-ops-indigo',
  },
  {
    icon: BookOpen,
    title: 'Get repair guidance',
    desc: 'Repair professionals can look up trusted instructions from equipment manuals.',
    accent: 'text-ops-amber',
  },
  {
    icon: FileCheck2,
    title: 'Keep your repair record',
    desc: 'Receive a service summary and warranty certificate when the repair is complete.',
    accent: 'text-ops-emerald',
  },
]

export default function AuthGate({ onAuthenticated }) {
  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [role, setRole] = useState('CUSTOMER')
  const [specialty, setSpecialty] = useState('HVAC')

  const handleDemo = async (demoRole) => {
    setError('')
    setLoading(true)
    try {
      const auth = await api.demoLogin(demoRole)
      onAuthenticated(auth)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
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
              currentLat: 28.618,
              currentLng: 77.215,
            })
      onAuthenticated(auth)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-12 lg:items-center lg:gap-10 lg:py-16">
      <div className="space-y-8 lg:col-span-7">
        <div className="inline-flex items-center gap-2 rounded-full border border-ops-cyan/25 bg-ops-cyan/10 px-3.5 py-1.5 text-xs font-semibold text-ops-cyan">
          <Sparkles className="h-3.5 w-3.5" />
          Appliance repairs, made simpler
        </div>

        <div className="space-y-4">
          <h1 className="max-w-3xl text-4xl font-extrabold tracking-tight text-white sm:text-5xl sm:leading-[1.12]">
            Get your home back to working.
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-slate-500 sm:text-lg">
            Tell us what needs fixing, choose a local professional, and keep track of your repair
            from your phone or computer.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {CAPABILITIES.map((cap) => {
            const Icon = cap.icon
            return (
              <div
                key={cap.title}
                className="rounded-2xl border border-ops-border bg-ops-surface/90 p-5 transition hover:border-slate-700"
              >
                <div className={`flex items-center gap-2.5 text-sm font-bold ${cap.accent}`}>
                  <Icon className="h-4 w-4" />
                  {cap.title}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">{cap.desc}</p>
              </div>
            )
          })}
        </div>
      </div>

      <div className="lg:col-span-5">
        <div className="rounded-2xl border border-ops-border bg-ops-surface p-5 shadow-xl sm:p-8">
          <div className="rounded-xl border border-ops-cyan/25 bg-ops-canvas/80 p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-ops-cyan">
                Try a sample account
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Explore the experience without creating an account:
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDemo('CUSTOMER')}
                className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg border border-ops-border bg-ops-surface px-2 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-ops-cyan/50 hover:bg-ops-elevated disabled:opacity-50"
              >
                <UserCheck className="h-4 w-4 text-ops-cyan" />
                User
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDemo('TECHNICIAN')}
                className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg border border-ops-border bg-ops-surface px-2 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-ops-amber/50 hover:bg-ops-elevated disabled:opacity-50"
              >
                <Radio className="h-4 w-4 text-ops-amber" />
                Technician
              </button>
            </div>
          </div>

          <div className="mt-6 flex rounded-xl border border-ops-border bg-ops-canvas p-1">
            <button
              type="button"
              aria-pressed={mode === 'login'}
              onClick={() => {
                setMode('login')
                setError('')
                setPasswordVisible(false)
              }}
              className={`min-h-11 flex-1 rounded-lg py-2 text-sm font-semibold transition ${
                mode === 'login' ? 'bg-ops-elevated text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              aria-pressed={mode === 'register'}
              onClick={() => {
                setMode('register')
                setError('')
                setPasswordVisible(false)
              }}
              className={`min-h-11 flex-1 rounded-lg py-2 text-sm font-semibold transition ${
                mode === 'register' ? 'bg-ops-elevated text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-full-name" className="mb-1.5 block text-sm font-medium text-slate-700">Full name</label>
                <input
                  id="auth-full-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Rohan Mehta"
                  autoComplete="name"
                  className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-ops-cyan focus:outline-none"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="mb-1.5 block text-sm font-medium text-slate-700">Email address</label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                autoComplete="email"
                className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-ops-cyan focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="mb-1.5 block text-sm font-medium text-slate-700">Password</label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={passwordVisible ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3.5 py-2.5 pr-12 text-sm text-white placeholder-slate-500 focus:border-ops-cyan focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setPasswordVisible((visible) => !visible)}
                  aria-label={passwordVisible ? 'Hide password' : 'Show password'}
                  aria-pressed={passwordVisible}
                  aria-controls="auth-password"
                  className="absolute inset-y-0 right-1 flex min-h-11 min-w-11 items-center justify-center self-center rounded-lg text-slate-500 transition hover:bg-ops-elevated hover:text-slate-800"
                >
                  {passwordVisible ? (
                    <EyeOff className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="auth-role" className="mb-1.5 block text-sm font-medium text-slate-700">I need an account as</label>
                  <select
                    id="auth-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2.5 text-sm text-white focus:border-ops-cyan focus:outline-none"
                  >
                    <option value="CUSTOMER">User</option>
                    <option value="TECHNICIAN">Technician</option>
                  </select>
                </div>
                {role === 'TECHNICIAN' && (
                  <div>
                    <label htmlFor="auth-specialty" className="mb-1.5 block text-sm font-medium text-slate-700">Trade specialty</label>
                    <select
                      id="auth-specialty"
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                      className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2.5 text-sm text-white focus:border-ops-cyan focus:outline-none"
                    >
                      <option value="HVAC">HVAC</option>
                      <option value="APPLIANCE">Appliance</option>
                      <option value="ELECTRICAL">Electrical</option>
                      <option value="PLUMBING">Plumbing</option>
                    </select>
                  </div>
                )}
              </div>
            )}

            {error && (
              <div role="alert" className="rounded-xl border border-ops-rose/40 bg-ops-rose/10 px-3.5 py-2.5 text-sm text-rose-800">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ops-cyan to-ops-indigo px-4 py-3 text-sm font-bold text-white shadow-ops-glow transition hover:opacity-95 disabled:opacity-50"
            >
              <Wrench className="h-4 w-4" />
              {loading
                ? 'Please wait...'
                : mode === 'login'
                ? 'Sign in'
                : 'Create account'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
