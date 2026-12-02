const API_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '')

const ACCESS_KEY = 'buildcorp_access_token'
const REFRESH_KEY = 'buildcorp_refresh_token'

export function getTokens() {
  return {
    access: localStorage.getItem(ACCESS_KEY),
    refresh: localStorage.getItem(REFRESH_KEY),
  }
}

export function setTokens(access, refresh) {
  if (access) localStorage.setItem(ACCESS_KEY, access)
  if (refresh) localStorage.setItem(REFRESH_KEY, refresh)
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_KEY)
  localStorage.removeItem(REFRESH_KEY)
}

async function refreshAccessToken() {
  const { refresh } = getTokens()
  if (!refresh) return null

  const res = await fetch(`${API_URL}/api/token/refresh/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh }),
  })

  if (!res.ok) {
    clearTokens()
    return null
  }

  const data = await res.json()
  setTokens(data.access, null)
  return data.access
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * fetch con reintento ante 429: API Gateway limita a 2 solicitudes/s (ráfaga 5).
 * Si una pantalla dispara varias consultas seguidas, se espera y se reintenta
 * (hasta 4 veces, con espera creciente) en vez de mostrar un error al usuario.
 */
async function fetchConLimite(url, options, intentos = 4) {
  for (let i = 0; ; i++) {
    const res = await fetch(url, options)
    if (res.status !== 429 || i >= intentos) return res
    await sleep(600 * (i + 1))
  }
}

export async function apiRequest(path, options = {}, retry = true) {
  const { access } = getTokens()
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  }

  if (access) {
    headers.Authorization = `Bearer ${access}`
  }

  const res = await fetchConLimite(`${API_URL}${path}`, {
    ...options,
    headers,
  })

  if (res.status === 429) {
    throw new Error('Demasiadas solicitudes seguidas (límite de API Gateway). Espera un momento y vuelve a intentar.')
  }

  if (res.status === 401 && retry) {
    const newAccess = await refreshAccessToken()
    if (newAccess) {
      return apiRequest(path, options, false)
    }
    throw new Error('SESSION_EXPIRED')
  }

  if (res.status === 204) {
    return null
  }

  const text = await res.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = { detail: text }
  }

  if (!res.ok) {
    const message =
      data?.detail ||
      (data && typeof data === 'object'
        ? Object.entries(data)
            .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
            .join(' | ')
        : `Error HTTP ${res.status}`)
    const err = new Error(message)
    err.status = res.status
    throw err
  }

  return data
}

export async function login(username, password) {
  const res = await fetch(`${API_URL}/api/token/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.detail || 'Credenciales inválidas')
  }

  setTokens(data.access, data.refresh)
  return data
}

export async function registerUser(username, email, password) {
  const res = await fetch(`${API_URL}/api/auth/register/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, email, password }),
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const message = Object.entries(data)
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
      .join(' | ')
    throw new Error(message || 'No se pudo registrar el usuario')
  }
  return data
}

function unwrap(data) {
  return Array.isArray(data) ? data : data?.results || []
}

export const getMe = () => apiRequest('/api/auth/me/')
export const getDashboard = () => apiRequest('/api/dashboard/')

const qs = (params = {}) => {
  const p = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => { if (v !== '' && v !== null && v !== undefined) p.set(k, v) })
  const s = p.toString()
  return s ? `?${s}` : ''
}

/** CRUD genérico para un recurso REST de DRF. */
function recurso(base) {
  return {
    list: (params) => apiRequest(`/api/${base}/${qs(params)}`).then(unwrap),
    get: (id) => apiRequest(`/api/${base}/${id}/`),
    create: (p) => apiRequest(`/api/${base}/`, { method: 'POST', body: JSON.stringify(p) }),
    update: (id, p) => apiRequest(`/api/${base}/${id}/`, { method: 'PATCH', body: JSON.stringify(p) }),
    remove: (id) => apiRequest(`/api/${base}/${id}/`, { method: 'DELETE' }),
    action: (id, name, p = {}) => apiRequest(`/api/${base}/${id}/${name}/`, { method: 'POST', body: JSON.stringify(p) }),
    detail: (id, name) => apiRequest(`/api/${base}/${id}/${name}/`),
  }
}

export const categorias = recurso('categorias')
export const herramientas = recurso('herramientas')
export const obras = recurso('obras')
export const contratistas = recurso('contratistas')
export const prestamos = recurso('prestamos')
export const mantenimientos = recurso('mantenimientos')
export const alertas = recurso('alertas')
export const usuarios = recurso('usuarios')
export const listAuditoria = (params) => apiRequest(`/api/auditoria/${qs(params)}`)

export { API_URL }
