import { useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import * as api from '../api'
import { ErrBanner, IconBtn, OkBanner, PageHeader, RefreshBtn, Select, Table, Td, ejecutar, fechaHora, useLoader } from '../ui'

export default function Alertas({ user, onExpired }) {
  const [resuelta, setResuelta] = useState('false')
  const lista = useLoader(async () => {
    await api.getDashboard() // fuerza la evaluación de morosidad antes de listar
    return api.alertas.list({ resuelta })
  }, [resuelta], onExpired)
  const items = lista.data || []
  const [ok, setOk] = useState('')

  const resolver = async (a) => {
    if (!confirm(`¿Regularizar la alerta de ${a.contratista_nombre}? Si no tiene otras alertas, el contratista vuelve a quedar habilitado.`)) return
    await ejecutar(() => api.alertas.action(a.id, 'resolver'), { onExpired, setError: lista.setError, onOk: (r) => { setOk(`Alerta resuelta. Contratista: ${r.contratista_estado}.`); lista.reload() } })
  }

  return (
    <div>
      <PageHeader title="Alertas de morosidad" subtitle="Se generan solas cuando un préstamo pasa su fecha de devolución; el contratista queda bloqueado para nuevos despachos.">
        <Select value={resuelta} onChange={setResuelta}>
          <option value="false">Pendientes</option><option value="true">Resueltas</option><option value="">Todas</option>
        </Select>
        <RefreshBtn onClick={lista.reload} loading={lista.loading} />
      </PageHeader>
      <OkBanner msg={ok} onClose={() => setOk('')} />
      <ErrBanner msg={lista.error} onClose={() => lista.setError('')} />
      {!user.is_staff && <p className="mb-3 text-xs text-slate-500">Solo un administrador puede regularizar alertas. Lo normal es registrar la devolución del préstamo, que las resuelve automáticamente.</p>}
      <Table head={['Contratista', 'Préstamo', { label: 'Atraso', right: true }, 'Gravedad', 'Generada', 'Estado', { label: '', right: true }]} empty={items.length === 0 && 'Sin alertas para este filtro.'} loading={lista.loading}>
        {items.map((a) => (
          <tr key={a.id} className="transition hover:bg-slate-800/40">
            <Td><div className="text-slate-100">{a.contratista_nombre}</div><div className="font-mono text-xs text-slate-500">{a.contratista_rut}</div></Td>
            <Td className="font-mono text-xs text-amber-300">{a.prestamo_folio}</Td>
            <Td className="text-right tabular-nums text-rose-300">{a.dias_retraso} día(s)</Td>
            <Td className="text-xs text-slate-300">{a.gravedad_display}</Td>
            <Td className="text-xs text-slate-400">{fechaHora(a.fecha_generacion)}</Td>
            <Td>{a.resuelta
              ? <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-300">Resuelta {fechaHora(a.fecha_resolucion)}</span>
              : <span className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-xs text-rose-300">Pendiente</span>}</Td>
            <Td className="text-right">{!a.resuelta && user.is_staff && <IconBtn icon={CheckCircle2} title="Regularizar" tone="emerald" onClick={() => resolver(a)} />}</Td>
          </tr>
        ))}
      </Table>
    </div>
  )
}
