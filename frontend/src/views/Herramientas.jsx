import { useEffect, useState } from 'react'
import { Clock, History, Plus, Tags } from 'lucide-react'
import * as api from '../api'
import {
  ActionBtns, Badge, Btn, CsvBtn, Empty, ErrBanner, ESTADOS_HERR, ESTADOS_MTO, Field, IconBtn, Modal, ModalActions,
  OkBanner, PageHeader, RefreshBtn, SearchBox, Select, SelectField, Table, Td, clp, ejecutar, exportarCSV, fecha, useLoader,
} from '../ui'

const vacio = (categorias) => ({
  codigo_inventario: '', nombre: '', categoria: categorias[0]?.id ? String(categorias[0].id) : '', marca: '', modelo: '',
  numero_serie: '', estado: 'DISPONIBLE', bodega_actual: 'Bodega Central', valor_reposicion: '0', horas_proximo_mantenimiento: '100',
})

export default function Herramientas({ user, onExpired, intent, clearIntent }) {
  const [search, setSearch] = useState('')
  const [estado, setEstado] = useState('')
  const [categoria, setCategoria] = useState('')
  const lista = useLoader(() => Promise.all([
    api.herramientas.list({ search, estado, categoria }),
    api.categorias.list(),
  ]), [estado, categoria], onExpired)
  const [items, categorias] = lista.data || [[], []]

  const [ok, setOk] = useState('')
  const [modal, setModal] = useState(null) // {tipo: 'form'|'horas'|'historial'|'categorias', item}
  const [form, setForm] = useState({})
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  useEffect(() => {
    if (intent === 'nuevo' && lista.data) { abrirForm(null); clearIntent() }
  }, [intent, lista.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const abrirForm = (it) => {
    setFormError('')
    setForm(it ? {
      codigo_inventario: it.codigo_inventario, nombre: it.nombre, categoria: String(it.categoria), marca: it.marca, modelo: it.modelo,
      numero_serie: it.numero_serie || '', estado: it.estado, bodega_actual: it.bodega_actual,
      valor_reposicion: String(it.valor_reposicion ?? '0'), horas_proximo_mantenimiento: String(it.horas_proximo_mantenimiento ?? 100),
    } : vacio(categorias))
    setModal({ tipo: 'form', item: it })
  }

  const guardar = async (e) => {
    e.preventDefault()
    setSaving(true); setFormError('')
    const payload = { ...form, categoria: Number(form.categoria), valor_reposicion: form.valor_reposicion || '0', horas_proximo_mantenimiento: Number(form.horas_proximo_mantenimiento || 100) }
    const r = await ejecutar(() => (modal.item ? api.herramientas.update(modal.item.id, payload) : api.herramientas.create(payload)),
      { onExpired, setError: setFormError })
    setSaving(false)
    if (r) { setModal(null); setOk(`Herramienta ${r.codigo_inventario} guardada.`); lista.reload() }
  }

  const eliminar = async (it) => {
    if (!confirm(`¿Eliminar "${it.nombre}" (${it.codigo_inventario})? Esta acción queda registrada en la auditoría.`)) return
    await ejecutar(() => api.herramientas.remove(it.id), { onExpired, setError: lista.setError, onOk: () => { setOk('Herramienta eliminada.'); lista.reload() } })
  }

  const csv = () => exportarCSV('herramientas', [
    { label: 'Código', value: 'codigo_inventario' }, { label: 'Nombre', value: 'nombre' }, { label: 'Categoría', value: 'categoria_nombre' },
    { label: 'Marca', value: 'marca' }, { label: 'Modelo', value: 'modelo' }, { label: 'Serie', value: 'numero_serie' },
    { label: 'Estado', value: 'estado_display' }, { label: 'Ubicación', value: 'bodega_actual' }, { label: 'Horas de uso', value: 'horas_uso_acumuladas' },
    { label: 'Umbral mantención', value: 'horas_proximo_mantenimiento' }, { label: 'Valor reposición', value: 'valor_reposicion' },
  ], items)

  return (
    <div>
      <PageHeader title="Herramientas" subtitle="Catálogo de activos, horómetro y ubicación actual.">
        <Btn icon={Tags} onClick={() => setModal({ tipo: 'categorias' })}>Categorías</Btn>
        <CsvBtn onClick={csv} />
        <Btn variant="primary" icon={Plus} onClick={() => abrirForm(null)}>Nueva herramienta</Btn>
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={search} onChange={setSearch} onEnter={lista.reload} placeholder="Código, nombre, marca o serie (Enter)" />
        <Select value={estado} onChange={setEstado}>
          <option value="">Todos los estados</option>
          {ESTADOS_HERR.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
        </Select>
        <Select value={categoria} onChange={setCategoria}>
          <option value="">Todas las categorías</option>
          {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </Select>
        <RefreshBtn onClick={lista.reload} loading={lista.loading} />
      </div>

      <OkBanner msg={ok} onClose={() => setOk('')} />
      <ErrBanner msg={lista.error} onClose={() => lista.setError('')} />

      <Table head={['Código', 'Herramienta', 'Categoría', 'Estado', 'Ubicación', { label: 'Horas', right: true }, { label: 'Valor', right: true }, { label: 'Acciones', right: true }]}
        empty={items.length === 0 && (categorias.length ? 'Sin herramientas para este filtro.' : 'Primero crea una categoría con el botón "Categorías".')} loading={lista.loading}>
        {items.map((it) => {
          const proxima = it.horas_proximo_mantenimiento - it.horas_uso_acumuladas
          return (
            <tr key={it.id} className="transition hover:bg-slate-800/40">
              <Td className="whitespace-nowrap font-mono text-xs text-amber-300">{it.codigo_inventario}</Td>
              <Td><div className="font-medium text-slate-100">{it.nombre}</div><div className="text-xs text-slate-400">{it.marca} {it.modelo}{it.numero_serie && ` · S/N ${it.numero_serie}`}</div></Td>
              <Td className="text-slate-300">{it.categoria_nombre}</Td>
              <Td><Badge value={it.estado} options={ESTADOS_HERR} /></Td>
              <Td className="text-slate-300">{it.obra_nombre ? <span className="text-sky-300">{it.obra_nombre}</span> : it.bodega_actual}</Td>
              <Td className="text-right tabular-nums">
                <div className="text-slate-200">{it.horas_uso_acumuladas} h</div>
                <div className={`text-xs ${proxima <= 10 ? 'text-amber-400' : 'text-slate-500'}`}>{proxima > 0 ? `mant. en ${proxima} h` : 'mantención vencida'}</div>
              </Td>
              <Td className="text-right tabular-nums text-slate-200">{clp(it.valor_reposicion)}</Td>
              <Td className="text-right">
                <ActionBtns onEdit={() => abrirForm(it)} onDel={user.is_staff ? () => eliminar(it) : null}>
                  <IconBtn icon={History} title="Historial" tone="sky" onClick={() => setModal({ tipo: 'historial', item: it })} />
                  {it.estado !== 'DADO_DE_BAJA' && <IconBtn icon={Clock} title="Registrar horas de uso" tone="emerald" onClick={() => setModal({ tipo: 'horas', item: it })} />}
                </ActionBtns>
              </Td>
            </tr>
          )
        })}
      </Table>

      {modal?.tipo === 'form' && (
        <Modal title={modal.item ? `Editar ${modal.item.codigo_inventario}` : 'Nueva herramienta'} onClose={() => setModal(null)}>
          <ErrBanner msg={formError} />
          <form onSubmit={guardar} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Código inventario *" value={form.codigo_inventario} onChange={(v) => setForm({ ...form, codigo_inventario: v })} placeholder="HERR-010" />
              <SelectField label="Categoría *" value={form.categoria} onChange={(v) => setForm({ ...form, categoria: v })} options={categorias.map((c) => ({ value: c.id, label: c.nombre }))} />
            </div>
            <Field label="Nombre del activo *" value={form.nombre} onChange={(v) => setForm({ ...form, nombre: v })} placeholder="Rotomartillo demoledor" />
            <div className="grid grid-cols-3 gap-3">
              <Field label="Marca *" value={form.marca} onChange={(v) => setForm({ ...form, marca: v })} placeholder="Bosch" />
              <Field label="Modelo *" value={form.modelo} onChange={(v) => setForm({ ...form, modelo: v })} placeholder="GSH 11 E" />
              <Field label="N° de serie" value={form.numero_serie} onChange={(v) => setForm({ ...form, numero_serie: v })} required={false} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <SelectField label="Estado" value={form.estado} onChange={(v) => setForm({ ...form, estado: v })} options={ESTADOS_HERR} />
              <Field label="Bodega / ubicación" value={form.bodega_actual} onChange={(v) => setForm({ ...form, bodega_actual: v })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Valor de reposición (CLP)" type="number" min="0" value={form.valor_reposicion} onChange={(v) => setForm({ ...form, valor_reposicion: v })} required={false} />
              <Field label="Mantención al llegar a (horas)" type="number" min="1" value={form.horas_proximo_mantenimiento} onChange={(v) => setForm({ ...form, horas_proximo_mantenimiento: v })} />
            </div>
            <ModalActions onCancel={() => setModal(null)} saving={saving} label={modal.item ? 'Guardar cambios' : 'Crear herramienta'} />
          </form>
        </Modal>
      )}

      {modal?.tipo === 'horas' && (
        <HorasModal item={modal.item} onExpired={onExpired} onClose={() => setModal(null)}
          onDone={(h) => { setModal(null); setOk(h.estado === 'MANTENIMIENTO' ? `${h.codigo_inventario} superó su umbral: se abrió una orden de mantenimiento automática.` : `Horas registradas: ${h.codigo_inventario} suma ${h.horas_uso_acumuladas} h.`); lista.reload() }} />
      )}
      {modal?.tipo === 'historial' && <HistorialModal item={modal.item} onExpired={onExpired} onClose={() => setModal(null)} />}
      {modal?.tipo === 'categorias' && <CategoriasModal user={user} onExpired={onExpired} onClose={() => { setModal(null); lista.reload() }} />}
    </div>
  )
}

function HorasModal({ item, onClose, onDone, onExpired }) {
  const [horas, setHoras] = useState('')
  const [error, setError] = useState('')
  const enviar = async (e) => {
    e.preventDefault()
    const r = await ejecutar(() => api.herramientas.action(item.id, 'registrar_horas', { horas: Number(horas) }), { onExpired, setError })
    if (r) onDone(r)
  }
  return (
    <Modal title={`Registrar horas · ${item.codigo_inventario}`} onClose={onClose}>
      <ErrBanner msg={error} />
      <p className="mb-3 text-sm text-slate-400">Horómetro actual: <b className="text-slate-200">{item.horas_uso_acumuladas} h</b>. Al llegar a {item.horas_proximo_mantenimiento} h se abre automáticamente una orden de mantenimiento preventivo.</p>
      <form onSubmit={enviar} className="space-y-3.5">
        <Field label="Horas trabajadas a sumar *" type="number" min="1" value={horas} onChange={setHoras} placeholder="8" />
        <ModalActions onCancel={onClose} label="Registrar" />
      </form>
    </Modal>
  )
}

function HistorialModal({ item, onClose, onExpired }) {
  const { data, error } = useLoader(() => api.herramientas.detail(item.id, 'historial'), [item.id], onExpired)
  return (
    <Modal title={`Historial · ${item.codigo_inventario} ${item.nombre}`} onClose={onClose} wide>
      <ErrBanner msg={error} />
      <h3 className="mb-2 text-sm font-semibold text-slate-200">Préstamos</h3>
      {data?.prestamos?.length ? (
        <div className="mb-5 divide-y divide-slate-800 rounded-lg border border-slate-800">
          {data.prestamos.map((p) => (
            <div key={p.folio} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
              <span><span className="font-mono text-xs text-amber-300">{p.folio}</span> · {p.contratista} → {p.obra}</span>
              <span className="text-xs text-slate-400">{fecha(p.fecha)} · {p.horas_iniciales} → {p.horas_finales ?? '…'} h {p.devuelto ? '· devuelto' : '· en terreno'}</span>
            </div>
          ))}
        </div>
      ) : <Empty>Nunca ha salido de bodega.</Empty>}
      <h3 className="mb-2 text-sm font-semibold text-slate-200">Mantenimientos</h3>
      {data?.mantenimientos?.length ? (
        <div className="divide-y divide-slate-800 rounded-lg border border-slate-800">
          {data.mantenimientos.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
              <span><span className="font-mono text-xs text-amber-300">{m.codigo_orden}</span> · {m.tipo_display}</span>
              <span className="flex items-center gap-2 text-xs text-slate-400">{fecha(m.fecha_programada)} · {clp(m.costo)} <Badge value={m.estado} options={ESTADOS_MTO} /></span>
            </div>
          ))}
        </div>
      ) : <Empty>Sin mantenimientos registrados.</Empty>}
    </Modal>
  )
}

function CategoriasModal({ user, onClose, onExpired }) {
  const { data, error, setError, reload } = useLoader(() => api.categorias.list(), [], onExpired)
  const [form, setForm] = useState({ nombre: '', descripcion: '', frecuencia_mantenimiento_horas: '100', dias_maximo_prestamo: '15' })
  const [editId, setEditId] = useState(null)

  const guardar = async (e) => {
    e.preventDefault()
    const p = { ...form, frecuencia_mantenimiento_horas: Number(form.frecuencia_mantenimiento_horas), dias_maximo_prestamo: Number(form.dias_maximo_prestamo) }
    const r = await ejecutar(() => (editId ? api.categorias.update(editId, p) : api.categorias.create(p)), { onExpired, setError })
    if (r) { setEditId(null); setForm({ nombre: '', descripcion: '', frecuencia_mantenimiento_horas: '100', dias_maximo_prestamo: '15' }); reload() }
  }
  const eliminar = async (c) => {
    if (!confirm(`¿Eliminar la categoría "${c.nombre}"?`)) return
    await ejecutar(() => api.categorias.remove(c.id), { onExpired, setError, onOk: reload })
  }

  return (
    <Modal title="Categorías de herramientas" onClose={onClose} wide>
      <ErrBanner msg={error} onClose={() => setError('')} />
      <div className="mb-4 divide-y divide-slate-800 rounded-lg border border-slate-800">
        {(data || []).map((c) => (
          <div key={c.id} className="flex items-center justify-between gap-3 px-3 py-2">
            <div>
              <p className="text-sm text-slate-200">{c.nombre} <span className="text-xs text-slate-500">· {c.n_herramientas ?? 0} herramienta(s)</span></p>
              <p className="text-xs text-slate-500">Mantención cada {c.frecuencia_mantenimiento_horas} h · préstamo máx. {c.dias_maximo_prestamo} días</p>
            </div>
            <ActionBtns
              onEdit={() => { setEditId(c.id); setForm({ nombre: c.nombre, descripcion: c.descripcion || '', frecuencia_mantenimiento_horas: String(c.frecuencia_mantenimiento_horas), dias_maximo_prestamo: String(c.dias_maximo_prestamo) }) }}
              onDel={user.is_staff ? () => eliminar(c) : null} />
          </div>
        ))}
        {data && data.length === 0 && <Empty>Aún no hay categorías.</Empty>}
      </div>
      <form onSubmit={guardar} className="space-y-3 rounded-lg border border-slate-800 bg-slate-950/50 p-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{editId ? 'Editar categoría' : 'Nueva categoría'}</p>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Nombre *" value={form.nombre} onChange={(v) => setForm({ ...form, nombre: v })} placeholder="Demolición" />
          <Field label="Mantención cada (h)" type="number" min="1" value={form.frecuencia_mantenimiento_horas} onChange={(v) => setForm({ ...form, frecuencia_mantenimiento_horas: v })} />
          <Field label="Préstamo máx. (días)" type="number" min="1" value={form.dias_maximo_prestamo} onChange={(v) => setForm({ ...form, dias_maximo_prestamo: v })} />
        </div>
        <div className="flex justify-end gap-2">
          {editId && <Btn onClick={() => { setEditId(null); setForm({ nombre: '', descripcion: '', frecuencia_mantenimiento_horas: '100', dias_maximo_prestamo: '15' }) }}>Cancelar edición</Btn>}
          <Btn type="submit" variant="primary">{editId ? 'Guardar' : 'Agregar'}</Btn>
        </div>
      </form>
    </Modal>
  )
}
