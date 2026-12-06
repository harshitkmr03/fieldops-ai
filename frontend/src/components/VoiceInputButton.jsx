import { useEffect, useRef, useState } from 'react'
import { Mic, MicOff } from 'lucide-react'
import { LANGUAGES, UI_LABELS } from '../utils/languages'

/**
 * Client-side Speech-to-Text button using Web Speech API (zero server storage).
 */
export default function VoiceInputButton({ language = 'en', onTranscript, onStatusNote }) {
  const [listening, setListening] = useState(false)
  const recognitionRef = useRef(null)

  const labels = UI_LABELS[language] || UI_LABELS.en
  const speechLang = LANGUAGES[language]?.speechLang || 'en-IN'

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop()
      } catch {
        // Ignore cleanup errors
      }
    }
  }, [])

  const toggleMic = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRec) {
      onStatusNote?.('Voice input works in Chrome, Edge, or Android browsers. You can tap a scenario or type below.')
      return
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop()
      setListening(false)
      return
    }

    try {
      const recognition = new SpeechRec()
      recognition.lang = speechLang
      recognition.interimResults = false
      recognition.maxAlternatives = 1

      recognition.onresult = (event) => {
        const transcript = Array.from(event.results)
          .map((r) => r[0]?.transcript || '')
          .join(' ')
          .trim()
        if (transcript) {
          onTranscript?.(transcript)
          onStatusNote?.('')
        }
      }

      recognition.onerror = (event) => {
        setListening(false)
        if (event.error === 'not-allowed') {
          onStatusNote?.('Microphone permission was blocked. Enable mic access or tap a scenario chip.')
        } else if (event.error !== 'no-speech') {
          onStatusNote?.('Could not hear clearly. Try again or tap a scenario chip.')
        }
      }

      recognition.onend = () => {
        setListening(false)
      }

      recognitionRef.current = recognition
      setListening(true)
      onStatusNote?.('')
      recognition.start()
    } catch {
      setListening(false)
      onStatusNote?.('Microphone could not be started on this device.')
    }
  }

  return (
    <button
      type="button"
      onClick={toggleMic}
      aria-pressed={listening}
      className={`inline-flex min-h-10 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
        listening
          ? 'border-rose-400 bg-rose-50 text-rose-800 ring-2 ring-rose-300'
          : 'border-ops-cyan/40 bg-ops-cyan/10 text-ops-cyan hover:bg-ops-cyan/20'
      }`}
    >
      {listening ? (
        <>
          <MicOff className="h-4 w-4 animate-pulse" />
          {labels.listening}
        </>
      ) : (
        <>
          <Mic className="h-4 w-4" />
          {labels.speakBtn}
        </>
      )}
    </button>
  )
}
