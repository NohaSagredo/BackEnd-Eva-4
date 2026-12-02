import * as api from '../api'
import { ErrBanner, PageHeader, RefreshBtn, Table, Td, fechaHora, useLoader } from '../ui'

const TONO = {
  Administrador: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  'Jefe de bodega': 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  Operador: 'border-slate-600 bg-slate-800 text-slate-300',
}

export default function Usuarios({ onExpired }) {
  const lista = useLoader(() => api.usuarios.list(), [], onExpired)
  const items = lista.data || []
  return (
    <div>
      <PageHeader title="Usuarios y roles" subtitle="Las contraseñas no se muestran: Django solo guarda su hash Argon2, que no se puede revertir.">
        <RefreshBtn onClick={lista.reload} loading={lista.loading} />
      </PageHeader>
      <ErrBanner msg={lista.error} onClose={() => lista.setError('')} />
      <div className="mb-4 grid gap-3 text-xs text-slate-400 sm:grid-cols-3">
        <p className="rounded-lg border border-slate-800 bg-slate-900/70 p-3"><b className="text-amber-300">Administrador</b> (superusuario): todo lo del jefe de bodega más el panel de administración de Django.</p>
        <p className="rounded-lg border border-slate-800 bg-slate-900/70 p-3"><b className="text-sky-300">Jefe de bodega</b> (staff): ve todos los préstamos, elimina, bloquea contratistas y ve la auditoría.</p>
        <p className="rounded-lg border border-slate-800 bg-slate-900/70 p-3"><b className="text-slate-200">Operador</b>: crea y edita; solo ve sus despachos; no elimina (403).</p>
      </div>
      <Table head={['ID', 'Usuario', 'Email', 'Rol', 'Alta', 'Último acceso web']} empty={items.length === 0 && 'Sin usuarios.'} loading={lista.loading}>
        {items.map((u) => (
          <tr key={u.id} className="transition hover:bg-slate-800/40">
            <Td className="tabular-nums text-slate-500">{u.id}</Td>
            <Td className="font-medium text-slate-100">{u.username}{!u.is_active && <span className="ml-2 text-xs text-rose-300">(inactivo)</span>}</Td>
            <Td className="text-slate-300">{u.email || '—'}</Td>
            <Td><span className={`rounded-md border px-2 py-0.5 text-xs ${TONO[u.rol]}`}>{u.rol}</span></Td>
            <Td className="text-xs text-slate-400">{fechaHora(u.date_joined)}</Td>
            <Td className="text-xs text-slate-400">{fechaHora(u.last_login)}</Td>
          </tr>
        ))}
      </Table>
    </div>
  )
}
