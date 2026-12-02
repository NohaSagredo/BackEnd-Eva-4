import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Edit3,
  HardHat,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Wrench,
  X,
} from 'lucide-react'
import * as api from './api'

/* ───── Constantes ───── */
const ESTADOS_HERR = [
  { value: 'DISPONIBLE', label: 'Disponible', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  { value: 'EN_USO', label: 'En Uso', badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  { value: 'MANTENIMIENTO', label: 'Mantenimiento', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  { value: 'DADO_DE_BAJA', label: 'Dado de Baja', badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
]

const ESTADOS_PREST = [
  { value: 'ACTIVO', label: 'Activo', badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  { value: 'DEVUELTO', label: 'Devuelto', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  { value: 'VENCIDO_MOROSO', label: 'Moroso', badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
  { value: 'DEVUELTO_OBSERVADO', label: 'Con Daños', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
]

function Badge({ value, options }) {
  const info = options.find((e) => e.value === value) || options[0]
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${info.badge}`}>
      {info.label}
    </span>
  )
}

const TABS = [
  { id: 'herramientas', label: 'Herramientas', icon: Wrench },
  { id: 'prestamos', label: 'Préstamos', icon: ClipboardList },
]

/* ───── App Principal ───── */
export default function App() {
  const [user, setUser] = useState(null)
  const [authMode, setAuthMode] = useState('login')
  const [authForm, setAuthForm] = useState({ username: '', email: '', password: '' })
  const [authError, setAuthError] = useState('')
  const [authSuccess, setAuthSuccess] = useState('')
  const [authLoading, setAuthLoading] = useState(false)
  const [tab, setTab] = useState('herramientas')

  const handleSessionExpired = () => {
    api.clearTokens()
    setUser(null)
    setAuthError('Tu sesión JWT expiró. Inicia sesión nuevamente.')
  }

  useEffect(() => {
    const { access } = api.getTokens()
    if (!access) return
    api.getMe().then(setUser).catch(() => api.clearTokens())
  }, [])

  const handleAuthSubmit = async (e) => {
    e.preventDefault()
    setAuthError('')
    setAuthSuccess('')
    setAuthLoading(true)
    try {
      if (authMode === 'register') {
        await api.registerUser(authForm.username, authForm.email, authForm.password)
        setAuthSuccess('Usuario registrado con Argon2. Ahora inicia sesión.')
        setAuthMode('login')
      } else {
        await api.login(authForm.username, authForm.password)
        const me = await api.getMe()
        setUser(me)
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
  }

  /* ── LOGIN ── */
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-xl border border-slate-800 bg-slate-900/90 p-7 shadow-2xl">
          <div className="flex items-center gap-3 mb-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400">
              <HardHat className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-slate-100 tracking-tight">BuildCorp Activos</h1>
              <p className="text-xs text-slate-400">Acceso seguro mediante JWT · {api.API_URL}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-950 p-1 mb-5 border border-slate-800">
            {['login', 'register'].map((m) => (
              <button key={m} type="button" onClick={() => { setAuthMode(m); setAuthError('') }}
                className={`rounded-md py-1.5 text-sm font-medium transition cursor-pointer ${authMode === m ? 'bg-slate-800 text-amber-300' : 'text-slate-400 hover:text-slate-200'}`}>
                {m === 'login' ? 'Iniciar Sesión' : 'Registrarse'}
              </button>
            ))}
          </div>
          {authError && <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300"><AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" /><span>{authError}</span></div>}
          {authSuccess && <div className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300"><CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" /><span>{authSuccess}</span></div>}
          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <Field label="Usuario" value={authForm.username} onChange={(v) => setAuthForm({ ...authForm, username: v })} placeholder="operador_bodega" />
            {authMode === 'register' && <Field label="Correo" type="email" value={authForm.email} onChange={(v) => setAuthForm({ ...authForm, email: v })} placeholder="usuario@buildcorp.cl" />}
            <Field label="Contraseña" type="password" value={authForm.password} onChange={(v) => setAuthForm({ ...authForm, password: v })} placeholder="Mínimo 8 caracteres" min={8} />
            <button type="submit" disabled={authLoading} className="w-full rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition cursor-pointer">
              {authLoading ? 'Procesando...' : authMode === 'login' ? 'Ingresar con JWT' : 'Crear cuenta segura'}
            </button>
          </form>
        </div>
      </div>
    )
  }

  /* ── DASHBOARD ── */
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400"><Wrench className="h-5 w-5" /></div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-slate-100">BuildCorp · Control de Activos</h1>
              <p className="text-xs text-slate-400">{api.API_URL}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span className="text-slate-300 font-medium">{user.username}</span>
              <span className="text-slate-500">|</span>
              <span className="text-amber-300">{user.is_staff ? 'Admin' : 'Operador'}</span>
            </div>
            <button type="button" onClick={handleLogout} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition cursor-pointer">
              <LogOut className="h-3.5 w-3.5" />Salir
            </button>
          </div>
        </div>
      </header>

      {/* Tabs */}
      <div className="border-b border-slate-800 bg-slate-900/50">
        <div className="mx-auto max-w-6xl px-4 flex gap-1 pt-1">
          {TABS.map((t) => (
            <button key={t.id} type="button" onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-t-lg px-4 py-2.5 text-sm font-medium transition cursor-pointer ${tab === t.id ? 'bg-slate-950 text-amber-300 border border-slate-800 border-b-slate-950 -mb-px' : 'text-slate-400 hover:text-slate-200'}`}>
              <t.icon className="h-4 w-4" />{t.label}
            </button>
          ))}
        </div>
      </div>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {tab === 'herramientas' && <HerramientasView user={user} onExpired={handleSessionExpired} />}
        {tab === 'prestamos' && <PrestamosView user={user} onExpired={handleSessionExpired} />}
      </main>
    </div>
  )
}

/* ───── Campo reutilizable ───── */
function Field({ label, value, onChange, type = 'text', placeholder = '', min, required = true, children }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-300 mb-1">{label}</label>
      {children || (
        <input type={type} required={required} minLength={min} value={value}
          onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none" />
      )}
    </div>
  )
}

/* ───── HERRAMIENTAS ───── */
function HerramientasView({ user, onExpired }) {
  const [items, setItems] = useState([])
  const [categorias, setCategorias] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [estadoFiltro, setEstadoFiltro] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editId, setEditId] = useState(null)
  const [form, setForm] = useState({})
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [catOpen, setCatOpen] = useState(false)
  const [newCat, setNewCat] = useState('')

  const load = async (q = search, est = estadoFiltro) => {
    setLoading(true); setError('')
    try {
      const [h, c] = await Promise.all([api.listHerramientas(q, est), api.listCategorias()])
      setItems(h); setCategorias(c)
    } catch (e) { e.message === 'SESSION_EXPIRED' ? onExpired() : setError(e.message) }
    finally { setLoading(false) }
  }

  useEffect(() => { load('', '') }, [])

  const openCreate = () => { setEditId(null); setForm({ codigo_inventario: '', nombre: '', categoria: categorias[0]?.id ? String(categorias[0].id) : '', marca: '', modelo: '', estado: 'DISPONIBLE', bodega_actual: 'Bodega Central', valor_reposicion: '0' }); setFormError(''); setModalOpen(true) }
  const openEdit = (it) => { setEditId(it.id); setForm({ codigo_inventario: it.codigo_inventario, nombre: it.nombre, categoria: String(it.categoria), marca: it.marca, modelo: it.modelo, estado: it.estado, bodega_actual: it.bodega_actual, valor_reposicion: String(it.valor_reposicion ?? '0') }); setFormError(''); setModalOpen(true) }

  const handleSave = async (e) => {
    e.preventDefault(); setSaving(true); setFormError('')
    try {
      const p = { ...form, categoria: Number(form.categoria), valor_reposicion: form.valor_reposicion || '0' }
      editId ? await api.updateHerramienta(editId, p) : await api.createHerramienta(p)
      setModalOpen(false); await load()
    } catch (e) { e.message === 'SESSION_EXPIRED' ? onExpired() : setFormError(e.message) }
    finally { setSaving(false) }
  }

  const handleDel = async (it) => {
    if (!confirm(`¿Eliminar "${it.nombre}" (${it.codigo_inventario})?`)) return
    try { await api.deleteHerramienta(it.id); await load() } catch (e) { e.message === 'SESSION_EXPIRED' ? onExpired() : setError(e.message) }
  }

  const handleNewCat = async (e) => {
    e.preventDefault(); if (!newCat.trim()) return
    try { const c = await api.createCategoria({ nombre: newCat.trim() }); setNewCat(''); setCatOpen(false); await load(); setForm((p) => ({ ...p, categoria: String(c.id) })) } catch (e) { setError(e.message) }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()}
              placeholder="Buscar código, nombre o marca..." className="w-full rounded-lg border border-slate-800 bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none" />
          </div>
          <select value={estadoFiltro} onChange={(e) => { setEstadoFiltro(e.target.value); load(search, e.target.value) }}
            className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-200 focus:border-amber-500 focus:outline-none">
            <option value="">Todos</option>
            {ESTADOS_HERR.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
          </select>
          <button type="button" onClick={() => load()} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 transition cursor-pointer">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Actualizar
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setCatOpen(!catOpen)} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 transition cursor-pointer">+ Categoría</button>
          <button type="button" onClick={openCreate} className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition cursor-pointer"><Plus className="h-4 w-4" />Nueva Herramienta</button>
        </div>
      </div>

      {catOpen && (
        <form onSubmit={handleNewCat} className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 p-3">
          <input type="text" value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Nombre nueva categoría" required className="flex-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-100 focus:border-amber-500 focus:outline-none" />
          <button type="submit" className="rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer">Guardar</button>
        </form>
      )}

      {error && <ErrBanner msg={error} onClose={() => setError('')} />}

      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-900 text-xs uppercase tracking-wider text-slate-400">
              <tr><th className="px-4 py-3">Código</th><th className="px-4 py-3">Herramienta</th><th className="px-4 py-3">Categoría</th><th className="px-4 py-3">Estado</th><th className="px-4 py-3">Bodega</th><th className="px-4 py-3 text-right">Valor (CLP)</th><th className="px-4 py-3 text-right">Acciones</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {loading && items.length === 0 ? <EmptyRow cols={7} msg="Cargando..." /> : items.length === 0 ? <EmptyRow cols={7} msg="Sin herramientas. Crea una categoría y luego una herramienta." /> : items.map((it) => (
                <tr key={it.id} className="hover:bg-slate-800/40 transition">
                  <td className="px-4 py-3 font-mono text-xs text-amber-300">{it.codigo_inventario}</td>
                  <td className="px-4 py-3"><div className="font-medium text-slate-100">{it.nombre}</div><div className="text-xs text-slate-400">{it.marca} {it.modelo}</div></td>
                  <td className="px-4 py-3 text-slate-300">{it.categoria_nombre || it.categoria}</td>
                  <td className="px-4 py-3"><Badge value={it.estado} options={ESTADOS_HERR} /></td>
                  <td className="px-4 py-3 text-slate-300">{it.bodega_actual}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-200">${Number(it.valor_reposicion || 0).toLocaleString('es-CL')}</td>
                  <td className="px-4 py-3 text-right"><ActionBtns onEdit={() => openEdit(it)} onDel={user.is_staff ? () => handleDel(it) : null} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <Modal title={editId ? 'Editar Herramienta' : 'Nueva Herramienta'} onClose={() => setModalOpen(false)}>
          {formError && <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">{formError}</div>}
          <form onSubmit={handleSave} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Código Inventario *" value={form.codigo_inventario} onChange={(v) => setForm({ ...form, codigo_inventario: v })} placeholder="HERR-010" />
              <Field label="Categoría *" value={form.categoria} onChange={(v) => setForm({ ...form, categoria: v })}>
                <select required value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-500 focus:outline-none">
                  <option value="">Selecciona...</option>
                  {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Nombre del Activo *" value={form.nombre} onChange={(v) => setForm({ ...form, nombre: v })} placeholder="Rotomartillo Demoledor" />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Marca *" value={form.marca} onChange={(v) => setForm({ ...form, marca: v })} placeholder="Bosch" />
              <Field label="Modelo *" value={form.modelo} onChange={(v) => setForm({ ...form, modelo: v })} placeholder="GSH 11 E" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Estado" value={form.estado} onChange={(v) => setForm({ ...form, estado: v })}>
                <select value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-slate-100 focus:border-amber-500 focus:outline-none">
                  {ESTADOS_HERR.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
                </select>
              </Field>
              <Field label="Bodega" value={form.bodega_actual} onChange={(v) => setForm({ ...form, bodega_actual: v })} />
              <Field label="Valor (CLP)" type="number" value={form.valor_reposicion} onChange={(v) => setForm({ ...form, valor_reposicion: v })} required={false} />
            </div>
            <ModalActions onCancel={() => setModalOpen(false)} saving={saving} label={editId ? 'Guardar Cambios' : 'Crear Herramienta'} />
          </form>
        </Modal>
      )}
    </div>
  )
}

/* ───── PRÉSTAMOS ───── */
function PrestamosView({ user, onExpired }) {
  const [items, setItems] = useState([])
  const [obras, setObras] = useState([])
  const [contratistas, setContratistas] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editId, setEditId] = useState(null)
  const [form, setForm] = useState({})
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [setupOpen, setSetupOpen] = useState(null)
  const [setupForm, setSetupForm] = useState({})

  const load = async () => {
    setLoading(true); setError('')
    try {
      const [p, o, c] = await Promise.all([api.listPrestamos(), api.listObras(), api.listContratistas()])
      setItems(p); setObras(o); setContratistas(c)
    } catch (e) { e.message === 'SESSION_EXPIRED' ? onExpired() : setError(e.message) }
    finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])

  const today = new Date().toISOString().split('T')[0]

  const emptyForm = () => ({
    codigo_prestamo: `PRES-${Date.now().toString(36).toUpperCase()}`,
    contratista: contratistas[0]?.id ? String(contratistas[0].id) : '',
    obra: obras[0]?.id ? String(obras[0].id) : '',
    fecha_pactada_devolucion: '',
    receptor_nombre: '',
    receptor_rut: '',
    firma_digital_entrega: 'data:image/png;base64,FIRMA_DIGITAL',
    observaciones_entrega: '',
  })

  const openCreate = () => {
    if (obras.length === 0 || contratistas.length === 0) {
      setError('Primero debes crear al menos una Obra y un Contratista (usa los botones de abajo).')
      return
    }
    setEditId(null); setForm(emptyForm()); setFormError(''); setModalOpen(true)
  }

  const openEdit = (it) => {
    setEditId(it.id)
    setForm({
      codigo_prestamo: it.codigo_prestamo,
      contratista: String(it.contratista),
      obra: String(it.obra),
      fecha_pactada_devolucion: it.fecha_pactada_devolucion,
      receptor_nombre: it.receptor_nombre,
      receptor_rut: it.receptor_rut,
      firma_digital_entrega: it.firma_digital_entrega,
      observaciones_entrega: it.observaciones_entrega || '',
    })
    setFormError(''); setModalOpen(true)
  }

  const handleSave = async (e) => {
    e.preventDefault(); setSaving(true); setFormError('')
    try {
      const payload = { ...form, contratista: Number(form.contratista), obra: Number(form.obra) }
      editId ? await api.updatePrestamo(editId, payload) : await api.createPrestamo(payload)
      setModalOpen(false); await load()
    } catch (e) { e.message === 'SESSION_EXPIRED' ? onExpired() : setFormError(e.message) }
    finally { setSaving(false) }
  }

  const handleDel = async (it) => {
    if (!confirm(`¿Eliminar préstamo "${it.codigo_prestamo}"?`)) return
    try { await api.deletePrestamo(it.id); await load() } catch (e) { e.message === 'SESSION_EXPIRED' ? onExpired() : setError(e.message) }
  }

  const handleSetupSave = async (e) => {
    e.preventDefault()
    try {
      if (setupOpen === 'obra') {
        await api.createObra(setupForm)
      } else {
        await api.createContratista(setupForm)
      }
      setSetupOpen(null); await load()
    } catch (e) { setError(e.message) }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button type="button" onClick={load} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 transition cursor-pointer">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Actualizar
        </button>
        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" onClick={() => { setSetupOpen('obra'); setSetupForm({ codigo: '', nombre: '', direccion: '', supervisor_nombre: '', supervisor_telefono: '', fecha_inicio: today, fecha_estimada_cierre: today }) }}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800 transition cursor-pointer">+ Obra</button>
          <button type="button" onClick={() => { setSetupOpen('contratista'); setSetupForm({ rut: '', razon_social: '', representante_legal: '', email: '', telefono: '' }) }}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800 transition cursor-pointer">+ Contratista</button>
          <button type="button" onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition cursor-pointer"><Plus className="h-4 w-4" />Nuevo Préstamo</button>
        </div>
      </div>

      {error && <ErrBanner msg={error} onClose={() => setError('')} />}

      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-900 text-xs uppercase tracking-wider text-slate-400">
              <tr><th className="px-4 py-3">Folio</th><th className="px-4 py-3">Contratista</th><th className="px-4 py-3">Obra</th><th className="px-4 py-3">Receptor</th><th className="px-4 py-3">Devolución</th><th className="px-4 py-3">Estado</th><th className="px-4 py-3 text-right">Acciones</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {loading && items.length === 0 ? <EmptyRow cols={7} msg="Cargando préstamos..." /> : items.length === 0 ? <EmptyRow cols={7} msg="Sin préstamos registrados. Crea una Obra y un Contratista primero." /> : items.map((it) => (
                <tr key={it.id} className="hover:bg-slate-800/40 transition">
                  <td className="px-4 py-3 font-mono text-xs text-amber-300">{it.codigo_prestamo}</td>
                  <td className="px-4 py-3 text-slate-200">{it.contratista_nombre || it.contratista}</td>
                  <td className="px-4 py-3 text-slate-300">{it.obra_nombre || it.obra}</td>
                  <td className="px-4 py-3"><div className="text-slate-200">{it.receptor_nombre}</div><div className="text-xs text-slate-400">{it.receptor_rut}</div></td>
                  <td className="px-4 py-3 text-sm tabular-nums text-slate-300">{it.fecha_pactada_devolucion}</td>
                  <td className="px-4 py-3"><Badge value={it.estado} options={ESTADOS_PREST} /></td>
                  <td className="px-4 py-3 text-right"><ActionBtns onEdit={() => openEdit(it)} onDel={user.is_staff ? () => handleDel(it) : null} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Crear Obra / Contratista */}
      {setupOpen && (
        <Modal title={setupOpen === 'obra' ? 'Nueva Obra / Faena' : 'Nuevo Contratista'} onClose={() => setSetupOpen(null)}>
          <form onSubmit={handleSetupSave} className="space-y-3.5">
            {setupOpen === 'obra' ? (<>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Código *" value={setupForm.codigo} onChange={(v) => setSetupForm({ ...setupForm, codigo: v })} placeholder="OBR-001" />
                <Field label="Nombre *" value={setupForm.nombre} onChange={(v) => setSetupForm({ ...setupForm, nombre: v })} placeholder="Edificio Araucanía" />
              </div>
              <Field label="Dirección *" value={setupForm.direccion} onChange={(v) => setSetupForm({ ...setupForm, direccion: v })} placeholder="Av. Alemania 1200, Temuco" />
              <div className="grid grid-cols-2 gap-3">
                <Field label="Supervisor *" value={setupForm.supervisor_nombre} onChange={(v) => setSetupForm({ ...setupForm, supervisor_nombre: v })} placeholder="Carlos Pérez" />
                <Field label="Teléfono *" value={setupForm.supervisor_telefono} onChange={(v) => setSetupForm({ ...setupForm, supervisor_telefono: v })} placeholder="+56911112222" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Inicio *" type="date" value={setupForm.fecha_inicio} onChange={(v) => setSetupForm({ ...setupForm, fecha_inicio: v })} />
                <Field label="Cierre estimado *" type="date" value={setupForm.fecha_estimada_cierre} onChange={(v) => setSetupForm({ ...setupForm, fecha_estimada_cierre: v })} />
              </div>
            </>) : (<>
              <div className="grid grid-cols-2 gap-3">
                <Field label="RUT Empresa *" value={setupForm.rut} onChange={(v) => setSetupForm({ ...setupForm, rut: v })} placeholder="76.123.456-7" />
                <Field label="Razón Social *" value={setupForm.razon_social} onChange={(v) => setSetupForm({ ...setupForm, razon_social: v })} placeholder="Constructora Sur Ltda." />
              </div>
              <Field label="Representante Legal *" value={setupForm.representante_legal} onChange={(v) => setSetupForm({ ...setupForm, representante_legal: v })} placeholder="Ana Gómez" />
              <div className="grid grid-cols-2 gap-3">
                <Field label="Email *" type="email" value={setupForm.email} onChange={(v) => setSetupForm({ ...setupForm, email: v })} placeholder="contacto@empresa.cl" />
                <Field label="Teléfono *" value={setupForm.telefono} onChange={(v) => setSetupForm({ ...setupForm, telefono: v })} placeholder="+56933334444" />
              </div>
            </>)}
            <ModalActions onCancel={() => setSetupOpen(null)} saving={false} label={`Crear ${setupOpen === 'obra' ? 'Obra' : 'Contratista'}`} />
          </form>
        </Modal>
      )}

      {/* Modal Préstamo */}
      {modalOpen && (
        <Modal title={editId ? 'Editar Préstamo' : 'Registrar Nuevo Préstamo'} onClose={() => setModalOpen(false)}>
          {formError && <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">{formError}</div>}
          <form onSubmit={handleSave} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Código Préstamo *" value={form.codigo_prestamo} onChange={(v) => setForm({ ...form, codigo_prestamo: v })} placeholder="PRES-001" />
              <Field label="Contratista *" value={form.contratista} onChange={(v) => setForm({ ...form, contratista: v })}>
                <select required value={form.contratista} onChange={(e) => setForm({ ...form, contratista: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-500 focus:outline-none">
                  {contratistas.map((c) => <option key={c.id} value={c.id}>{c.razon_social}</option>)}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Obra *" value={form.obra} onChange={(v) => setForm({ ...form, obra: v })}>
                <select required value={form.obra} onChange={(e) => setForm({ ...form, obra: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-500 focus:outline-none">
                  {obras.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
                </select>
              </Field>
              <Field label="Fecha devolución *" type="date" value={form.fecha_pactada_devolucion} onChange={(v) => setForm({ ...form, fecha_pactada_devolucion: v })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Receptor (nombre) *" value={form.receptor_nombre} onChange={(v) => setForm({ ...form, receptor_nombre: v })} placeholder="Juan Soto" />
              <Field label="Receptor (RUT) *" value={form.receptor_rut} onChange={(v) => setForm({ ...form, receptor_rut: v })} placeholder="15.222.333-4" />
            </div>
            <Field label="Observaciones" value={form.observaciones_entrega} onChange={(v) => setForm({ ...form, observaciones_entrega: v })} required={false} placeholder="Notas adicionales..." />
            <ModalActions onCancel={() => setModalOpen(false)} saving={saving} label={editId ? 'Guardar Cambios' : 'Crear Préstamo'} />
          </form>
        </Modal>
      )}
    </div>
  )
}

/* ───── Componentes Comunes ───── */
function ErrBanner({ msg, onClose }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
      <span>{msg}</span>
      <button type="button" onClick={onClose} className="text-rose-400 hover:text-rose-200 cursor-pointer"><X className="h-4 w-4" /></button>
    </div>
  )
}

function EmptyRow({ cols, msg }) {
  return <tr><td colSpan={cols} className="px-4 py-10 text-center text-slate-400">{msg}</td></tr>
}

function ActionBtns({ onEdit, onDel }) {
  return (
    <div className="inline-flex items-center gap-1.5">
      <button type="button" onClick={onEdit} title="Editar" className="rounded-md border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:border-amber-500/50 hover:text-amber-300 cursor-pointer"><Edit3 className="h-3.5 w-3.5" /></button>
      {onDel && <button type="button" onClick={onDel} title="Eliminar (Admin)" className="rounded-md border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:border-rose-500/50 hover:text-rose-300 cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>}
    </div>
  )
}

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-slate-100">{title}</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-200 cursor-pointer"><X className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function ModalActions({ onCancel, saving, label }) {
  return (
    <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
      <button type="button" onClick={onCancel} className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 cursor-pointer">Cancelar</button>
      <button type="submit" disabled={saving} className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer">{saving ? 'Guardando...' : label}</button>
    </div>
  )
}
