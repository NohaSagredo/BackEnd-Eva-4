import { useEffect, useState } from 'react'
import {
  AlertTriangle, Building2, CheckCircle2, ClipboardList, HardHat, LayoutDashboard, LogOut, Menu, ScrollText,
  ShieldCheck, Users, UserCog, Wrench, X, Settings2,
} from 'lucide-react'
import * as api from './api'
import { Field } from './ui'
import Dashboard from './views/Dashboard'
import Herramientas from './views/Herramientas'
import Prestamos from './views/Prestamos'
import Obras from './views/Obras'
import Contratistas from './views/Contratistas'
import Mantenimientos from './views/Mantenimientos'
import Alertas from './views/Alertas'
import Auditoria from './views/Auditoria'
import Usuarios from './views/Usuarios'

const SECCIONES = [
  { id: 'dashboard', label: 'Inicio', icon: LayoutDashboard, view: Dashboard },
  { id: 'herramientas', label: 'Herramientas', icon: Wrench, view: Herramientas },
  { id: 'prestamos', label: 'Préstamos', icon: ClipboardList, view: Prestamos },
  { id: 'mantenimientos', label: 'Mantenimiento', icon: Settings2, view: Mantenimientos },
  { id: 'alertas', label: 'Morosidad', icon: AlertTriangle, view: Alertas },
  { id: 'obras', label: 'Obras', icon: Building2, view: Obras },
  { id: 'contratistas', label: 'Contratistas', icon: Users, view: Contratistas },
  { id: 'auditoria', label: 'Auditoría', icon: ScrollText, view: Auditoria, staff: true },
  { id: 'usuarios', label: 'Usuarios', icon: UserCog, view: Usuarios, staff: true },
]

export default function App() {
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(() => Boolean(api.getTokens().access))
  const [authMode, setAuthMode] = useState('login')
  const [authForm, setAuthForm] = useState({ username: '', email: '', password: '' })
  const [authError, setAuthError] = useState('')
  const [authSuccess, setAuthSuccess] = useState('')
  const [authLoading, setAuthLoading] = useState(false)
  const [seccion, setSeccion] = useState(() => window.location.hash.slice(1) || 'dashboard')
  const [intent, setIntent] = useState(null)
  const [menuOpen, setMenuOpen] = useState(false)

  const handleSessionExpired = () => {
    api.clearTokens()
    setUser(null)
    setAuthError('Tu sesión JWT expiró. Inicia sesión nuevamente.')
  }

  useEffect(() => {
    if (!api.getTokens().access) return
    api.getMe().then(setUser).catch(() => api.clearTokens()).finally(() => setChecking(false))
  }, [])

  useEffect(() => {
    const onHash = () => setSeccion(window.location.hash.slice(1) || 'dashboard')
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const go = (id, accion = null) => {
    window.location.hash = id
    setSeccion(id)
    setIntent(accion)
    setMenuOpen(false)
  }

  const handleAuthSubmit = async (e) => {
    e.preventDefault()
    setAuthError(''); setAuthSuccess(''); setAuthLoading(true)
    try {
      if (authMode === 'register') {
        await api.registerUser(authForm.username, authForm.email, authForm.password)
        setAuthSuccess('Usuario registrado (contraseña guardada con Argon2). Ahora inicia sesión.')
        setAuthMode('login')
      } else {
        await api.login(authForm.username, authForm.password)
        setUser(await api.getMe())
      }
    } catch (err) {
      setAuthError(err.message)
    } finally {
      setAuthLoading(false)
    }
  }

  const handleLogout = () => {
    api.clearTokens()
    setUser(null)
    setAuthForm({ username: '', email: '', password: '' })
    window.location.hash = ''
  }

  if (checking) return <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">Verificando sesión...</div>

  /* ── LOGIN ── */
  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4">
        <div className="w-full max-w-md rounded-xl border border-slate-800 bg-slate-900/90 p-7 shadow-2xl">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/15 text-amber-400"><HardHat className="h-5 w-5" /></div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-slate-100">BuildCorp Activos</h1>
              <p className="text-xs text-slate-400">Control de herramientas · acceso con JWT</p>
            </div>
          </div>
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1">
            {['login', 'register'].map((m) => (
              <button key={m} type="button" onClick={() => { setAuthMode(m); setAuthError('') }}
                className={`cursor-pointer rounded-md py-1.5 text-sm font-medium transition ${authMode === m ? 'bg-slate-800 text-amber-300' : 'text-slate-400 hover:text-slate-200'}`}>
                {m === 'login' ? 'Iniciar sesión' : 'Registrarse'}
              </button>
            ))}
          </div>
          {authError && <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>{authError}</span></div>}
          {authSuccess && <div className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /><span>{authSuccess}</span></div>}
          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <Field label="Usuario" value={authForm.username} onChange={(v) => setAuthForm({ ...authForm, username: v })} placeholder="operador_bodega" />
            {authMode === 'register' && <Field label="Correo" type="email" value={authForm.email} onChange={(v) => setAuthForm({ ...authForm, email: v })} placeholder="usuario@buildcorp.cl" />}
            <Field label="Contraseña" type="password" value={authForm.password} onChange={(v) => setAuthForm({ ...authForm, password: v })} placeholder="Mínimo 8 caracteres" min={8} />
            <button type="submit" disabled={authLoading} className="w-full cursor-pointer rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50">
              {authLoading ? 'Procesando...' : authMode === 'login' ? 'Ingresar' : 'Crear cuenta'}
            </button>
          </form>
          <p className="mt-5 text-center text-[11px] text-slate-500">API: {api.API_URL}</p>
        </div>
      </div>
    )
  }

  /* ── APLICACIÓN ── */
  const visibles = SECCIONES.filter((s) => !s.staff || user.is_staff)
  const actual = visibles.find((s) => s.id === seccion) || visibles[0]
  const Vista = actual.view

  const Nav = () => (
    <nav className="space-y-0.5">
      {visibles.map((s) => (
        <button key={s.id} type="button" onClick={() => go(s.id)}
          className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${actual.id === s.id ? 'bg-amber-500/10 text-amber-300' : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'}`}>
          <s.icon className="h-4 w-4" />{s.label}
          {s.staff && <span className="ml-auto text-[10px] uppercase text-slate-600">admin</span>}
        </button>
      ))}
    </nav>
  )

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Barra superior */}
      <header className="sticky top-0 z-40 border-b border-slate-800 bg-slate-900/90 backdrop-blur">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setMenuOpen(!menuOpen)} className="cursor-pointer text-slate-400 hover:text-slate-200 lg:hidden">{menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/15 text-amber-400"><HardHat className="h-4 w-4" /></div>
            <h1 className="text-sm font-semibold tracking-tight text-slate-100 sm:text-base">BuildCorp · Control de Activos</h1>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs sm:flex">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span className="font-medium text-slate-300">{user.username}</span>
              <span className="text-slate-600">|</span>
              <span className="text-amber-300">{user.rol}</span>
            </div>
            <button type="button" onClick={handleLogout} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700">
              <LogOut className="h-3.5 w-3.5" />Salir
            </button>
          </div>
        </div>
      </header>

      <div className="flex">
        <aside className="sticky top-[57px] hidden h-[calc(100vh-57px)] w-56 shrink-0 border-r border-slate-800 bg-slate-900/40 p-3 lg:block"><Nav /></aside>
        {menuOpen && <div className="fixed inset-x-0 top-[57px] z-30 border-b border-slate-800 bg-slate-900 p-3 lg:hidden"><Nav /></div>}
        <main className="min-w-0 flex-1 px-4 py-6 lg:px-8">
          <div className="mx-auto max-w-6xl">
            <Vista key={actual.id} user={user} onExpired={handleSessionExpired} go={go} intent={intent} clearIntent={() => setIntent(null)} />
          </div>
        </main>
      </div>
    </div>
  )
}
