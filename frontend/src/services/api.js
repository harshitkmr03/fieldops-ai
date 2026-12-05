/**
 * Centralized API & SSE Telemetry Client for FieldOps AI.
 *
 * Why centralize fetch + JWT headers + EventSource?
 *   Every component gets uniform 401/403/409 error messages, zero duplicated base URL
 *   logic between local Vite proxy and Vercel production, and clean SSE teardown.
 */

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
const TOKEN_STORAGE_KEY = 'fieldops_jwt'
const USER_STORAGE_KEY = 'fieldops_user'

// Lightweight pub/sub bus streaming real REST latency & SSE events to the Dev Trace Drawer
const traceListeners = new Set()

export function subscribeTelemetryTrace(listener) {
  traceListeners.add(listener)
  return () => traceListeners.delete(listener)
}

function emitTrace(entry) {
  const enriched = {
    id: `${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
    timestamp: new Date().toLocaleTimeString(),
    ...entry,
  }
  traceListeners.forEach((fn) => fn(enriched))
}

export function getStoredSession() {
  try {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    const userRaw = localStorage.getItem(USER_STORAGE_KEY)
    if (!token || !userRaw) return null
    return { token, user: JSON.parse(userRaw) }
  } catch {
    return null
  }
}

export function saveSession(authResponse) {
  localStorage.setItem(TOKEN_STORAGE_KEY, authResponse.token)
  const user = {
    userId: authResponse.userId,
    fullName: authResponse.fullName,
    email: authResponse.email,
    role: authResponse.role,
    technicianId: authResponse.technicianId,
  }
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
  return { token: authResponse.token, user }
}

export function clearSession() {
  localStorage.removeItem(TOKEN_STORAGE_KEY)
  localStorage.removeItem(USER_STORAGE_KEY)
}

async function request(path, options = {}) {
  const session = getStoredSession()
  const headers = new Headers(options.headers || {})

  if (session?.token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${session.token}`)
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const method = (options.method || 'GET').toUpperCase()
  const startedAt = performance.now()
  let res
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    })
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error('Unable to connect to FieldOps. Check your connection and try again.')
    }
    throw error
  }
  const durationMs = Math.round(performance.now() - startedAt)

  emitTrace({
    channel: 'REST',
    label: `${method} ${path}`,
    status: res.status,
    durationMs,
    detail: res.ok ? 'OK' : `HTTP ${res.status}`,
  })

  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const errBody = await res.json()
      message = errBody.message || errBody.detail || errBody.error || message
    } catch {
      // Fallback to status text when non-JSON error arrives
    }
    const err = new Error(message)
    err.status = res.status
    throw err
  }

  if (res.status === 204) return null
  return res.json()
}

export const api = {
  health: () => request('/api/health'),

  demoLogin: (role) =>
    request('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role }),
    }),

  login: (email, password) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (payload) =>
    request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createTicket: (payload) =>
    request('/api/tickets', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  diagnoseTicket: (ticketId, payload = {}) =>
    request(`/api/tickets/${ticketId}/diagnose`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  resolveTicketByDiy: (ticketId) =>
    request(`/api/tickets/${ticketId}/resolve-diy`, {
      method: 'POST',
    }),

  getMyTickets: () => request('/api/tickets/my'),

  getTicket: (ticketId) => request(`/api/tickets/${ticketId}`),

  getNearbyTechnicians: (lat, lng, radiusKm = 15, specialty = '') => {
    const params = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
      radiusKm: String(radiusKm),
    })
    if (specialty) params.set('specialty', specialty)
    return request(`/api/technicians/nearby?${params.toString()}`)
  },

  getOpenDispatchTickets: () => request('/api/dispatch/open'),

  claimTicket: (ticketId) =>
    request(`/api/dispatch/tickets/${ticketId}/claim`, { method: 'POST' }),

  selectTechnician: (ticketId, technicianId) =>
    request(`/api/tickets/${ticketId}/select-technician`, {
      method: 'POST',
      body: JSON.stringify({ technicianId }),
    }),

  updateTechnicianLocation: (ticketId, lat, lng) =>
    request(`/api/dispatch/tickets/${ticketId}/location`, {
      method: 'POST',
      body: JSON.stringify({ lat, lng }),
    }),

  completeTicket: (ticketId, payload) =>
    request(`/api/dispatch/tickets/${ticketId}/complete`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  askManualRag: (payload) =>
    request('/api/manuals/ask', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listManuals: () => request('/api/manuals'),

  ingestManualPdf: (file, brand, applianceType, title) => {
    const formData = new FormData()
    formData.append('file', file)
    const params = new URLSearchParams({ brand, applianceType, title })
    return request(`/api/manuals/ingest?${params.toString()}`, {
      method: 'POST',
      body: formData,
    })
  },

  /**
   * Downloads authenticated PDF binary using Blob + object URL so the JWT
   * stays in the Authorization header instead of leaking in a download URL.
   */
  downloadWarrantyPdf: async (ticketId) => {
    const session = getStoredSession()
    const res = await fetch(`${API_BASE}/api/tickets/${ticketId}/receipt/pdf`, {
      headers: session?.token ? { Authorization: `Bearer ${session.token}` } : {},
    })
    if (!res.ok) {
      throw new Error(`Unable to download PDF receipt (${res.status})`)
    }
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `fieldops-warranty-ticket-${ticketId}.pdf`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  },
}

/**
 * Opens an authenticated Server-Sent Events (SSE) stream for live ticket & GPS telemetry.
 * Passes JWT via `?token=` because browser EventSource does not support custom headers.
 */
export function subscribeToTicketStream(ticketId, handlers) {
  const session = getStoredSession()
  if (!session?.token || !ticketId) return () => {}

  const url = `${API_BASE}/api/realtime/tickets/${ticketId}/stream?token=${encodeURIComponent(
    session.token
  )}`
  const source = new EventSource(url)

  const parseAndDispatch = (eventName) => (event) => {
    try {
      const payload = JSON.parse(event.data)
      emitTrace({
        channel: 'SSE',
        label: `EVENT ${eventName}`,
        status: 200,
        durationMs: 0,
        detail: JSON.stringify(payload),
      })
      handlers?.(eventName, payload)
    } catch {
      // Ignore malformed heartbeat payloads
    }
  }

  const events = [
    'connected',
    'ticket_triaged',
    'ticket_resolved_diy',
    'ticket_status',
    'technician_location',
    'receipt_issued',
  ]
  events.forEach((name) => source.addEventListener(name, parseAndDispatch(name)))

  return () => {
    source.close()
  }
}

/**
 * Compresses & converts an uploaded fault photo into base64 JPEG on the client
 * so Gemini Vision receives crisp images without hitting 512MB Render payload spikes.
 */
export function resizeImageToBase64(file, maxDimension = 1024) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82)
        const [, base64] = dataUrl.split(',')
        resolve({ previewUrl: dataUrl, base64, mimeType: 'image/jpeg' })
      }
      img.onerror = () => reject(new Error('Invalid image file'))
      img.src = reader.result
    }
    reader.onerror = () => reject(new Error('Failed to read image file'))
    reader.readAsDataURL(file)
  })
}
