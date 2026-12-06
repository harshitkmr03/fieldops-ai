import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Loader2,
  Pause,
  Play,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { api } from '../services/api'
import { resolveDiyGuide } from '../utils/diyGuides'
import { LANGUAGES, UI_LABELS } from '../utils/languages'

const SCENE_BACKDROP = {
  'living-room': 'from-sky-50 via-slate-50 to-amber-50/60',
  laundry: 'from-cyan-50 via-slate-50 to-indigo-50/60',
  kitchen: 'from-emerald-50/70 via-slate-50 to-amber-50/50',
  utility: 'from-slate-100 via-slate-50 to-rose-50/40',
}

function SceneBackdrop({ scene }) {
  if (scene === 'living-room') {
    return (
      <g opacity="0.55">
        <rect x="0" y="168" width="420" height="42" fill="#E2E8F0" />
        <rect x="24" y="34" width="84" height="72" rx="6" fill="#E0F2FE" stroke="#BAE6FD" strokeWidth="2" />
        <line x1="66" y1="34" x2="66" y2="106" stroke="#BAE6FD" strokeWidth="2" />
        <line x1="24" y1="70" x2="108" y2="70" stroke="#BAE6FD" strokeWidth="2" />
        <rect x="30" y="136" width="90" height="36" rx="8" fill="#CBD5E1" />
      </g>
    )
  }
  if (scene === 'laundry') {
    return (
      <g opacity="0.6">
        <rect x="0" y="172" width="420" height="38" fill="#CBD5E1" />
        {[40, 100, 160, 220, 280, 340].map((x) => (
          <line key={x} x1={x} y1="172" x2={x - 16} y2="210" stroke="#94A3B8" strokeWidth="1" />
        ))}
        <rect x="32" y="42" width="66" height="46" rx="6" fill="#E2E8F0" stroke="#CBD5E1" />
      </g>
    )
  }
  if (scene === 'kitchen') {
    return (
      <g opacity="0.6">
        <rect x="0" y="170" width="420" height="40" fill="#D1FAE5" />
        <rect x="24" y="24" width="95" height="48" rx="6" fill="#E2E8F0" stroke="#CBD5E1" />
        <rect x="285" y="114" width="110" height="56" rx="6" fill="#E2E8F0" />
      </g>
    )
  }
  return (
    <g opacity="0.55">
      <rect x="0" y="172" width="420" height="38" fill="#E2E8F0" />
      <rect x="30" y="36" width="56" height="76" rx="6" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="2" />
    </g>
  )
}

function WallBreaker({ active }) {
  return (
    <g transform="translate(318, 38)">
      <rect
        x="0"
        y="0"
        width="54"
        height="72"
        rx="8"
        fill="#FFFFFF"
        stroke={active ? '#BE123C' : '#94A3B8'}
        strokeWidth={active ? '3' : '2'}
      />
      <rect x="15" y="16" width="24" height="32" rx="4" fill="#F1F5F9" stroke="#64748B" />
      <rect
        x="19"
        y={active ? '32' : '20'}
        width="16"
        height="12"
        rx="2"
        fill={active ? '#BE123C' : '#047857'}
      />
      <text x="27" y="63" textAnchor="middle" fontSize="9" fontWeight="700" fill="#334155">
        {active ? 'MCB OFF' : 'MCB'}
      </text>
      {active && (
        <circle cx="27" cy="36" r="26" fill="none" stroke="#BE123C" strokeWidth="2" strokeDasharray="4 4">
          <animate attributeName="r" values="20;29;20" dur="1.4s" repeatCount="indefinite" />
        </circle>
      )}
    </g>
  )
}

function DiagramStage({ guide, step }) {
  const vk = step?.visualKey || 'power-off'
  const kind = guide.applianceKind

  return (
    <svg
      viewBox="0 0 420 210"
      role="img"
      aria-label={`${guide.title} — ${step?.cue || ''}`}
      className="h-auto w-full select-none"
    >
      <SceneBackdrop scene={guide.scene} />
      <WallBreaker active={vk === 'power-off'} />

      {kind === 'ac' && (
        <g transform="translate(88, 30)">
          {/* AC indoor body */}
          <rect x="0" y="0" width="196" height="76" rx="12" fill="#FFFFFF" stroke="#334155" strokeWidth="2.5" />
          <line x1="16" y1="60" x2="180" y2="60" stroke="#64748B" strokeWidth="3" strokeLinecap="round" />
          {/* Front cover lifts on open-cover / rinse-dry */}
          <rect
            x="10"
            y={vk === 'open-cover' ? '-10' : '8'}
            width="176"
            height="36"
            rx="6"
            fill="#F8FAFC"
            stroke={vk === 'open-cover' ? '#087F9B' : '#94A3B8'}
            strokeWidth={vk === 'open-cover' ? '2.5' : '1.5'}
          />
          {/* Mesh filter sliding down & rinsing */}
          <g transform={`translate(24, ${vk === 'open-cover' ? '44' : vk === 'rinse-dry' ? '92' : '16'})`}>
            <rect
              x="0"
              y="0"
              width="148"
              height="34"
              rx="4"
              fill={vk === 'rinse-dry' ? '#E0F2FE' : '#E2E8F0'}
              stroke={vk === 'open-cover' || vk === 'rinse-dry' ? '#087F9B' : '#94A3B8'}
              strokeWidth="2"
            />
            {[24, 48, 72, 96, 120].map((lx) => (
              <line key={lx} x1={lx} y1="4" x2={lx} y2="30" stroke="#64748B" strokeWidth="1" strokeDasharray="3 2" />
            ))}
            {vk === 'rinse-dry' && (
              <g fill="#0284C7">
                <circle cx="38" cy="-8" r="3">
                  <animate attributeName="cy" values="-10;8;-10" dur="1s" repeatCount="indefinite" />
                </circle>
                <circle cx="74" cy="-6" r="3">
                  <animate attributeName="cy" values="-12;10;-12" dur="1.2s" repeatCount="indefinite" />
                </circle>
                <circle cx="110" cy="-9" r="3">
                  <animate attributeName="cy" values="-10;8;-10" dur="0.9s" repeatCount="indefinite" />
                </circle>
              </g>
            )}
          </g>
          {/* Cool airflow / drain / outdoor clearance visual cues */}
          {vk === 'reinstall' && (
            <g stroke="#087F9B" strokeWidth="2.5" strokeLinecap="round" fill="none">
              <path d="M52 78 Q52 102 44 122">
                <animate attributeName="opacity" values="0.3;1;0.3" dur="1.2s" repeatCount="indefinite" />
              </path>
              <path d="M98 78 Q98 102 98 126">
                <animate attributeName="opacity" values="0.3;1;0.3" dur="1.2s" begin="0.2s" repeatCount="indefinite" />
              </path>
              <path d="M144 78 Q144 102 152 122">
                <animate attributeName="opacity" values="0.3;1;0.3" dur="1.2s" begin="0.4s" repeatCount="indefinite" />
              </path>
            </g>
          )}
          {vk === 'drain-pipe' && (
            <g>
              <path d="M174 72 Q196 92 184 124" fill="none" stroke="#087F9B" strokeWidth="5" strokeLinecap="round" />
              <circle cx="184" cy="134" r="4" fill="#0284C7">
                <animate attributeName="cy" values="128;144;128" dur="1.1s" repeatCount="indefinite" />
              </circle>
            </g>
          )}
          {vk === 'rear-clearance' && (
            <g transform="translate(10, 88)">
              <rect x="0" y="0" width="96" height="58" rx="6" fill="#F8FAFC" stroke="#087F9B" strokeWidth="2" />
              <circle cx="38" cy="29" r="18" fill="#E0F2FE" stroke="#087F9B" strokeWidth="2" />
              <path d="M108 14 L126 14 M108 29 L128 29 M108 44 L126 44" stroke="#047857" strokeWidth="2.5" strokeLinecap="round" />
            </g>
          )}
        </g>
      )}

      {kind === 'washer' && (
        <g transform="translate(116, 28)">
          {/* Washer cabinet */}
          <rect x="0" y="0" width="140" height="154" rx="12" fill="#FFFFFF" stroke="#334155" strokeWidth="2.5" />
          <rect x="12" y="10" width="116" height="22" rx="4" fill="#F1F5F9" stroke="#CBD5E1" />
          <circle cx="108" cy="21" r="6" fill="#087F9B" />
          {/* Drum window */}
          <circle
            cx="70"
            cy="78"
            r="36"
            fill={vk === 'balance-drum' ? '#E0F2FE' : '#F8FAFC'}
            stroke={vk === 'balance-drum' ? '#087F9B' : '#475569'}
            strokeWidth="3"
          />
          <circle cx="70" cy="78" r="24" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="1.5" />
          {vk === 'balance-drum' && (
            <g>
              <circle cx="62" cy="74" r="7" fill="#087F9B" opacity="0.7" />
              <circle cx="78" cy="82" r="7" fill="#4F46E5" opacity="0.7" />
            </g>
          )}
          {/* Bottom-front coin-trap flap & cap */}
          <rect
            x="88"
            y="122"
            width="36"
            height="22"
            rx="4"
            fill={vk === 'open-flap' || vk === 'clean-trap' ? '#FEF3C7' : '#F1F5F9'}
            stroke={vk === 'open-flap' || vk === 'clean-trap' ? '#D97706' : '#64748B'}
            strokeWidth={vk === 'open-flap' || vk === 'clean-trap' ? '2.5' : '1.5'}
          />
          {(vk === 'open-flap' || vk === 'clean-trap') && (
            <g>
              {/* Shallow bowl catching water */}
              <path d="M84 156 Q106 168 128 156 Z" fill="#087F9B" opacity="0.85" />
              {vk === 'clean-trap' && (
                <circle cx="106" cy="133" r="7" fill="#FFFFFF" stroke="#087F9B" strokeWidth="2.5">
                  <animate attributeName="r" values="6;9;6" dur="1.1s" repeatCount="indefinite" />
                </circle>
              )}
            </g>
          )}
          {/* Leveling feet highlight */}
          {vk === 'level-feet' && (
            <g fill="#047857">
              <rect x="8" y="152" width="18" height="8" rx="2" />
              <rect x="114" y="152" width="18" height="8" rx="2" />
            </g>
          )}
          {vk === 'drain-pipe' && (
            <path d="M140 124 Q166 124 166 94 Q166 72 184 72" fill="none" stroke="#087F9B" strokeWidth="5" strokeLinecap="round" />
          )}
        </g>
      )}

      {kind === 'fridge' && (
        <g transform="translate(128, 22)">
          <rect x="0" y="0" width="122" height="162" rx="10" fill="#FFFFFF" stroke="#334155" strokeWidth="2.5" />
          <line x1="0" y1="54" x2="122" y2="54" stroke="#334155" strokeWidth="2.5" />
          {/* Door gasket highlight */}
          <rect
            x="4"
            y="58"
            width="114"
            height="100"
            rx="6"
            fill="none"
            stroke={vk === 'gasket-seal' ? '#047857' : '#CBD5E1'}
            strokeWidth={vk === 'gasket-seal' ? '3.5' : '1.5'}
            strokeDasharray={vk === 'gasket-seal' ? '6 3' : undefined}
          />
          {/* Dial & air vents */}
          <circle
            cx="94"
            cy="84"
            r="11"
            fill={vk === 'dial-check' ? '#E0F2FE' : '#F1F5F9'}
            stroke={vk === 'dial-check' ? '#087F9B' : '#64748B'}
            strokeWidth="2"
          />
          {vk === 'air-vents' && (
            <g stroke="#087F9B" strokeWidth="2.5" strokeLinecap="round">
              <line x1="24" y1="76" x2="64" y2="76" />
              <line x1="24" y1="92" x2="64" y2="92" />
              <line x1="24" y1="108" x2="64" y2="108" />
            </g>
          )}
          {vk === 'rear-clearance' && (
            <g stroke="#047857" strokeWidth="2.5" strokeLinecap="round">
              <line x1="-22" y1="40" x2="-6" y2="40" />
              <line x1="-22" y1="80" x2="-6" y2="80" />
              <line x1="-22" y1="120" x2="-6" y2="120" />
            </g>
          )}
        </g>
      )}

      {(kind === 'generic' || kind === 'warning') && (
        <g transform="translate(116, 40)">
          <rect
            x="0"
            y="0"
            width="148"
            height="122"
            rx="14"
            fill="#FFFFFF"
            stroke={kind === 'warning' ? '#BE123C' : '#334155'}
            strokeWidth="2.5"
          />
          <circle
            cx="74"
            cy="58"
            r="26"
            fill={kind === 'warning' ? '#FFE4E6' : '#E0F2FE'}
            stroke={kind === 'warning' ? '#BE123C' : '#087F9B'}
            strokeWidth="2.5"
          />
          {kind === 'warning' ? (
            <text x="74" y="67" textAnchor="middle" fontSize="26" fontWeight="800" fill="#BE123C">
              !
            </text>
          ) : (
            <path d="M62 58 L71 67 L88 48" fill="none" stroke="#087F9B" strokeWidth="3.5" strokeLinecap="round" />
          )}
          <rect x="34" y="96" width="80" height="12" rx="6" fill="#E2E8F0" />
        </g>
      )}
    </svg>
  )
}

/**
 * Watch & Listen First DIY player:
 * Animates the appliance diagram step-by-step and speaks each step aloud
 * in the user's selected language (with clean timer fallback when muted).
 */
function pickFallbackVoiceAndText(voices, voiceLang, step) {
  const byLang = step?.speechByLang || {}
  const findVoice = (prefixes) => {
    for (const prefix of prefixes) {
      const exact = voices.find((v) => v.lang?.toLowerCase() === prefix.toLowerCase())
      if (exact) return exact
      const partial = voices.find((v) => v.lang?.toLowerCase().startsWith(prefix.toLowerCase()))
      if (partial) return partial
    }
    return null
  }

  const desiredTag = voiceLang === 'hi' ? 'hi-IN' : 'en-IN'
  const shortTag = desiredTag.split('-')[0]
  const matched = findVoice([desiredTag, shortTag])
  if (matched) {
    return {
      voice: matched,
      lang: matched.lang,
      text: byLang[voiceLang] || step.speech,
    }
  }
  const fallback = findVoice(['en-in', 'en-gb', 'en-us', 'en']) || voices[0] || null
  return {
    voice: fallback,
    lang: fallback?.lang || 'en-IN',
    text: byLang.en || step.speech,
  }
}

function DiyVisualPlayerInner({
  guide,
  diyEligible = true,
  language = 'en',
  checkedSteps = {},
  onToggleStep,
}) {
  const [stepIdx, setStepIdx] = useState(0)
  const [unlockedStage, setUnlockedStage] = useState(1)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [voiceLang, setVoiceLang] = useState(() => (language === 'hi' ? 'hi' : 'en'))
  const [voices, setVoices] = useState(() =>
    typeof window !== 'undefined' && 'speechSynthesis' in window
      ? window.speechSynthesis.getVoices()
      : []
  )
  const [voiceNote, setVoiceNote] = useState('')
  const [loadingAudio, setLoadingAudio] = useState(false)
  const [speakingNow, setSpeakingNow] = useState(false)
  const [demoCompleted, setDemoCompleted] = useState(false)
  const [showTextSteps, setShowTextSteps] = useState(false)
  const timerRef = useRef(null)
  const audioRef = useRef(null)
  const reqIdRef = useRef(0)

  const labels = UI_LABELS[language] || UI_LABELS.en
  const stage1Steps = useMemo(() => guide.steps.filter((s) => (s.stage || 1) === 1), [guide.steps])
  const stage2Steps = useMemo(() => guide.steps.filter((s) => s.stage === 2), [guide.steps])
  const hasStage2 = stage2Steps.length > 0
  const visibleSteps = useMemo(
    () => (unlockedStage >= 2 || !hasStage2 ? guide.steps : stage1Steps),
    [unlockedStage, hasStage2, guide.steps, stage1Steps]
  )
  const safeIdx = Math.min(stepIdx, Math.max(0, visibleSteps.length - 1))
  const currentStep = visibleSteps[safeIdx]

  const getAudioElement = useCallback(() => {
    if (!audioRef.current && typeof Audio === 'function') {
      const el = new Audio()
      el.preload = 'auto'
      audioRef.current = el
    }
    return audioRef.current
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined
    const synth = window.speechSynthesis
    const refreshVoices = () => {
      const list = synth.getVoices()
      if (list.length > 0) setVoices(list)
    }
    refreshVoices()
    synth.addEventListener?.('voiceschanged', refreshVoices)
    return () => {
      synth.removeEventListener?.('voiceschanged', refreshVoices)
    }
  }, [])

  // Prefetch natural TTS MP3s for every step so Watch & Listen transitions seamlessly
  useEffect(() => {
    if (muted || !guide?.steps?.length) return undefined
    let cancelled = false
    ;(async () => {
      for (const stepObj of guide.steps) {
        if (cancelled) break
        const spokenText = stepObj?.speechByLang?.[voiceLang] || stepObj?.speech
        if (spokenText) {
          await api.synthesizeSpeech(spokenText, voiceLang)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [guide, voiceLang, muted])

  const stopAudioOnly = useCallback(() => {
    reqIdRef.current += 1
    setLoadingAudio(false)
    setSpeakingNow(false)
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (audioRef.current) {
      audioRef.current.onplay = null
      audioRef.current.onended = null
      audioRef.current.onerror = null
      audioRef.current.pause()
      audioRef.current.currentTime = 0
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  }, [])

  const stopPlayback = useCallback(() => {
    setPlaying(false)
    stopAudioOnly()
  }, [stopAudioOnly])

  useEffect(() => {
    return () => {
      stopAudioOnly()
    }
  }, [stopAudioOnly])

  const speakUtterance = useCallback(
    async (stepObj, onFinish) => {
      stopAudioOnly()
      const myReqId = reqIdRef.current

      if (muted || !stepObj) {
        if (onFinish) {
          timerRef.current = setTimeout(onFinish, 3200)
        }
        return
      }

      const spokenText = stepObj.speechByLang?.[voiceLang] || stepObj.speech
      setLoadingAudio(true)
      setVoiceNote('')

      // 1. Primary: real natural Indian neural voice MP3 from backend TTS
      const audioUrl = await api.synthesizeSpeech(spokenText, voiceLang)
      if (reqIdRef.current !== myReqId) return
      setLoadingAudio(false)

      const audio = getAudioElement()
      if (audioUrl && audio) {
        try {
          audio.pause()
          audio.src = audioUrl
          audio.currentTime = 0
          audio.muted = false
          audio.onplay = () => {
            if (reqIdRef.current === myReqId) {
              setSpeakingNow(true)
              setVoiceNote('')
            }
          }
          audio.onended = () => {
            if (reqIdRef.current === myReqId) {
              setSpeakingNow(false)
              if (onFinish) {
                timerRef.current = setTimeout(onFinish, 450)
              }
            }
          }
          audio.onerror = () => {
            if (reqIdRef.current === myReqId) {
              setSpeakingNow(false)
              if (onFinish) {
                timerRef.current = setTimeout(onFinish, 3200)
              }
            }
          }
          await audio.play()
          return
        } catch {
          // Fall through to browser speechSynthesis if audio.play() is blocked
        }
      }

      // 2. Fallback: browser speechSynthesis if backend TTS is offline
      if (
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        typeof window.SpeechSynthesisUtterance === 'function'
      ) {
        const synth = window.speechSynthesis
        const availableVoices = voices.length > 0 ? voices : synth.getVoices()
        const { voice, lang, text } = pickFallbackVoiceAndText(availableVoices, voiceLang, stepObj)
        if (synth.paused) synth.resume()

        const utterance = new window.SpeechSynthesisUtterance(text)
        if (voice) utterance.voice = voice
        utterance.lang = lang
        utterance.rate = 0.96
        utterance.onstart = () => {
          if (reqIdRef.current === myReqId) setSpeakingNow(true)
        }
        utterance.onend = () => {
          if (reqIdRef.current === myReqId) {
            setSpeakingNow(false)
            if (onFinish) timerRef.current = setTimeout(onFinish, 500)
          }
        }
        utterance.onerror = () => {
          if (reqIdRef.current === myReqId) {
            setSpeakingNow(false)
            setVoiceNote('Voice playback requires audio permission or AI service connection.')
            if (onFinish) timerRef.current = setTimeout(onFinish, 3200)
          }
        }
        synth.speak(utterance)
        return
      }

      if (onFinish) {
        timerRef.current = setTimeout(onFinish, 3200)
      }
    },
    [muted, voiceLang, voices, stopAudioOnly, getAudioElement]
  )

  useEffect(() => {
    if (!playing || !currentStep) return undefined

    const advance = () => {
      if (safeIdx < visibleSteps.length - 1) {
        setStepIdx((i) => i + 1)
      } else {
        setPlaying(false)
        setSpeakingNow(false)
        setDemoCompleted(true)
      }
    }

    const startTimer = setTimeout(() => {
      speakUtterance(currentStep, advance)
    }, 40)

    return () => {
      clearTimeout(startTimer)
      stopAudioOnly()
    }
  }, [playing, safeIdx, currentStep, visibleSteps.length, speakUtterance, stopAudioOnly])

  const handleWatchAndListen = () => {
    if (playing) {
      stopPlayback()
      return
    }
    getAudioElement()
    setDemoCompleted(false)
    if (safeIdx >= visibleSteps.length - 1) setStepIdx(0)
    setPlaying(true)
  }

  const handleSpeakCurrentStep = () => {
    getAudioElement()
    setDemoCompleted(false)
    setPlaying(false)
    speakUtterance(currentStep, null)
  }

  const handleUnlockStage2 = (autoPlayNext = false) => {
    stopPlayback()
    getAudioElement()
    setUnlockedStage(2)
    setDemoCompleted(false)
    setStepIdx(stage1Steps.length)
    if (autoPlayNext) {
      setPlaying(true)
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-ops-cyan/30 bg-ops-surface p-3.5 shadow-sm">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wide text-ops-cyan">
              {labels.interactiveGuideLabel}
            </span>
            {diyEligible ? (
              hasStage2 ? (
                <span className="rounded-full border border-ops-cyan/30 bg-ops-cyan/10 px-2 py-0.5 text-[10px] font-semibold text-ops-cyan">
                  {unlockedStage >= 2 ? labels.stage2Label : labels.stage1Label}
                </span>
              ) : (
                <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                  {visibleSteps.length}
                  {labels.quickFixSuffix}
                </span>
              )
            ) : (
              <span className="rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-800">
                {labels.safetyStopBadge}
              </span>
            )}
          </div>
          <h4 className="text-sm font-bold text-slate-900">{guide.title}</h4>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex min-h-9 items-center gap-1 rounded-lg border border-ops-border bg-ops-canvas px-2 py-1 text-[11px] font-semibold text-slate-700">
            <label htmlFor={`voice-lang-${guide.guideId}`} className="text-slate-600">
              {labels.audioLabel || 'Voice:'}
            </label>
            <select
              id={`voice-lang-${guide.guideId}`}
              value={voiceLang}
              onChange={(e) => setVoiceLang(e.target.value)}
              className="bg-transparent font-semibold text-ops-cyan focus:outline-none"
            >
              {Object.values(LANGUAGES).map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={handleSpeakCurrentStep}
            disabled={loadingAudio}
            title="Speak current step"
            className={`flex min-h-9 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
              speakingNow
                ? 'border-ops-cyan bg-ops-cyan/15 text-ops-cyan'
                : 'border-ops-border bg-ops-canvas text-slate-700 hover:bg-ops-elevated'
            }`}
          >
            {loadingAudio ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-ops-cyan" />
            ) : (
              <Volume2 className={`h-3.5 w-3.5 ${speakingNow ? 'animate-pulse text-ops-cyan' : 'text-ops-cyan'}`} />
            )}
            {loadingAudio
              ? labels.loadingAudioLabel
              : speakingNow
                ? labels.speakingLabel
                : labels.speakStep}
          </button>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute voice narration' : 'Mute voice narration'}
            className="flex min-h-9 items-center gap-1 rounded-lg border border-ops-border bg-ops-canvas px-2 py-1 text-xs font-medium text-slate-700 hover:bg-ops-elevated"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5 text-slate-500" /> : <Volume2 className="h-3.5 w-3.5 text-emerald-700" />}
            {muted ? labels.audioMutedLabel : labels.audioOnLabel}
          </button>
          <button
            type="button"
            onClick={handleWatchAndListen}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition ${
              playing ? 'bg-slate-800 hover:bg-slate-900' : 'bg-ops-cyan hover:opacity-90'
            }`}
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? labels.pauseDemo : demoCompleted ? labels.replayDemoLabel : labels.watchListen}
          </button>
        </div>
      </div>

      {/* Animated Diagram Stage with Contextual Background */}
      <div
        className={`relative overflow-hidden rounded-xl border border-ops-border bg-gradient-to-b ${
          SCENE_BACKDROP[guide.scene] || SCENE_BACKDROP.utility
        }`}
      >
        <DiagramStage guide={guide} step={currentStep} />

        {/* Subtitle Cue Bar */}
        <div className="flex items-center justify-between gap-2 border-t border-ops-border/70 bg-slate-900/90 px-3.5 py-2 text-xs text-white">
          <span className="font-semibold">{currentStep?.cue}</span>
          <span className="shrink-0 font-mono text-[11px] text-slate-300">
            {safeIdx + 1} / {visibleSteps.length}
          </span>
        </div>
      </div>

      {demoCompleted && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            {visibleSteps.length} {labels.demoFinishedLabel}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            {hasStage2 && unlockedStage === 1 && (
              <button
                type="button"
                onClick={() => handleUnlockStage2(true)}
                className="inline-flex items-center gap-1 rounded-md bg-ops-cyan px-2.5 py-1 font-bold text-white hover:opacity-90"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {labels.tryDeeperBtn} (+{stage2Steps.length})
              </button>
            )}
            <button
              type="button"
              onClick={handleWatchAndListen}
              className="font-bold text-emerald-800 underline hover:text-emerald-950"
            >
              {labels.replayStep1Label}
            </button>
          </div>
        </div>
      )}

      {hasStage2 && unlockedStage === 1 && !demoCompleted && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ops-cyan/30 bg-ops-canvas px-3 py-2 text-xs">
          <span className="text-slate-700">{labels.stage2Prompt}</span>
          <button
            type="button"
            onClick={() => handleUnlockStage2(false)}
            className="inline-flex items-center gap-1 font-bold text-ops-cyan hover:underline"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {labels.tryDeeperBtn} (+{stage2Steps.length})
          </button>
        </div>
      )}

      {guide.safetyBoundaryNote && (unlockedStage >= 2 || !hasStage2 || !diyEligible) && (demoCompleted || !diyEligible || safeIdx === visibleSteps.length - 1) && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div>
            <strong className="block text-[11px] uppercase tracking-wide text-amber-900">
              {labels.safetyLimitLabel}
            </strong>
            <p className="mt-0.5 leading-relaxed">{guide.safetyBoundaryNote}</p>
          </div>
        </div>
      )}

      {voiceNote && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900">
          {voiceNote}
        </p>
      )}

      {/* Step Controls & Progress Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={safeIdx === 0}
            onClick={() => {
              stopPlayback()
              setDemoCompleted(false)
              setStepIdx((i) => Math.max(0, i - 1))
            }}
            aria-label="Previous step"
            className="flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-ops-border bg-ops-canvas text-slate-700 hover:bg-ops-elevated disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          {visibleSteps.map((s, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                stopPlayback()
                setDemoCompleted(false)
                setStepIdx(idx)
              }}
              aria-label={`Jump to step ${idx + 1}`}
              className={`h-8 min-w-8 rounded-lg px-2 font-mono text-xs font-bold transition ${
                idx === safeIdx
                  ? 'bg-ops-cyan text-white'
                  : s.stage === 2
                    ? 'border border-ops-cyan/40 bg-ops-cyan/5 text-ops-cyan hover:border-ops-cyan'
                    : 'border border-ops-border bg-ops-canvas text-slate-600 hover:border-ops-cyan/50'
              }`}
            >
              {idx + 1}
            </button>
          ))}
          <button
            type="button"
            disabled={safeIdx >= visibleSteps.length - 1}
            onClick={() => {
              stopPlayback()
              setDemoCompleted(false)
              setStepIdx((i) => Math.min(visibleSteps.length - 1, i + 1))
            }}
            aria-label="Next step"
            className="flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-ops-border bg-ops-canvas text-slate-700 hover:bg-ops-elevated disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTextSteps((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            {showTextSteps ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {showTextSteps ? labels.hideDetails : labels.readDetails}
          </button>
          {guide.videoSearchQuery && (
            <a
              href={`https://www.youtube.com/results?search_query=${encodeURIComponent(guide.videoSearchQuery)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-ops-cyan hover:underline"
            >
              {labels.searchVideo}
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>

      {/* Collapsible Full Text Steps Checklist */}
      {showTextSteps && (
        <div className="space-y-1.5 rounded-xl border border-ops-border bg-ops-canvas p-3">
          {visibleSteps.map((s, idx) => (
            <label
              key={idx}
              className="flex cursor-pointer items-start gap-2 rounded-lg bg-ops-surface px-2.5 py-2 text-xs text-slate-800"
            >
              {onToggleStep ? (
                <input
                  type="checkbox"
                  checked={Boolean(checkedSteps[idx])}
                  onChange={(e) => onToggleStep(idx, e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-emerald-700"
                />
              ) : (
                <span className="font-mono font-bold text-ops-cyan">{idx + 1}.</span>
              )}
              <span className={checkedSteps[idx] ? 'line-through text-slate-500' : ''}>{s.speech}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  )
}

export default function DiyVisualPlayer({
  applianceType,
  symptomDescription,
  diyEligible = true,
  customSteps = [],
  language = 'en',
  checkedSteps = {},
  onToggleStep,
}) {
  const guide = useMemo(
    () =>
      resolveDiyGuide({
        applianceType,
        symptomDescription,
        diyEligible,
        customSteps,
        language,
      }),
    [applianceType, symptomDescription, diyEligible, customSteps, language]
  )

  return (
    <DiyVisualPlayerInner
      key={`${guide.guideId}-${guide.steps.length}-${language}`}
      guide={guide}
      diyEligible={diyEligible}
      language={language}
      checkedSteps={checkedSteps}
      onToggleStep={onToggleStep}
    />
  )
}
