import { useEffect, useState } from 'react'
import { CheckCircle2, KeyRound, Loader2, Save, ShieldCheck, Trash2, UserCog, X } from 'lucide-react'
import { api } from '../services/api'
import { CURRENCIES } from '../utils/currency'
import LocationPicker from './LocationPicker'

function ProfileModalContent({
  onClose,
  user,
  currency,
  onCurrencyChange,
  onProfileUpdated,
  onAccountDeleted,
  onNotify,
}) {
  const [fullName, setFullName] = useState(user?.fullName || '')
  const [phone, setPhone] = useState('')
  const [emailVerified, setEmailVerified] = useState(false)
  const [emailAlertsEnabled, setEmailAlertsEnabled] = useState(true)
  const [smsAlertsEnabled, setSmsAlertsEnabled] = useState(true)
  const [specialty, setSpecialty] = useState('HVAC')
  const [available, setAvailable] = useState(true)
  const [lat, setLat] = useState(28.6139)
  const [lng, setLng] = useState(77.209)
  const [locationLabel, setLocationLabel] = useState('')
  const [selectedCurrency, setSelectedCurrency] = useState(currency || 'INR')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [verifyingEmail, setVerifyingEmail] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [updatingPassword, setUpdatingPassword] = useState(false)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const [deletingAccount, setDeletingAccount] = useState(false)

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  useEffect(() => {
    let active = true
    api
      .getProfile()
      .then((profile) => {
        if (!active) return
        setFullName(profile.fullName || user?.fullName || '')
        setPhone(profile.phone || '')
        setEmailVerified(Boolean(profile.emailVerified))
        setEmailAlertsEnabled(profile.emailAlertsEnabled !== false)
        setSmsAlertsEnabled(profile.smsAlertsEnabled !== false)
        if (profile.specialty) setSpecialty(profile.specialty)
        if (typeof profile.available === 'boolean') setAvailable(profile.available)
        if (profile.currentLat != null && profile.currentLng != null) {
          setLat(profile.currentLat)
          setLng(profile.currentLng)
        }
      })
      .catch((err) => {
        if (active) onNotify?.(err.message, 'error')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [user?.fullName, onNotify])

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const updated = await api.updateProfile({
        fullName,
        phone,
        emailAlertsEnabled,
        smsAlertsEnabled,
        specialty: user?.role === 'TECHNICIAN' ? specialty : null,
        available: user?.role === 'TECHNICIAN' ? available : null,
        currentLat: user?.role === 'TECHNICIAN' ? lat : null,
        currentLng: user?.role === 'TECHNICIAN' ? lng : null,
      })
      onCurrencyChange?.(selectedCurrency)
      onProfileUpdated?.(updated)
      onNotify?.('Profile and preferences saved.')
      onClose?.()
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-ops-border bg-ops-surface p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-ops-border pb-3">
          <h2 id="profile-modal-title" className="flex items-center gap-2 text-base font-bold text-slate-900">
            <UserCog className="h-5 w-5 text-ops-cyan" />
            Account &amp; Preferences
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account settings"
            className="flex min-h-10 min-w-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-ops-elevated hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-ops-cyan" />
            Loading your settings...
          </div>
        ) : (
          <form onSubmit={handleSave} className="mt-4 space-y-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">{user?.email}</span>
                {emailVerified ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" /> Email Verified
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={verifyingEmail}
                    onClick={async () => {
                      setVerifyingEmail(true)
                      try {
                        const updated = await api.verifyEmail()
                        setEmailVerified(Boolean(updated.emailVerified))
                        onNotify?.('Email verified!')
                      } catch (err) {
                        onNotify?.(err.message, 'error')
                      } finally {
                        setVerifyingEmail(false)
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-ops-cyan/40 bg-ops-cyan/10 px-2.5 py-0.5 text-[11px] font-semibold text-ops-cyan hover:bg-ops-cyan/20 disabled:opacity-50"
                  >
                    <ShieldCheck className="h-3 w-3" />
                    {verifyingEmail ? 'Verifying...' : 'Verify Email'}
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="profile-name" className="mb-1 block text-sm font-medium text-slate-700">
                  Full name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3.5 py-2.5 text-sm text-slate-900 focus:border-ops-cyan focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="profile-phone" className="mb-1 block text-sm font-medium text-slate-700">
                  Phone (for alerts)
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3.5 py-2.5 text-sm text-slate-900 focus:border-ops-cyan focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 rounded-xl border border-ops-border bg-ops-canvas/70 p-3 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-medium text-slate-700">
                <span>Email alerts (booking &amp; receipts)</span>
                <input
                  type="checkbox"
                  checked={emailAlertsEnabled}
                  onChange={(e) => setEmailAlertsEnabled(e.target.checked)}
                  className="h-4 w-4 accent-ops-cyan"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-medium text-slate-700">
                <span>SMS alerts (Pro arrival)</span>
                <input
                  type="checkbox"
                  checked={smsAlertsEnabled}
                  onChange={(e) => setSmsAlertsEnabled(e.target.checked)}
                  className="h-4 w-4 accent-ops-cyan"
                />
              </label>
            </div>

            <div>
              <label htmlFor="profile-currency" className="mb-1 block text-sm font-medium text-slate-700">
                Display currency
              </label>
              <select
                id="profile-currency"
                value={selectedCurrency}
                onChange={(e) => setSelectedCurrency(e.target.value)}
                className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2.5 text-sm text-slate-900 focus:border-ops-cyan focus:outline-none"
              >
                {Object.values(CURRENCIES).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            {user?.role === 'TECHNICIAN' && (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="profile-specialty" className="mb-1 block text-sm font-medium text-slate-700">
                      Trade specialty
                    </label>
                    <select
                      id="profile-specialty"
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                      className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2.5 text-sm text-slate-900 focus:border-ops-cyan focus:outline-none"
                    >
                      <option value="HVAC">HVAC</option>
                      <option value="APPLIANCE">Appliance</option>
                      <option value="ELECTRICAL">Electrical</option>
                      <option value="PLUMBING">Plumbing</option>
                    </select>
                  </div>

                  <div className="flex items-end">
                    <label className="flex min-h-11 w-full cursor-pointer items-center justify-between rounded-xl border border-ops-border bg-ops-canvas px-3.5 py-2 text-sm font-medium text-slate-700">
                      <span>Available for jobs</span>
                      <input
                        type="checkbox"
                        checked={available}
                        onChange={(e) => setAvailable(e.target.checked)}
                        className="h-4 w-4 accent-ops-cyan"
                      />
                    </label>
                  </div>
                </div>

                <LocationPicker
                  lat={lat}
                  lng={lng}
                  locationLabel={locationLabel}
                  label="Service base location"
                  compact
                  onChange={(nextLat, nextLng, nextLabel) => {
                    setLat(nextLat)
                    setLng(nextLng)
                    setLocationLabel(nextLabel)
                  }}
                />
              </>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 rounded-xl border border-ops-border bg-ops-surface px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-ops-elevated"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-ops-cyan to-ops-indigo px-5 py-2 text-sm font-bold text-white shadow-ops-glow transition hover:opacity-95 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Saving...' : 'Save changes'}
              </button>
            </div>

            <div className="mt-4 space-y-3 border-t border-ops-border pt-4">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                <KeyRound className="h-3.5 w-3.5 text-ops-cyan" />
                Password &amp; Account Security
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs text-slate-900"
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (6+ chars)"
                  className="rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs text-slate-900"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={updatingPassword || !currentPassword || newPassword.length < 6}
                  onClick={async () => {
                    setUpdatingPassword(true)
                    try {
                      const res = await api.changePassword(currentPassword, newPassword)
                      setCurrentPassword('')
                      setNewPassword('')
                      onNotify?.(res.message || 'Password updated!')
                    } catch (err) {
                      onNotify?.(err.message, 'error')
                    } finally {
                      setUpdatingPassword(false)
                    }
                  }}
                  className="rounded-xl border border-ops-border bg-ops-canvas px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-ops-elevated disabled:opacity-50"
                >
                  {updatingPassword ? 'Updating...' : 'Update Password'}
                </button>

                {!confirmDeleteOpen ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Close Account
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOpen(false)}
                      className="text-xs text-slate-600 hover:underline"
                    >
                      Keep
                    </button>
                    <button
                      type="button"
                      disabled={deletingAccount}
                      onClick={async () => {
                        setDeletingAccount(true)
                        try {
                          await api.deleteAccount()
                          onAccountDeleted?.()
                        } catch (err) {
                          onNotify?.(err.message, 'error')
                        } finally {
                          setDeletingAccount(false)
                        }
                      }}
                      className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-800 disabled:opacity-50"
                    >
                      {deletingAccount ? 'Closing...' : 'Confirm Close'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

export default function ProfileModal({ open, ...props }) {
  if (!open) return null
  return <ProfileModalContent {...props} />
}
