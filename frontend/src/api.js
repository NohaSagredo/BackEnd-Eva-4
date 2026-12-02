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

export async function apiRequest(path, options = {}, retry = true) {
  const { access } = getTokens()
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  }

  if (access) {
    headers.Authorization = `Bearer ${access}`
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  })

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

export const listCategorias = () => apiRequest('/api/categorias/').then(unwrap)
export const createCategoria = (p) =>
  apiRequest('/api/categorias/', { method: 'POST', body: JSON.stringify(p) })

export const listHerramientas = (search = '', estado = '') => {
  const params = new URLSearchParams()
  if (search) params.set('search', search)
  if (estado) params.set('estado', estado)
  const qs = params.toString() ? `?${params}` : ''
  return apiRequest(`/api/herramientas/${qs}`).then(unwrap)
}
export const createHerramienta = (p) =>
  apiRequest('/api/herramientas/', { method: 'POST', body: JSON.stringify(p) })
export const updateHerramienta = (id, p) =>
  apiRequest(`/api/herramientas/${id}/`, { method: 'PATCH', body: JSON.stringify(p) })
export const deleteHerramienta = (id) =>
  apiRequest(`/api/herramientas/${id}/`, { method: 'DELETE' })

export const listObras = () => apiRequest('/api/obras/').then(unwrap)
export const createObra = (p) =>
  apiRequest('/api/obras/', { method: 'POST', body: JSON.stringify(p) })

export const listContratistas = () => apiRequest('/api/contratistas/').then(unwrap)
export const createContratista = (p) =>
  apiRequest('/api/contratistas/', { method: 'POST', body: JSON.stringify(p) })

export const listPrestamos = () => apiRequest('/api/prestamos/').then(unwrap)
export const createPrestamo = (p) =>
  apiRequest('/api/prestamos/', { method: 'POST', body: JSON.stringify(p) })
export const updatePrestamo = (id, p) =>
  apiRequest(`/api/prestamos/${id}/`, { method: 'PATCH', body: JSON.stringify(p) })
export const deletePrestamo = (id) =>
  apiRequest(`/api/prestamos/${id}/`, { method: 'DELETE' })

export { API_URL }
