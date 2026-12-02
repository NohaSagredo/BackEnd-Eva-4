import { useState } from 'react'
import { ShieldCheck, ShieldX } from 'lucide-react'
import * as api from '../api'
import { CsvBtn, ErrBanner, PageHeader, RefreshBtn, SearchBox, Select, Table, Td, exportarCSV, fechaHora, useLoader } from '../ui'

const MODULOS = [
  ['HERRAMIENTAS', 'Herramientas'], ['PRESTAMOS', 'Préstamos'], ['CONTRATISTAS', 'Contratistas'],
  ['OBRAS', 'Obras'], ['MANTENIMIENTO', 'Mantenimiento'], ['SEGURIDAD', 'Seguridad'],
]

export default function Auditoria({ onExpired }) {
  const [search, setSearch] = useState('')
  const [modulo, setModulo] = useState('')
  const lista = useLoader(() => api.listAuditoria({ search, modulo }), [modulo], onExpired)
  const items = lista.data?.results || []
  const alterados = items.filter((r) => !r.integro).length

  const csv = () => exportarCSV('auditoria', [
    { label: 'Fecha', value: (r) => fechaHora(r.fecha_hora) }, { label: 'Usuario', value: 'usuario_nombre' }, { label: 'Acción', value: 'accion_display' },
    { label: 'Módulo', value: 'modulo_display' }, { label: 'Objeto', value: 'identificador_objeto' }, { label: 'Detalle', value: 'descripcion_detalle' },
    { label: 'IP', value: 'ip_origen' }, { label: 'Hash SHA-256', value: 'hash_integridad' }, { label: 'Íntegro', value: (r) => (r.integro ? 'Sí' : 'NO') },
  ], items)

  return (
    <div>
      <PageHeader title="Bitácora de auditoría" subtitle="Registro inmutable (ISO 27001): quién hizo qué, cuándo y desde qué IP. Solo lectura, solo administradores.">
        <CsvBtn onClick={csv} />
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={search} onChange={setSearch} onEnter={lista.reload} placeholder="Usuario, folio, detalle o hash (Enter)" />
        <Select value={modulo} onChange={setModulo}>
          <option value="">Todos los módulos</option>
          {MODULOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        <RefreshBtn onClick={lista.reload} loading={lista.loading} />
        <span className="text-xs text-slate-500">{lista.data ? `${items.length} de ${lista.data.total} registros` : ''}</span>
      </div>
      <ErrBanner msg={lista.error} onClose={() => lista.setError('')} />
      {lista.data && (
        <div className={`mb-4 flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm ${alterados ? 'border-rose-500/30 bg-rose-500/10 text-rose-300' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'}`}>
          {alterados ? <ShieldX className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
          {alterados ? `${alterados} registro(s) no coinciden con su hash: fueron modificados fuera del sistema.` : 'Integridad verificada: el hash SHA-256 de cada registro coincide con su contenido.'}
        </div>
      )}
      <Table head={['Fecha', 'Usuario / IP', 'Acción', 'Objeto', 'Detalle', 'Hash']} empty={items.length === 0 && 'Sin registros.'} loading={lista.loading}>
        {items.map((r) => (
          <tr key={r.id} className={`transition hover:bg-slate-800/40 ${r.integro ? '' : 'bg-rose-500/5'}`}>
            <Td className="whitespace-nowrap text-xs tabular-nums text-slate-400">{fechaHora(r.fecha_hora)}</Td>
            <Td><div className="text-slate-200">{r.usuario_nombre}</div><div className="font-mono text-xs text-slate-500">{r.ip_origen}</div></Td>
            <Td><div className="text-xs text-slate-200">{r.accion_display}</div><div className="text-xs text-slate-500">{r.modulo_display}</div></Td>
            <Td className="font-mono text-xs text-amber-300">{r.identificador_objeto}</Td>
            <Td className="max-w-md text-xs text-slate-300">{r.descripcion_detalle}</Td>
            <Td className="font-mono text-xs" title={r.hash_integridad}>
              <span className={r.integro ? 'text-emerald-400' : 'text-rose-400'}>{r.integro ? '✓' : '✗'}</span> <span className="text-slate-500">{r.hash_integridad.slice(0, 10)}…</span>
            </Td>
          </tr>
        ))}
      </Table>
    </div>
  )
}
