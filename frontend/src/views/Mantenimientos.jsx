import { useEffect, useState } from 'react'
import { CheckCircle2, Plus, XCircle } from 'lucide-react'
import * as api from '../api'
import { Badge, Btn, CsvBtn, ErrBanner, ESTADOS_MTO, Field, IconBtn, Modal, ModalActions, OkBanner, PageHeader, RefreshBtn, SearchBox, Select, SelectField, Table, Td, TIPOS_MTO, clp, ejecutar, exportarCSV, fecha, hoyISO, useLoader } from '../ui'

export default function Mantenimientos({ onExpired, intent, clearIntent }) {
  const [search, setSearch] = useState('')
  const [estado, setEstado] = useState('')
  const lista = useLoader(() => api.mantenimientos.list({ search, estado }), [estado], onExpired)
  const items = lista.data || []
  const [ok, setOk] = useState('')
  const [modal, setModal] = useState(null)

  useEffect(() => {
    if (intent === 'nuevo') { setModal({ tipo: 'nuevo' }); clearIntent() }
  }, [intent]) // eslint-disable-line react-hooks/exhaustive-deps

  const cancelar = async (m) => {
    if (!confirm(`¿Cancelar la orden ${m.codigo_orden}? La herramienta vuelve a estar disponible si no tiene otra orden abierta.`)) return
    await ejecutar(() => api.mantenimientos.action(m.id, 'cancelar'), { onExpired, setError: lista.setError, onOk: () => { setOk(`Orden ${m.codigo_orden} cancelada.`); lista.reload() } })
  }
  const csv = () => exportarCSV('mantenimientos', [
    { label: 'Orden', value: 'codigo_orden' }, { label: 'Herramienta', value: 'herramienta_codigo' }, { label: 'Nombre', value: 'herramienta_nombre' },
    { label: 'Tipo', value: 'tipo_display' }, { label: 'Estado', value: 'estado_display' }, { label: 'Horómetro', value: 'horas_al_momento' },
    { label: 'Programada', value: 'fecha_programada' }, { label: 'Ejecutada', value: 'fecha_ejecucion' }, { label: 'Técnico', value: 'tecnico_responsable' },
    { label: 'Costo', value: 'costo' }, { label: 'Trabajo', value: 'descripcion_trabajo' }, { label: 'Repuestos', value: 'repuestos_utilizados' },
  ], items)

  const abiertas = items.filter((m) => m.estado === 'PROGRAMADO' || m.estado === 'EN_PROCESO').length
  const costoTotal = items.filter((m) => m.estado === 'COMPLETADO').reduce((s, m) => s + Number(m.costo || 0), 0)

  return (
    <div>
      <PageHeader title="Mantenimiento" subtitle={`${abiertas} orden(es) abierta(s) · ${clp(costoTotal)} invertidos en órdenes completadas.`}>
        <CsvBtn onClick={csv} />
        <Btn variant="primary" icon={Plus} onClick={() => setModal({ tipo: 'nuevo' })}>Nueva orden</Btn>
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={search} onChange={setSearch} onEnter={lista.reload} placeholder="Orden, herramienta o técnico (Enter)" />
        <Select value={estado} onChange={setEstado}>
          <option value="">Todos los estados</option>
          {ESTADOS_MTO.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
        </Select>
        <RefreshBtn onClick={lista.reload} loading={lista.loading} />
      </div>
      <OkBanner msg={ok} onClose={() => setOk('')} />
      <ErrBanner msg={lista.error} onClose={() => lista.setError('')} />
      <Table head={['Orden', 'Herramienta', 'Tipo / trabajo', 'Fechas', { label: 'Costo', right: true }, 'Estado', { label: 'Acciones', right: true }]} empty={items.length === 0 && 'Sin órdenes de mantenimiento.'} loading={lista.loading}>
        {items.map((m) => {
          const abierta = m.estado === 'PROGRAMADO' || m.estado === 'EN_PROCESO'
          return (
            <tr key={m.id} className="transition hover:bg-slate-800/40">
              <Td className="font-mono text-xs text-amber-300">{m.codigo_orden}</Td>
              <Td><div className="text-slate-100">{m.herramienta_codigo}</div><div className="text-xs text-slate-400">{m.herramienta_nombre} · {m.horas_al_momento} h</div></Td>
              <Td><div className="text-slate-200">{m.tipo_display}</div><div className="max-w-xs text-xs text-slate-400">{m.descripcion_trabajo}</div><div className="text-xs text-slate-500">{m.tecnico_responsable}</div></Td>
              <Td className="text-xs tabular-nums text-slate-300">Prog. {fecha(m.fecha_programada)}{m.fecha_ejecucion && <div>Ejec. {fecha(m.fecha_ejecucion)}</div>}</Td>
              <Td className="text-right tabular-nums text-slate-200">{clp(m.costo)}</Td>
              <Td><Badge value={m.estado} options={ESTADOS_MTO} /></Td>
              <Td className="text-right">
                {abierta && (
                  <div className="inline-flex gap-1.5">
                    <IconBtn icon={CheckCircle2} title="Finalizar" tone="emerald" onClick={() => setModal({ tipo: 'finalizar', item: m })} />
                    <IconBtn icon={XCircle} title="Cancelar" tone="rose" onClick={() => cancelar(m)} />
                  </div>
                )}
              </Td>
            </tr>
          )
        })}
      </Table>

      {modal?.tipo === 'nuevo' && <NuevaOrden onExpired={onExpired} onClose={() => setModal(null)} onDone={(m) => { setModal(null); setOk(`Orden ${m.codigo_orden} creada: ${m.herramienta_codigo} queda en taller.`); lista.reload() }} />}
      {modal?.tipo === 'finalizar' && <Finalizar orden={modal.item} onExpired={onExpired} onClose={() => setModal(null)} onDone={(m) => { setModal(null); setOk(`Orden ${m.codigo_orden} completada: ${m.herramienta_codigo} vuelve a estar disponible.`); lista.reload() }} />}
    </div>
  )
}

function NuevaOrden({ onClose, onDone, onExpired }) {
  const herr = useLoader(() => api.herramientas.list(), [], onExpired)
  const elegibles = (herr.data || []).filter((h) => h.estado === 'DISPONIBLE' || h.estado === 'MANTENIMIENTO')
  const [form, setForm] = useState({ herramienta: '', tipo: 'PREVENTIVO', fecha_programada: hoyISO(), tecnico_responsable: 'Taller Central BuildCorp', costo: '0', descripcion_trabajo: '', repuestos_utilizados: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const enviar = async (e) => {
    e.preventDefault(); setSaving(true)
    const r = await ejecutar(() => api.mantenimientos.create({ ...form, herramienta: Number(form.herramienta) }), { onExpired, setError })
    setSaving(false)
    if (r) onDone(r)
  }
  return (
    <Modal title="Nueva orden de mantenimiento" onClose={onClose}>
      <ErrBanner msg={error || herr.error} />
      <form onSubmit={enviar} className="space-y-3.5">
        <SelectField label="Herramienta * (solo las que están en bodega)" value={form.herramienta} onChange={(v) => setForm({ ...form, herramienta: v })}
          options={elegibles.map((h) => ({ value: h.id, label: `${h.codigo_inventario} · ${h.nombre} (${h.horas_uso_acumuladas} h)` }))} />
        <div className="grid grid-cols-2 gap-3">
          <SelectField label="Tipo *" value={form.tipo} onChange={(v) => setForm({ ...form, tipo: v })} options={TIPOS_MTO} />
          <Field label="Fecha programada *" type="date" value={form.fecha_programada} onChange={(v) => setForm({ ...form, fecha_programada: v })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Técnico / taller *" value={form.tecnico_responsable} onChange={(v) => setForm({ ...form, tecnico_responsable: v })} />
          <Field label="Costo estimado (CLP)" type="number" min="0" value={form.costo} onChange={(v) => setForm({ ...form, costo: v })} required={false} />
        </div>
        <Field label="Trabajo a realizar *" type="textarea" value={form.descripcion_trabajo} onChange={(v) => setForm({ ...form, descripcion_trabajo: v })} placeholder="Cambio de carbones y lubricación" />
        <ModalActions onCancel={onClose} saving={saving} label="Crear orden" />
      </form>
    </Modal>
  )
}

function Finalizar({ orden, onClose, onDone, onExpired }) {
  const [form, setForm] = useState({ costo: String(orden.costo || 0), nuevas_horas_proximo: '100', repuestos_utilizados: orden.repuestos_utilizados || '' })
  const [error, setError] = useState('')
  const enviar = async (e) => {
    e.preventDefault()
    const r = await ejecutar(() => api.mantenimientos.action(orden.id, 'finalizar', { ...form, costo: Number(form.costo), nuevas_horas_proximo: Number(form.nuevas_horas_proximo) }), { onExpired, setError })
    if (r) onDone(r)
  }
  return (
    <Modal title={`Finalizar ${orden.codigo_orden}`} onClose={onClose}>
      <ErrBanner msg={error} />
      <form onSubmit={enviar} className="space-y-3.5">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Costo final (CLP) *" type="number" min="0" value={form.costo} onChange={(v) => setForm({ ...form, costo: v })} />
          <Field label="Próxima mantención en (h) *" type="number" min="1" value={form.nuevas_horas_proximo} onChange={(v) => setForm({ ...form, nuevas_horas_proximo: v })} hint={`Desde las ${orden.horas_al_momento} h actuales.`} />
        </div>
        <Field label="Repuestos utilizados" type="textarea" value={form.repuestos_utilizados} onChange={(v) => setForm({ ...form, repuestos_utilizados: v })} required={false} />
        <ModalActions onCancel={onClose} label="Finalizar y liberar herramienta" />
      </form>
    </Modal>
  )
}
