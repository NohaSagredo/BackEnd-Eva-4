import { useState } from 'react'
import { Lock, Plus, Unlock } from 'lucide-react'
import * as api from '../api'
import { ActionBtns, Badge, Btn, CsvBtn, ErrBanner, ESTADOS_CONTR, Field, IconBtn, Modal, ModalActions, OkBanner, PageHeader, RefreshBtn, SearchBox, Select, Table, Td, ejecutar, exportarCSV, fechaHora, useLoader } from '../ui'

const vacio = { rut: '', razon_social: '', representante_legal: '', email: '', telefono: '' }

export default function Contratistas({ user, onExpired }) {
  const [search, setSearch] = useState('')
  const [estado, setEstado] = useState('')
  const lista = useLoader(() => api.contratistas.list({ search, estado }), [estado], onExpired)
  const items = lista.data || []
  const [ok, setOk] = useState('')
  const [modal, setModal] = useState(null)
  const [form, setForm] = useState(vacio)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const abrir = (c) => {
    setError('')
    setForm(c ? { rut: c.rut, razon_social: c.razon_social, representante_legal: c.representante_legal, email: c.email, telefono: c.telefono } : vacio)
    setModal({ tipo: 'form', item: c })
  }
  const guardar = async (e) => {
    e.preventDefault(); setSaving(true)
    const r = await ejecutar(() => (modal.item ? api.contratistas.update(modal.item.id, form) : api.contratistas.create(form)), { onExpired, setError })
    setSaving(false)
    if (r) { setModal(null); setOk(`Contratista ${r.razon_social} guardado.`); lista.reload() }
  }
  const eliminar = async (c) => {
    if (!confirm(`¿Eliminar a "${c.razon_social}"?`)) return
    await ejecutar(() => api.contratistas.remove(c.id), { onExpired, setError: lista.setError, onOk: () => { setOk('Contratista eliminado.'); lista.reload() } })
  }
  const bloquear = async (e) => {
    e.preventDefault(); setSaving(true)
    const r = await ejecutar(() => api.contratistas.action(modal.item.id, 'bloquear', { motivo: form.motivo }), { onExpired, setError })
    setSaving(false)
    if (r) { setModal(null); setOk(`${r.razon_social} quedó bloqueado: no podrá recibir nuevos despachos.`); lista.reload() }
  }
  const desbloquear = async (c) => {
    if (!confirm(`¿Habilitar nuevamente a "${c.razon_social}"? Se resolverán sus alertas de morosidad abiertas.`)) return
    await ejecutar(() => api.contratistas.action(c.id, 'desbloquear'), { onExpired, setError: lista.setError, onOk: () => { setOk(`${c.razon_social} habilitado.`); lista.reload() } })
  }
  const csv = () => exportarCSV('contratistas', [
    { label: 'RUT', value: 'rut' }, { label: 'Razón social', value: 'razon_social' }, { label: 'Representante', value: 'representante_legal' },
    { label: 'Email', value: 'email' }, { label: 'Teléfono', value: 'telefono' }, { label: 'Estado', value: 'estado_display' }, { label: 'Motivo bloqueo', value: 'motivo_bloqueo' },
  ], items)

  return (
    <div>
      <PageHeader title="Contratistas" subtitle={`Empresas que retiran herramientas.${user.is_staff ? ' Como administrador puedes bloquear y habilitar.' : ''}`}>
        <CsvBtn onClick={csv} />
        <Btn variant="primary" icon={Plus} onClick={() => abrir(null)}>Nuevo contratista</Btn>
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={search} onChange={setSearch} onEnter={lista.reload} placeholder="RUT, razón social o representante (Enter)" />
        <Select value={estado} onChange={setEstado}>
          <option value="">Todos los estados</option>
          {ESTADOS_CONTR.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
        </Select>
        <RefreshBtn onClick={lista.reload} loading={lista.loading} />
      </div>
      <OkBanner msg={ok} onClose={() => setOk('')} />
      <ErrBanner msg={lista.error} onClose={() => lista.setError('')} />
      <Table head={['RUT', 'Razón social', 'Contacto', 'Estado', { label: 'Acciones', right: true }]} empty={items.length === 0 && 'Sin contratistas registrados.'} loading={lista.loading}>
        {items.map((c) => (
          <tr key={c.id} className="transition hover:bg-slate-800/40">
            <Td className="whitespace-nowrap font-mono text-xs text-amber-300">{c.rut}</Td>
            <Td><div className="text-slate-100">{c.razon_social}</div><div className="text-xs text-slate-400">{c.representante_legal}</div></Td>
            <Td><div className="text-slate-300">{c.email}</div><div className="text-xs text-slate-400">{c.telefono}</div></Td>
            <Td>
              <Badge value={c.estado} options={ESTADOS_CONTR} />
              {c.motivo_bloqueo && <div className="mt-1 max-w-xs text-xs text-slate-500">{c.motivo_bloqueo} · {fechaHora(c.fecha_bloqueo)}</div>}
            </Td>
            <Td className="text-right">
              <ActionBtns onEdit={() => abrir(c)} onDel={user.is_staff ? () => eliminar(c) : null}>
                {user.is_staff && (c.estado === 'HABILITADO'
                  ? <IconBtn icon={Lock} title="Bloquear" tone="rose" onClick={() => { setError(''); setForm({ motivo: '' }); setModal({ tipo: 'bloquear', item: c }) }} />
                  : <IconBtn icon={Unlock} title="Habilitar" tone="emerald" onClick={() => desbloquear(c)} />)}
              </ActionBtns>
            </Td>
          </tr>
        ))}
      </Table>

      {modal?.tipo === 'form' && (
        <Modal title={modal.item ? `Editar ${modal.item.razon_social}` : 'Nuevo contratista'} onClose={() => setModal(null)}>
          <ErrBanner msg={error} />
          <form onSubmit={guardar} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <Field label="RUT empresa *" value={form.rut} onChange={(v) => setForm({ ...form, rut: v })} placeholder="76.123.456-7" />
              <Field label="Razón social *" value={form.razon_social} onChange={(v) => setForm({ ...form, razon_social: v })} placeholder="Constructora Sur Ltda." />
            </div>
            <Field label="Representante legal *" value={form.representante_legal} onChange={(v) => setForm({ ...form, representante_legal: v })} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Email *" type="email" value={form.email} onChange={(v) => setForm({ ...form, email: v })} />
              <Field label="Teléfono *" value={form.telefono} onChange={(v) => setForm({ ...form, telefono: v })} />
            </div>
            <ModalActions onCancel={() => setModal(null)} saving={saving} label={modal.item ? 'Guardar cambios' : 'Crear contratista'} />
          </form>
        </Modal>
      )}
      {modal?.tipo === 'bloquear' && (
        <Modal title={`Bloquear ${modal.item.razon_social}`} onClose={() => setModal(null)}>
          <ErrBanner msg={error} />
          <p className="mb-3 text-sm text-slate-400">Un contratista bloqueado no puede recibir nuevos despachos. La acción queda en la bitácora de auditoría.</p>
          <form onSubmit={bloquear} className="space-y-3.5">
            <Field label="Motivo *" type="textarea" value={form.motivo} onChange={(v) => setForm({ ...form, motivo: v })} placeholder="Daño reiterado de equipos, incumplimiento de póliza..." />
            <ModalActions onCancel={() => setModal(null)} saving={saving} label="Bloquear" />
          </form>
        </Modal>
      )}
    </div>
  )
}
