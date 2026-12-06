import assert from 'node:assert/strict'
import test from 'node:test'
import { CURRENCIES, convertFromInr, formatMoney } from '../src/utils/currency.js'
import { resolveDiyGuide } from '../src/utils/diyGuides.js'
import { getApplianceLabel, getScenariosForAppliance, LANGUAGES, UI_LABELS } from '../src/utils/languages.js'

test('languages.js provides matching English and Hindi UI label keys', () => {
  assert.ok(LANGUAGES.en && LANGUAGES.hi)
  const enKeys = Object.keys(UI_LABELS.en).sort()
  const hiKeys = Object.keys(UI_LABELS.hi).sort()
  assert.deepEqual(hiKeys, enKeys)

  for (const key of enKeys) {
    assert.ok(UI_LABELS.en[key].length > 0, `Missing en label for ${key}`)
    assert.ok(UI_LABELS.hi[key].length > 0, `Missing hi label for ${key}`)
  }

  assert.equal(getApplianceLabel('Split AC', 'hi'), 'स्प्लिट AC')
  assert.ok(getScenariosForAppliance('Washing Machine', 'hi').length >= 3)
})

test('currency.js converts and formats supported currencies accurately', () => {
  assert.deepEqual(Object.keys(CURRENCIES), ['INR', 'USD', 'EUR', 'GBP'])
  assert.equal(formatMoney(299, 'INR'), '₹299')
  assert.equal(convertFromInr(840, 'USD'), 10)
  assert.equal(formatMoney(840, 'USD'), '$10.00')
  assert.equal(formatMoney('not-a-number', 'USD'), '$0.00')
})

test('diyGuides.js routes unsafe symptoms to safety scene and matches washer OE work steps', () => {
  const unsafe = resolveDiyGuide({
    applianceType: 'Split AC',
    symptomDescription: 'Sparking near MCB switch',
    diyEligible: false,
    language: 'en',
  })
  assert.equal(unsafe.guideId, 'PRO_SAFETY_SCENE')
  assert.equal(unsafe.safetyBoundaryNote.length > 0, true)

  const washer = resolveDiyGuide({
    applianceType: 'Washing Machine',
    symptomDescription: 'OE drain error in Hindi: पानी बाहर नहीं निकल रहा',
    diyEligible: true,
    language: 'hi',
  })
  assert.equal(washer.guideId, 'WASHER_OE_DRAIN')
  assert.ok(washer.steps.some((s) => s.stage === 1))
  assert.ok(washer.steps.some((s) => s.stage === 2))

  // Verify word-boundary fix: "Washing Machine" without AC keywords must NOT match AC guide
  const washerCustom = resolveDiyGuide({
    applianceType: 'Washing Machine',
    symptomDescription: 'Door latch clicks loudly',
    diyEligible: true,
    customSteps: ['Unplug machine', 'Inspect latch catch', 'Test spin cycle', 'Call pro if broken'],
    language: 'en',
  })
  assert.equal(washerCustom.guideId, 'UNIVERSAL_SAFE_CHECK')
  assert.equal(washerCustom.steps.length, 4)
})
