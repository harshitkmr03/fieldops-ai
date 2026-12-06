import { useState } from 'react'
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Cpu,
  FileCheck2,
  ImagePlus,
  Loader2,
  LogIn,
  MapPin,
  Radio,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  Volume2,
} from 'lucide-react'
import { api, resizeImageToBase64 } from '../services/api'
import { formatMoney } from '../utils/currency'
import { getApplianceLabel, getScenariosForAppliance, LANGUAGES, UI_LABELS } from '../utils/languages'
import DiyVisualPlayer from './DiyVisualPlayer'
import VoiceInputButton from './VoiceInputButton'

const QUICK_APPLIANCES = ['Split AC', 'Washing Machine', 'Refrigerator', 'Dishwasher', 'Microwave', 'Water Heater']

export default function AuthGate({
  onAuthenticated,
  onSaveGuestCheck,
  onOpenAuthModal,
  currency = 'INR',
  language = 'en',
  onLanguageChange,
}) {
  const [quickAppliance, setQuickAppliance] = useState('Washing Machine')
  const [quickBrand, setQuickBrand] = useState('')
  const [quickSymptom, setQuickSymptom] = useState('')
  const [quickPhoto, setQuickPhoto] = useState(null)
  const [micNote, setMicNote] = useState('')
  const [checking, setChecking] = useState(false)
  const [quickError, setQuickError] = useState('')
  const [quickResult, setQuickResult] = useState(null)
  const [checkedSteps, setCheckedSteps] = useState({})
  const [diySolved, setDiySolved] = useState(false)
  const [demoLoading, setDemoLoading] = useState(false)
  const [demoError, setDemoError] = useState('')

  const labels = UI_LABELS[language] || UI_LABELS.en
  const scenarios = getScenariosForAppliance(quickAppliance, language)

  const speakHelpPrompt = async () => {
    const audioUrl = await api.synthesizeSpeech(labels.helpPrompt, language)
    if (audioUrl) {
      try {
        const audio = new Audio(audioUrl)
        await audio.play()
        return
      } catch {
        // Fallback below
      }
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const utterance = new window.SpeechSynthesisUtterance(labels.helpPrompt)
    utterance.lang = LANGUAGES[language]?.speechLang || 'hi-IN'
    utterance.rate = 0.96
    window.speechSynthesis.speak(utterance)
  }

  const handleQuickPhoto = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const resized = await resizeImageToBase64(file)
      setQuickPhoto(resized)
    } catch (err) {
      setQuickError(err.message)
    }
  }

  const runQuickCheck = async (symptomOverride = null) => {
    const targetSymptom = (symptomOverride ?? quickSymptom).trim()
    if (!targetSymptom) {
      setQuickError('Tap a scenario above, use the mic, or describe what is happening.')
      return
    }
    setQuickError('')
    setDiySolved(false)
    setCheckedSteps({})
    setChecking(true)
    try {
      const resp = await api.quickDiagnose({
        applianceType: quickAppliance,
        brand: quickBrand,
        symptomDescription: targetSymptom,
        imageBase64: quickPhoto?.base64 || null,
        imageMimeType: quickPhoto?.mimeType || 'image/jpeg',
        language,
      })
      setQuickResult(resp)
    } catch (err) {
      setQuickError(err.message)
    } finally {
      setChecking(false)
    }
  }

  const handleQuickCheck = (e) => {
    e.preventDefault()
    runQuickCheck()
  }

  const buildGuestPayload = () => {
    const triedSteps = Object.entries(checkedSteps)
      .filter(([, checked]) => Boolean(checked))
      .map(([idx]) => Number(idx) + 1)
      .sort((a, b) => a - b)
    const triedNote =
      triedSteps.length > 0
        ? `\n[Already tried safe DIY check step(s): ${triedSteps.join(', ')} — issue persists]`
        : ''
    return {
      applianceType: quickAppliance,
      brand: quickBrand,
      symptomDescription: `${quickSymptom.trim()}${triedNote}`,
      photoData: quickPhoto,
    }
  }

  const saveDraftAndOpenAuth = (targetMode = 'register') => {
    if (quickSymptom.trim()) {
      onSaveGuestCheck?.(buildGuestPayload())
    }
    onOpenAuthModal?.(targetMode)
  }

  const handleDemo = async (demoRole) => {
    setDemoError('')
    if (demoRole === 'CUSTOMER' && quickSymptom.trim()) {
      onSaveGuestCheck?.(buildGuestPayload())
    }
    setDemoLoading(true)
    try {
      const auth = await api.demoLogin(demoRole)
      onAuthenticated(auth)
    } catch (err) {
      setDemoError(err.message)
    } finally {
      setDemoLoading(false)
    }
  }

  const diag = quickResult?.diagnosis

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 lg:py-10">
      <div className="space-y-3 text-center sm:text-left">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-ops-cyan/25 bg-ops-cyan/10 px-3 py-1 text-xs font-semibold text-ops-cyan">
            <Sparkles className="h-3.5 w-3.5" />
            {labels.freeBadge}
          </div>
          {onLanguageChange && (
            <div className="flex flex-wrap gap-1" aria-label="Choose language">
              {Object.values(LANGUAGES).map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => onLanguageChange(lang.code)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    language === lang.code
                      ? 'bg-ops-cyan text-white'
                      : 'border border-ops-border bg-ops-surface text-slate-600 hover:border-ops-cyan/50'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl sm:leading-[1.15]">
          {labels.heroTitle}
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">{labels.heroDesc}</p>
      </div>

      {/* Centered Free No-Login Symptom Checker */}
      <section className="rounded-2xl border border-ops-cyan/30 bg-ops-surface p-5 shadow-md sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Cpu className="h-4 w-4 text-ops-cyan" />
              {labels.quickTitle}
            </h2>
            <button
              type="button"
              onClick={speakHelpPrompt}
              className="inline-flex items-center gap-1 rounded-full border border-ops-border bg-ops-canvas px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-ops-cyan hover:text-ops-cyan"
            >
              <Volume2 className="h-3.5 w-3.5 text-ops-cyan" />
              {labels.hearHelp}
            </button>
          </div>
          <VoiceInputButton
            language={language}
            onTranscript={(spoken) => {
              const next = quickSymptom ? `${quickSymptom} ${spoken}` : spoken
              setQuickSymptom(next)
              setQuickError('')
            }}
            onStatusNote={setMicNote}
          />
        </div>

        {micNote && <p className="mt-2 text-xs text-ops-cyan">{micNote}</p>}

        <form onSubmit={handleQuickCheck} noValidate className="mt-4 space-y-3.5">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-700">{labels.step1Appliance}</span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_APPLIANCES.map((app) => (
                <button
                  key={app}
                  type="button"
                  onClick={() => setQuickAppliance(app)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    quickAppliance === app
                      ? 'border-ops-cyan bg-ops-cyan/10 text-ops-cyan'
                      : 'border-ops-border bg-ops-canvas text-slate-600 hover:border-slate-400'
                  }`}
                >
                  {getApplianceLabel(app, language)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-700">{labels.tapScenario}</span>
            <div className="flex flex-wrap gap-1.5">
              {scenarios.map((sc) => (
                <button
                  key={sc.label}
                  type="button"
                  onClick={() => {
                    setQuickSymptom(sc.symptom)
                    setQuickError('')
                    runQuickCheck(sc.symptom)
                  }}
                  className="rounded-lg border border-ops-border bg-ops-canvas px-3 py-1.5 text-xs font-medium text-slate-800 transition hover:border-ops-cyan hover:bg-ops-cyan/5 hover:text-ops-cyan"
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="quick-appliance" className="mb-1 block text-xs font-medium text-slate-700">
                {labels.applianceField}
              </label>
              <select
                id="quick-appliance"
                value={quickAppliance}
                onChange={(e) => setQuickAppliance(e.target.value)}
                className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-sm text-slate-900 focus:border-ops-cyan focus:outline-none"
              >
                {QUICK_APPLIANCES.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
                <option value="Electrical Panel">Electrical Panel</option>
                <option value="Plumbing">Plumbing</option>
              </select>
            </div>
            <div>
              <label htmlFor="quick-brand" className="mb-1 block text-xs font-medium text-slate-700">
                {labels.brandField}
              </label>
              <input
                id="quick-brand"
                type="text"
                value={quickBrand}
                onChange={(e) => setQuickBrand(e.target.value)}
                placeholder="LG, Daikin, Bosch..."
                className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-ops-cyan focus:outline-none"
              />
            </div>
            <div>
              <span className="mb-1 block text-xs font-medium text-slate-700">{labels.photoField}</span>
              <div className="flex items-center gap-2">
                <label className="flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-ops-border bg-ops-canvas px-2.5 text-xs font-medium text-slate-600 hover:border-ops-cyan hover:text-ops-cyan">
                  <ImagePlus className="h-3.5 w-3.5" />
                  {quickPhoto ? labels.photoAdded : labels.uploadBtn}
                  <input type="file" accept="image/*" onChange={handleQuickPhoto} className="hidden" />
                </label>
                {quickPhoto && (
                  <button
                    type="button"
                    aria-label="Remove photo"
                    onClick={() => setQuickPhoto(null)}
                    className="rounded-lg border border-ops-border p-2 text-slate-500 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="quick-symptom" className="mb-1 block text-xs font-medium text-slate-700">
              {labels.describeLabel}
            </label>
            <textarea
              id="quick-symptom"
              rows={2}
              value={quickSymptom}
              onChange={(e) => {
                setQuickSymptom(e.target.value)
                setQuickError('')
              }}
              placeholder={labels.describePlaceholder}
              className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-ops-cyan focus:outline-none"
            />
          </div>

          {quickError && (
            <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {quickError}
            </div>
          )}

          <button
            type="submit"
            disabled={checking}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-ops-cyan to-ops-indigo px-4 py-2.5 text-sm font-bold text-white shadow-ops-glow transition hover:opacity-95 disabled:opacity-50"
          >
            {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {checking ? labels.checkingBtn : labels.submitQuickBtn}
          </button>
        </form>

        {diag && (
          <div className="mt-5 space-y-3 border-t border-ops-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                    diag.diyEligible
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-rose-300 bg-rose-50 text-rose-800'
                  }`}
                >
                  {diag.diyEligible ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" /> {labels.diySafeBadge}
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="h-3.5 w-3.5" /> {labels.proBadge}
                    </>
                  )}
                </span>
                {quickResult?.matchedManualCitations?.length > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    <BookOpen className="h-3 w-3" /> {labels.groundedManualBadge}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                    {labels.generalEstimateBadge}
                  </span>
                )}
                <span className="font-mono text-xs text-slate-600">
                  {labels.estPrefix}: {formatMoney(diag.estimatedCostMin, currency)} –{' '}
                  {formatMoney(diag.estimatedCostMax, currency)}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-600">
                <Clock className="h-3.5 w-3.5" /> ~{diag.estimatedMinutes} min
              </span>
            </div>

            <p className="text-sm font-medium text-slate-900">{diag.probableCause}</p>
            <p className="text-[11px] text-slate-500">{labels.estimateRangeNote}</p>

            {quickResult?.matchedManualCitations?.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-ops-border bg-ops-canvas p-3 text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-ops-amber">
                  <BookOpen className="h-3.5 w-3.5" /> Verified Manual Excerpt
                </span>
                {quickResult.matchedManualCitations.map((cit, idx) => (
                  <div key={idx} className="text-[11px] text-slate-700">
                    <span className="font-mono font-semibold text-ops-cyan">
                      [{cit.documentTitle} • Page {cit.pageNumber}]
                    </span>{' '}
                    {cit.excerpt}
                  </div>
                ))}
              </div>
            )}

            {diag.safetyWarnings && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                <strong>{labels.safetyWarning}</strong> {diag.safetyWarnings}
              </div>
            )}

            <DiyVisualPlayer
              applianceType={quickAppliance}
              symptomDescription={quickSymptom}
              diyEligible={diag.diyEligible}
              customSteps={diag.diySteps || []}
              language={language}
              checkedSteps={checkedSteps}
              onToggleStep={(idx, checked) =>
                setCheckedSteps((prev) => ({ ...prev, [idx]: checked }))
              }
            />

            {diag.diyEligible ? (
              diySolved ? (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
                  Nice work! You fixed it yourself and saved ~{formatMoney(diag.estimatedCostMin, currency)}.
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5">
                  <span className="text-xs font-bold text-emerald-900">{labels.didFix}</span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setDiySolved(true)}
                      className="min-h-9 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                    >
                      {labels.fixedBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => saveDraftAndOpenAuth('login')}
                      className="min-h-9 rounded-lg border border-ops-border bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-ops-cyan"
                    >
                      {labels.bookProBtn}
                    </button>
                  </div>
                </div>
              )
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ops-cyan/30 bg-ops-canvas px-3.5 py-2.5 text-xs">
                <span className="text-slate-700">{labels.readyToBook}</span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={demoLoading}
                    onClick={() => handleDemo('CUSTOMER')}
                    className="rounded-lg bg-ops-cyan px-3 py-1.5 font-bold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {labels.continueCustomerDemo}
                  </button>
                  <button
                    type="button"
                    onClick={() => saveDraftAndOpenAuth('register')}
                    className="rounded-lg border border-ops-border bg-ops-surface px-3 py-1.5 font-semibold text-slate-800 hover:border-ops-cyan"
                  >
                    {labels.createAccountToBook}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Value Proposition Cards */}
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          { icon: Sparkles, title: labels.benefit1Title, desc: labels.benefit1Desc, accent: 'text-emerald-700' },
          { icon: ShieldAlert, title: labels.benefit2Title, desc: labels.benefit2Desc, accent: 'text-rose-700' },
          { icon: MapPin, title: labels.benefit3Title, desc: labels.benefit3Desc, accent: 'text-ops-cyan' },
          { icon: FileCheck2, title: labels.benefit4Title, desc: labels.benefit4Desc, accent: 'text-ops-indigo' },
        ].map((cap) => {
          const Icon = cap.icon
          return (
            <div key={cap.title} className="rounded-2xl border border-ops-border bg-ops-surface p-4 shadow-sm">
              <div className={`flex items-center gap-2 text-sm font-bold ${cap.accent}`}>
                <Icon className="h-4 w-4" />
                {cap.title}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{cap.desc}</p>
            </div>
          )
        })}
      </div>

      {/* Low-key Quick Demo & Account Strip (non-intrusive alternative to side login wall) */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-ops-border bg-ops-surface p-4 shadow-sm sm:flex-row sm:items-center sm:px-5">
        <div>
          <span className="text-xs font-bold text-ops-cyan">{labels.oneClickTitle}</span>
          <p className="mt-0.5 text-xs text-slate-600">{labels.oneClickDesc}</p>
          {demoError && <p className="mt-1 text-xs text-rose-700">{demoError}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={demoLoading}
            onClick={() => handleDemo('CUSTOMER')}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs font-semibold text-slate-800 transition hover:border-ops-cyan/50 hover:bg-ops-elevated disabled:opacity-50"
          >
            <UserCheck className="h-4 w-4 text-ops-cyan" />
            {labels.customerDemo}
          </button>
          <button
            type="button"
            disabled={demoLoading}
            onClick={() => handleDemo('TECHNICIAN')}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-xs font-semibold text-slate-800 transition hover:border-ops-amber/50 hover:bg-ops-elevated disabled:opacity-50"
          >
            <Radio className="h-4 w-4 text-ops-amber" />
            {labels.proDemo}
          </button>
          <button
            type="button"
            onClick={() => saveDraftAndOpenAuth('login')}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-ops-cyan to-ops-indigo px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95"
          >
            <LogIn className="h-3.5 w-3.5" />
            {labels.headerSignIn}
          </button>
        </div>
      </section>
    </div>
  )
}
