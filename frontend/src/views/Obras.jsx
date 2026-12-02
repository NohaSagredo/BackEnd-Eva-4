import { useState } from 'react'
import { Plus } from 'lucide-react'
import * as api from '../api'
import { ActionBtns, Btn, CsvBtn, ErrBanner, Field, Modal, ModalActions, OkBanner, PageHeader, RefreshBtn, SearchBox, Select, Table, Td, ejecutar, exportarCSV, fecha, hoyISO, sumarDias, useLoader } from '../ui'

const vacia = () => ({ codigo: '', nombre: '', direccion: '', supervisor_nombre: '', supervisor_telefono: '', fecha_inicio: hoyISO(), fecha_estimada_cierre: sumarDias(180), activa: true })

export default function Obras({ user, onExpired }) {
  const [search, setSearch] = useState('')
  const [activa, setActiva] = useState('')
  const lista = useLoader(() => api.obras.list({ search, activa }), [activa], onExpired)
  const items = lista.data || []
  const [ok, setOk] = useState('')
  const [modal, setModal] = useState(null)
  const [form, setForm] = useState(vacia())
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const abrir = (o) => {
    setError('')
    setForm(o ? { codigo: o.codigo, nombre: o.nombre, direccion: o.direccion, supervisor_nombre: o.supervisor_nombre, supervisor_telefono: o.supervisor_telefono, fecha_inicio: o.fecha_inicio, fecha_estimada_cierre: o.fecha_estimada_cierre, activa: o.activa } : vacia())
    setModal({ item: o })
  }
  const guardar = async (e) => {
    e.preventDefault(); setSaving(true)
    const r = await ejecutar(() => (modal.item ? api.obras.update(modal.item.id, form) : api.obras.create(form)), { onExpired, setError })
    setSaving(false)
    if (r) { setModal(null); setOk(`Obra ${r.codigo} guardada.`); lista.reload() }
  }
  const eliminar = async (o) => {
    if (!confirm(`¿Eliminar la obra "${o.nombre}"?`)) return
    await ejecutar(() => api.obras.remove(o.id), { onExpired, setError: lista.setError, onOk: () => { setOk('Obra eliminada.'); lista.reload() } })
  }
  const csv = () => exportarCSV('obras', [
    { label: 'Código', value: 'codigo' }, { label: 'Nombre', value: 'nombre' }, { label: 'Dirección', value: 'direccion' },
    { label: 'Supervisor', value: 'supervisor_nombre' }, { label: 'Teléfono', value: 'supervisor_telefono' }, { label: 'Inicio', value: 'fecha_inicio' },
    { label: 'Cierre estimado', value: 'fecha_estimada_cierre' }, { label: 'Activa', value: (o) => (o.activa ? 'Sí' : 'No') }, { label: 'Herramientas en obra', value: 'n_herramientas' },
  ], items)

  return (
    <div>
      <PageHeader title="Obras y faenas" subtitle="Proyectos que reciben herramientas.">
        <CsvBtn onClick={csv} />
        <Btn variant="primary" icon={Plus} onClick={() => abrir(null)}>Nueva obra</Btn>
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={search} onChange={setSearch} onEnter={lista.reload} placeholder="Código, nombre o supervisor (Enter)" />
        <Select value={activa} onChange={setActiva}>
          <option value="">Todas</option><option value="true">En operación</option><option value="false">Cerradas</option>
        </Select>
        <RefreshBtn onClick={lista.reload} loading={lista.loading} />
      </div>
      <OkBanner msg={ok} onClose={() => setOk('')} />
      <ErrBanner msg={lista.error} onClose={() => lista.setError('')} />
      <Table head={['Código', 'Obra', 'Supervisor', 'Plazo', { label: 'Herramientas', right: true }, 'Estado', { label: 'Acciones', right: true }]} empty={items.length === 0 && 'Sin obras registradas.'} loading={lista.loading}>
        {items.map((o) => (
          <tr key={o.id} className="transition hover:bg-slate-800/40">
            <Td className="whitespace-nowrap font-mono text-xs text-amber-300">{o.codigo}</Td>
            <Td><div className="text-slate-100">{o.nombre}</div><div className="text-xs text-slate-400">{o.direccion}</div></Td>
            <Td><div className="text-slate-200">{o.supervisor_nombre}</div><div className="text-xs text-slate-400">{o.supervisor_telefono}</div></Td>
            <Td className="text-xs tabular-nums text-slate-300">{fecha(o.fecha_inicio)} → {fecha(o.fecha_estimada_cierre)}</Td>
            <Td className="text-right tabular-nums text-slate-200">{o.n_herramientas ?? 0}</Td>
            <Td>{o.activa ? <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-300">En operación</span> : <span className="rounded-md border border-slate-600 px-2 py-0.5 text-xs text-slate-400">Cerrada</span>}</Td>
            <Td className="text-right"><ActionBtns onEdit={() => abrir(o)} onDel={user.is_staff ? () => eliminar(o) : null} /></Td>
          </tr>
        ))}
      </Table>

      {modal && (
        <Modal title={modal.item ? `Editar ${modal.item.codigo}` : 'Nueva obra'} onClose={() => setModal(null)}>
          <ErrBanner msg={error} />
          <form onSubmit={guardar} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Código *" value={form.codigo} onChange={(v) => setForm({ ...form, codigo: v })} placeholder="OBR-001" />
              <Field label="Nombre *" value={form.nombre} onChange={(v) => setForm({ ...form, nombre: v })} placeholder="Edificio Araucanía" />
            </div>
            <Field label="Dirección *" value={form.direccion} onChange={(v) => setForm({ ...form, direccion: v })} placeholder="Av. Alemania 1200, Temuco" />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Supervisor *" value={form.supervisor_nombre} onChange={(v) => setForm({ ...form, supervisor_nombre: v })} />
              <Field label="Teléfono *" value={form.supervisor_telefono} onChange={(v) => setForm({ ...form, supervisor_telefono: v })} placeholder="+56911112222" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Inicio *" type="date" value={form.fecha_inicio} onChange={(v) => setForm({ ...form, fecha_inicio: v })} />
              <Field label="Cierre estimado *" type="date" value={form.fecha_estimada_cierre} onChange={(v) => setForm({ ...form, fecha_estimada_cierre: v })} />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={form.activa} onChange={(e) => setForm({ ...form, activa: e.target.checked })} className="accent-amber-500" />Obra en operación (puede recibir despachos)</label>
            <ModalActions onCancel={() => setModal(null)} saving={saving} label={modal.item ? 'Guardar cambios' : 'Crear obra'} />
          </form>
        </Modal>
      )}
    </div>
  )
}
