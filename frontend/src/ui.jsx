import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Download, Edit3, Eraser, RefreshCw, Search, Trash2, X } from 'lucide-react'

/* ───── Estados y etiquetas ───── */
export const ESTADOS_HERR = [
  { value: 'DISPONIBLE', label: 'Disponible', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  { value: 'EN_USO', label: 'En obra', badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  { value: 'MANTENIMIENTO', label: 'Mantenimiento', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  { value: 'DADO_DE_BAJA', label: 'Dado de baja', badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
]
export const ESTADOS_PREST = [
  { value: 'ACTIVO', label: 'Activo', badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  { value: 'DEVUELTO', label: 'Devuelto', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  { value: 'VENCIDO_MOROSO', label: 'Moroso', badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
  { value: 'DEVUELTO_OBSERVADO', label: 'Devuelto con obs.', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
]
export const ESTADOS_CONTR = [
  { value: 'HABILITADO', label: 'Habilitado', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  { value: 'BLOQUEADO_MOROSIDAD', label: 'Bloqueado por morosidad', badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
  { value: 'SUSPENDIDO', label: 'Suspendido', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
]
export const ESTADOS_MTO = [
  { value: 'PROGRAMADO', label: 'Programado', badge: 'bg-slate-500/15 text-slate-300 border-slate-500/30' },
  { value: 'EN_PROCESO', label: 'En taller', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  { value: 'COMPLETADO', label: 'Completado', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  { value: 'CANCELADO', label: 'Cancelado', badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
]
export const TIPOS_MTO = [
  { value: 'PREVENTIVO', label: 'Preventivo' },
  { value: 'CORRECTIVO', label: 'Correctivo' },
  { value: 'CALIBRACION', label: 'Calibración' },
]

export function Badge({ value, options }) {
  const info = options.find((e) => e.value === value) || { label: value, badge: 'bg-slate-500/15 text-slate-300 border-slate-500/30' }
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium ${info.badge}`}>
      {info.label}
    </span>
  )
}

/* ───── Formato ───── */
export const clp = (v) => `$${Number(v || 0).toLocaleString('es-CL', { maximumFractionDigits: 0 })}`
export const fecha = (v) => (v ? new Date(v.length === 10 ? `${v}T12:00:00` : v).toLocaleDateString('es-CL') : '—')
export const fechaHora = (v) => (v ? new Date(v).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' }) : '—')
export const hoyISO = () => new Date().toISOString().split('T')[0]
export const sumarDias = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toISOString().split('T')[0]
}

/* ───── Hook de carga con manejo de sesión expirada ───── */
export function useLoader(fn, deps, onExpired) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const reload = async () => {
    setLoading(true)
    setError('')
    try {
      setData(await fn())
    } catch (e) {
      if (e.message === 'SESSION_EXPIRED') onExpired()
      else setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { reload() }, deps) // eslint-disable-line react-hooks/exhaustive-deps
  return { data, loading, error, setError, reload }
}

/** Ejecuta una acción de la API mostrando el error y refrescando al terminar. */
export async function ejecutar(fn, { onExpired, setError, onOk }) {
  try {
    const r = await fn()
    if (onOk) await onOk(r)
    return r
  } catch (e) {
    if (e.message === 'SESSION_EXPIRED') onExpired()
    else setError(e.message)
    return null
  }
}

/* ───── Exportar CSV (en el navegador, con BOM para Excel) ───── */
export function exportarCSV(nombre, columnas, filas) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const lineas = [columnas.map((c) => esc(c.label)).join(';')]
  filas.forEach((f) => lineas.push(columnas.map((c) => esc(typeof c.value === 'function' ? c.value(f) : f[c.value])).join(';')))
  const blob = new Blob(['﻿' + lineas.join('\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${nombre}_${hoyISO()}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}

/* ───── Componentes ───── */
export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-slate-100">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

export function Btn({ children, onClick, variant = 'secondary', icon: Icon, type = 'button', disabled, title, small }) {
  const styles = {
    primary: 'bg-amber-500 text-slate-950 hover:bg-amber-400 font-semibold',
    secondary: 'border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800',
    danger: 'border border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20',
    success: 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20',
  }
  return (
    <button type={type} onClick={onClick} disabled={disabled} title={title}
      className={`inline-flex items-center gap-1.5 rounded-lg ${small ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-sm'} font-medium transition disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${styles[variant]}`}>
      {Icon && <Icon className={small ? 'h-3.5 w-3.5' : 'h-4 w-4'} />}{children}
    </button>
  )
}

export function RefreshBtn({ onClick, loading }) {
  return (
    <button type="button" onClick={onClick} title="Actualizar"
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800">
      <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
    </button>
  )
}

export function CsvBtn({ onClick }) {
  return <Btn onClick={onClick} icon={Download}>CSV</Btn>
}

export function SearchBox({ value, onChange, onEnter, placeholder = 'Buscar...' }) {
  return (
    <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
      <input type="text" value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && onEnter?.()}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-800 bg-slate-900 py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none" />
    </div>
  )
}

export function Select({ value, onChange, children, className = '' }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}
      className={`rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-200 focus:border-amber-500 focus:outline-none ${className}`}>
      {children}
    </select>
  )
}

const inputCls = 'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none'

export function Field({ label, value, onChange, type = 'text', placeholder = '', min, required = true, children, hint }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-300">{label}</label>
      {children || (
        type === 'textarea'
          ? <textarea required={required} value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={3} className={inputCls} />
          : <input type={type} required={required} minLength={type === 'password' ? min : undefined} min={type === 'number' ? min : undefined}
              value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={inputCls} />
      )}
      {hint && <p className="mt-1 text-[11px] text-slate-500">{hint}</p>}
    </div>
  )
}

export function SelectField({ label, value, onChange, options, placeholder = 'Selecciona...', required = true }) {
  return (
    <Field label={label}>
      <select required={required} value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={inputCls}>
        <option value="">{placeholder}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  )
}

export function ErrBanner({ msg, onClose }) {
  if (!msg) return null
  return (
    <div className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
      <span className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{msg}</span>
      {onClose && <button type="button" onClick={onClose} className="cursor-pointer text-rose-400 hover:text-rose-200"><X className="h-4 w-4" /></button>}
    </div>
  )
}

export function OkBanner({ msg, onClose }) {
  if (!msg) return null
  return (
    <div className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
      <span className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{msg}</span>
      {onClose && <button type="button" onClick={onClose} className="cursor-pointer text-emerald-400 hover:text-emerald-200"><X className="h-4 w-4" /></button>}
    </div>
  )
}

export function Table({ head, children, empty, loading, cols }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800 bg-slate-900 text-xs uppercase tracking-wider text-slate-400">
            <tr>{head.map((h, i) => <th key={i} className={`px-4 py-3 ${h.right ? 'text-right' : ''}`}>{h.label ?? h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {empty
              ? <tr><td colSpan={cols || head.length} className="px-4 py-10 text-center text-slate-400">{loading ? 'Cargando...' : empty}</td></tr>
              : children}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function Td({ children, className = '' }) {
  return <td className={`px-4 py-3 align-top ${className}`}>{children}</td>
}

export function ActionBtns({ onEdit, onDel, children }) {
  return (
    <div className="inline-flex items-center gap-1.5">
      {children}
      {onEdit && <button type="button" onClick={onEdit} title="Editar" className="cursor-pointer rounded-md border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:border-amber-500/50 hover:text-amber-300"><Edit3 className="h-3.5 w-3.5" /></button>}
      {onDel && <button type="button" onClick={onDel} title="Eliminar (solo administrador)" className="cursor-pointer rounded-md border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:border-rose-500/50 hover:text-rose-300"><Trash2 className="h-3.5 w-3.5" /></button>}
    </div>
  )
}

export function IconBtn({ icon: Icon, title, onClick, tone = 'amber' }) {
  const tones = { amber: 'hover:border-amber-500/50 hover:text-amber-300', sky: 'hover:border-sky-500/50 hover:text-sky-300', emerald: 'hover:border-emerald-500/50 hover:text-emerald-300', rose: 'hover:border-rose-500/50 hover:text-rose-300' }
  return (
    <button type="button" onClick={onClick} title={title} className={`cursor-pointer rounded-md border border-slate-700 bg-slate-800 p-1.5 text-slate-300 ${tones[tone]}`}>
      <Icon className="h-3.5 w-3.5" />
    </button>
  )
}

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className={`max-h-[92vh] w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} overflow-y-auto rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-2xl`}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-100">{title}</h2>
          <button type="button" onClick={onClose} className="cursor-pointer text-slate-400 hover:text-slate-200"><X className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function ModalActions({ onCancel, saving, label, disabled }) {
  return (
    <div className="flex justify-end gap-2 border-t border-slate-800 pt-3">
      <Btn onClick={onCancel}>Cancelar</Btn>
      <Btn type="submit" variant="primary" disabled={saving || disabled}>{saving ? 'Guardando...' : label}</Btn>
    </div>
  )
}

export function Stat({ label, value, icon: Icon, tone = 'slate', hint, onClick }) {
  const tones = {
    slate: 'text-slate-300 bg-slate-500/10 border-slate-500/20',
    emerald: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/20',
    sky: 'text-sky-300 bg-sky-500/10 border-sky-500/20',
    amber: 'text-amber-300 bg-amber-500/10 border-amber-500/20',
    rose: 'text-rose-300 bg-rose-500/10 border-rose-500/20',
  }
  return (
    <button type="button" onClick={onClick} disabled={!onClick}
      className="flex items-start justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-left transition enabled:cursor-pointer enabled:hover:border-slate-700">
      <div>
        <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{label}</p>
        <p className="mt-1.5 text-2xl font-semibold tabular-nums text-slate-100">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
      </div>
      {Icon && <div className={`rounded-lg border p-2 ${tones[tone]}`}><Icon className="h-5 w-5" /></div>}
    </button>
  )
}

export function Empty({ children }) {
  return <p className="py-6 text-center text-sm text-slate-500">{children}</p>
}

/* ───── Firma en pantalla (canvas → PNG base64) ───── */
export function SignaturePad({ value, onChange, label = 'Firma' }) {
  const ref = useRef(null)
  const drawing = useRef(false)

  useEffect(() => {
    const c = ref.current
    const ctx = c.getContext('2d')
    c.width = c.offsetWidth * 2
    c.height = c.offsetHeight * 2
    ctx.scale(2, 2)
    ctx.lineWidth = 2
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#0f172a'
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, c.width, c.height)
  }, [])

  const pos = (e) => {
    const r = ref.current.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const start = (e) => {
    drawing.current = true
    ref.current.setPointerCapture(e.pointerId)
    const ctx = ref.current.getContext('2d')
    const { x, y } = pos(e)
    ctx.beginPath()
    ctx.moveTo(x, y)
  }
  const move = (e) => {
    if (!drawing.current) return
    const ctx = ref.current.getContext('2d')
    const { x, y } = pos(e)
    ctx.lineTo(x, y)
    ctx.stroke()
  }
  const end = () => {
    if (!drawing.current) return
    drawing.current = false
    onChange(ref.current.toDataURL('image/png'))
  }
  const clear = () => {
    const c = ref.current
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, c.width, c.height)
    onChange('')
  }

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <label className="text-xs font-medium text-slate-300">{label} *</label>
        <button type="button" onClick={clear} className="inline-flex cursor-pointer items-center gap-1 text-xs text-slate-400 hover:text-slate-200"><Eraser className="h-3.5 w-3.5" />Limpiar</button>
      </div>
      <canvas ref={ref} onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerLeave={end}
        className="h-32 w-full touch-none rounded-lg border border-slate-700 bg-white" />
      <p className={`mt-1 text-[11px] ${value ? 'text-emerald-400' : 'text-slate-500'}`}>{value ? 'Firma capturada.' : 'Firma con el mouse o el dedo dentro del recuadro.'}</p>
    </div>
  )
}
