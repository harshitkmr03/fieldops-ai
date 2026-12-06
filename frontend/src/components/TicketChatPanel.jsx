import { useCallback, useEffect, useState } from 'react'
import { MessageSquare, Send } from 'lucide-react'
import { api } from '../services/api'

const QUICK_NOTES = {
  CUSTOMER: ['Main gate bell # is working', 'Please call on arrival', 'Approved — please proceed'],
  TECHNICIAN: ['On my way, ~10 min out', 'Reached building gate', 'Need approval before replacing part'],
}

export default function TicketChatPanel({
  ticketId,
  viewerRole = 'CUSTOMER',
  refreshKey = 0,
  onNotify,
  readOnly = false,
}) {
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)

  const loadMessages = useCallback(async () => {
    if (!ticketId) return
    try {
      const list = await api.getTicketMessages(ticketId)
      setMessages(list)
    } catch {
      // Ignore transient load failures
    }
  }, [ticketId])

  useEffect(() => {
    let active = true
    if (!ticketId) return undefined
    api
      .getTicketMessages(ticketId)
      .then((list) => {
        if (active) setMessages(list)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [ticketId, refreshKey])

  const handleSend = async (e, overrideText = null) => {
    if (e) e.preventDefault()
    const msg = (overrideText ?? draft).trim()
    if (!msg || !ticketId) return
    setSending(true)
    try {
      const created = await api.postTicketMessage(ticketId, msg)
      setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]))
      if (!overrideText) setDraft('')
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setSending(false)
    }
  }

  const chips = QUICK_NOTES[viewerRole] || QUICK_NOTES.CUSTOMER

  return (
    <div className="space-y-3 rounded-xl border border-ops-border bg-ops-canvas p-3.5">
      <div className="flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
          <MessageSquare className="h-3.5 w-3.5 text-ops-cyan" />
          Coordination Notes &amp; Updates
        </h4>
        <button
          type="button"
          onClick={loadMessages}
          className="text-[11px] font-semibold text-ops-cyan hover:underline"
        >
          Refresh
        </button>
      </div>

      <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
        {messages.length === 0 ? (
          <p className="text-xs text-slate-500">
            No messages yet. Share gate instructions, arrival notes, or cost approvals here.
          </p>
        ) : (
          messages.map((m) => {
            const isMine = m.senderRole === viewerRole
            return (
              <div
                key={m.id}
                className={`rounded-lg px-3 py-2 text-xs ${
                  isMine
                    ? 'ml-6 border border-ops-cyan/30 bg-ops-cyan/10 text-slate-900'
                    : 'mr-6 border border-ops-border bg-ops-surface text-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                  <span className="font-semibold text-slate-700">
                    {m.senderName} ({m.senderRole === 'TECHNICIAN' ? 'Service Pro' : 'Homeowner'})
                  </span>
                  <span>{m.createdAt ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</span>
                </div>
                <p className="mt-0.5">{m.message}</p>
              </div>
            )
          })
        )}
      </div>

      {!readOnly && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {chips.map((c) => (
              <button
                key={c}
                type="button"
                disabled={sending}
                onClick={() => handleSend(null, c)}
                className="rounded-full border border-ops-border bg-ops-surface px-2.5 py-1 text-[10px] font-medium text-slate-700 hover:border-ops-cyan hover:text-ops-cyan disabled:opacity-50"
              >
                {c}
              </button>
            ))}
          </div>
          <form onSubmit={(e) => handleSend(e)} className="flex gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write a note (gate code, timing, part approval)..."
              className="min-w-0 flex-1 rounded-lg border border-ops-border bg-ops-surface px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-ops-cyan focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              aria-label="Send coordination note"
              className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-ops-cyan px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
