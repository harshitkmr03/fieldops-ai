import { useState } from 'react'
import { CalendarClock, CheckCircle2, FileDown, ShieldCheck, Sparkles, Star, Wrench } from 'lucide-react'
import { formatMoney } from '../utils/currency'
import DiyVisualPlayer from './DiyVisualPlayer'

function preventiveCareTip(applianceType = '', language = 'en') {
  const lower = applianceType.toLowerCase()
  const isHi = language === 'hi'
  if (lower.includes('wash') || lower.includes('वॉश')) {
    return {
      intervalDays: 60,
      title: isHi ? 'वॉशर Coin Trap व पाइप साफ करें' : 'Clear washer coin trap & check hose',
      symptom: 'Front-load washer drain filter maintenance (OE prevention).',
    }
  }
  if (/\b(ac|split ac|hvac|air conditioner)\b/.test(lower) || lower.includes('स्प्लिट')) {
    return {
      intervalDays: 45,
      title: isHi ? 'AC की जाली (Filter) धोकर साफ करें' : 'Clean indoor AC mesh dust filters',
      symptom: 'AC is not cooling well and the indoor mesh filter is dusty with weak airflow.',
    }
  }
  if (lower.includes('fridge') || lower.includes('refrigerator') || lower.includes('फ़्रिज')) {
    return {
      intervalDays: 90,
      title: isHi ? 'फ़्रिज की रबर सील और पीछे के वेंट साफ करें' : 'Wipe door rubber gasket & rear vents',
      symptom: 'Refrigerator not cooling enough, checking door seal and airflow vents.',
    }
  }
  return {
    intervalDays: 90,
    title: isHi ? 'पावर प्लग व बाहरी जाली की सुरक्षित जांच' : 'Quick safety plug & outer filter wipe',
    symptom: 'Routine safe dust filter and power plug inspection.',
  }
}

export default function ApplianceVaultPanel({
  tickets = [],
  currency = 'INR',
  language = 'en',
  onDownloadPdf,
  onClaimWarranty,
}) {
  const [activeGuideKey, setActiveGuideKey] = useState(null)

  const isHi = language === 'hi'
  const appliancesMap = new Map()
  tickets.forEach((t) => {
    const key = `${(t.brand || '').trim()}|${(t.applianceType || '').trim()}`.toLowerCase()
    if (!appliancesMap.has(key)) {
      appliancesMap.set(key, {
        key,
        applianceType: t.applianceType,
        brand: t.brand,
        records: [],
      })
    }
    appliancesMap.get(key).records.push(t)
  })

  const appliances = Array.from(appliancesMap.values())
  const todayIso = new Date().toISOString().slice(0, 10)

  if (appliances.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-ops-border bg-ops-surface p-8 text-center text-sm text-slate-600">
        No saved appliances yet. Once you run a repair check or complete a service visit, your warranties, before/after photos, and seasonal DIY care guides appear here.
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-ops-cyan/30 bg-ops-surface p-5 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <ShieldCheck className="h-5 w-5 text-emerald-700" />
          {isHi ? 'मेरे उपकरण, वारंटी और मेंटेनेंस' : 'My Appliances, Warranties & Preventive Care'}
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          {isHi
            ? 'सक्रिय वारंटी देखें, पहले/बाद की फ़ोटो तुलना करें, 1-टैप वारंटी क्लेम करें और खुद से करने वाले मेंटेनेंस रिमाइंडर पाएं।'
            : 'Track active repair warranties, compare before/after photos, submit 1-tap warranty claims, and follow seasonal do-it-yourself upkeep reminders.'}
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {appliances.map((item) => {
          const latest = item.records[0]
          const completedWithWarranty = item.records.find((r) => r.receipt)
          const warrantyActive =
            completedWithWarranty?.receipt?.validUntil &&
            completedWithWarranty.receipt.validUntil >= todayIso
          const care = preventiveCareTip(item.applianceType, language)
          const showCareGuide = activeGuideKey === item.key

          return (
            <section
              key={item.key}
              className="flex flex-col justify-between space-y-4 rounded-2xl border border-ops-border bg-ops-surface p-5 shadow-sm"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {item.brand ? `${item.brand} ` : ''}
                      {item.applianceType}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {item.records.length} service record{item.records.length === 1 ? '' : 's'} • Last updated{' '}
                      {latest?.updatedAt ? new Date(latest.updatedAt).toLocaleDateString() : 'Recently'}
                    </p>
                  </div>
                  {completedWithWarranty ? (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                        warrantyActive
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                          : 'border-slate-300 bg-slate-100 text-slate-700'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {warrantyActive
                        ? `Warranty until ${completedWithWarranty.receipt.validUntil}`
                        : `Expired (${completedWithWarranty.receipt.validUntil})`}
                    </span>
                  ) : (
                    <span className="rounded-full border border-ops-border bg-ops-canvas px-2.5 py-1 text-[11px] font-medium text-slate-600">
                      {latest.status === 'RESOLVED_BY_DIY' ? 'Resolved by DIY' : 'Tracked appliance'}
                    </span>
                  )}
                </div>

                {completedWithWarranty && (
                  <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-bold text-emerald-900">
                        Receipt {completedWithWarranty.receipt.receiptNumber}
                      </span>
                      <span className="font-mono font-semibold text-slate-800">
                        {formatMoney(completedWithWarranty.receipt.totalAmount, currency)}
                      </span>
                    </div>
                    <p className="text-slate-700">{completedWithWarranty.receipt.workSummary}</p>
                    {completedWithWarranty.customerRating && (
                      <p className="flex items-center gap-1 font-medium text-amber-800">
                        <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                        Rated {completedWithWarranty.customerRating}/5
                        {completedWithWarranty.customerReview ? ` — "${completedWithWarranty.customerReview}"` : ''}
                      </p>
                    )}

                    {(completedWithWarranty.beforePhotoBase64 || completedWithWarranty.receipt.afterPhotoBase64) && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        {completedWithWarranty.beforePhotoBase64 && (
                          <div>
                            <span className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
                              Before
                            </span>
                            <img
                              src={`data:image/jpeg;base64,${completedWithWarranty.beforePhotoBase64}`}
                              alt="Before repair"
                              className="h-20 w-full rounded-lg border border-ops-border object-cover"
                            />
                          </div>
                        )}
                        {completedWithWarranty.receipt.afterPhotoBase64 && (
                          <div>
                            <span className="mb-1 block text-[10px] font-semibold uppercase text-emerald-800">
                              After
                            </span>
                            <img
                              src={`data:image/jpeg;base64,${completedWithWarranty.receipt.afterPhotoBase64}`}
                              alt="After repair"
                              className="h-20 w-full rounded-lg border border-emerald-300 object-cover"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onDownloadPdf?.(completedWithWarranty.id)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        Download PDF
                      </button>
                      {warrantyActive && (
                        <button
                          type="button"
                          onClick={() => onClaimWarranty?.(completedWithWarranty)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-50"
                        >
                          <Wrench className="h-3.5 w-3.5 text-amber-700" />
                          Claim Warranty (1-Tap)
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Preventive DIY Care Reminder */}
                <div className="rounded-xl border border-ops-border bg-ops-canvas p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CalendarClock className="h-4 w-4 text-ops-cyan" />
                      <div>
                        <p className="font-semibold text-slate-900">
                          Preventive Care: {care.title}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          Recommended every {care.intervalDays} days to avoid costly breakdowns
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveGuideKey(showCareGuide ? null : item.key)}
                      className="inline-flex items-center gap-1 rounded-lg border border-ops-cyan/40 bg-ops-surface px-2.5 py-1 text-[11px] font-semibold text-ops-cyan hover:bg-ops-cyan/10"
                    >
                      <Sparkles className="h-3 w-3" />
                      {showCareGuide ? 'Hide Guide' : 'DIY Upkeep Guide'}
                    </button>
                  </div>
                </div>

                {showCareGuide && (
                  <DiyVisualPlayer
                    applianceType={item.applianceType}
                    symptomDescription={care.symptom}
                    diyEligible
                    language={language}
                  />
                )}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
