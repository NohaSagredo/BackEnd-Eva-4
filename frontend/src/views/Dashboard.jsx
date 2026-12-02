import { AlertTriangle, Building2, ClipboardList, HardHat, PackageCheck, ShieldAlert, Wrench } from 'lucide-react'
import * as api from '../api'
import { Badge, Empty, ErrBanner, ESTADOS_MTO, ESTADOS_PREST, PageHeader, RefreshBtn, Stat, clp, fecha, useLoader } from '../ui'

export default function Dashboard({ user, onExpired, go }) {
  const { data, loading, error, setError, reload } = useLoader(() => api.getDashboard(), [], onExpired)
  const h = data?.herramientas || {}
  const p = data?.prestamos || {}
  const pct = (n) => (h.total ? Math.round((n / h.total) * 100) : 0)

  return (
    <div>
      <PageHeader title={`Hola, ${user.username}`} subtitle="Estado general de bodega, préstamos y mantenimiento.">
        <RefreshBtn onClick={reload} loading={loading} />
      </PageHeader>
      <ErrBanner msg={error} onClose={() => setError('')} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Herramientas" value={h.total ?? '—'} icon={Wrench} hint={`Valor ${clp(h.valor_total)}`} onClick={() => go('herramientas')} />
        <Stat label="Disponibles" value={h.disponibles ?? '—'} icon={PackageCheck} tone="emerald" hint={`${pct(h.disponibles)} % del inventario`} onClick={() => go('herramientas')} />
        <Stat label="Préstamos activos" value={p.activos ?? '—'} icon={ClipboardList} tone="sky" hint={p.vencen_hoy ? `${p.vencen_hoy} vencen hoy` : 'Ninguno vence hoy'} onClick={() => go('prestamos')} />
        <Stat label="Morosos" value={p.morosos ?? '—'} icon={ShieldAlert} tone="rose" hint={`${data?.contratistas?.bloqueados ?? 0} contratistas bloqueados`} onClick={() => go('alertas')} />
      </div>

      {/* Distribución del inventario */}
      <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
          <span className="font-medium uppercase tracking-wider">Distribución del inventario</span>
          <span>{data?.obras_activas ?? 0} obras activas · {data?.contratistas?.total ?? 0} contratistas</span>
        </div>
        <div className="flex h-3 overflow-hidden rounded-full bg-slate-800">
          <div className="bg-emerald-500" style={{ width: `${pct(h.disponibles)}%` }} title="Disponibles" />
          <div className="bg-sky-500" style={{ width: `${pct(h.en_uso)}%` }} title="En obra" />
          <div className="bg-amber-500" style={{ width: `${pct(h.mantenimiento)}%` }} title="Mantenimiento" />
          <div className="bg-rose-500" style={{ width: `${pct(h.baja)}%` }} title="Dado de baja" />
        </div>
        <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-400">
          <Leyenda color="bg-emerald-500" label="Disponibles" n={h.disponibles} />
          <Leyenda color="bg-sky-500" label="En obra" n={h.en_uso} />
          <Leyenda color="bg-amber-500" label="Mantenimiento" n={h.mantenimiento} />
          <Leyenda color="bg-rose-500" label="Dadas de baja" n={h.baja} />
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Últimos despachos" icon={HardHat} action={() => go('prestamos')}>
          {data?.ultimos_prestamos?.length ? data.ultimos_prestamos.map((pr) => (
            <div key={pr.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm text-slate-200"><span className="font-mono text-xs text-amber-300">{pr.codigo_prestamo}</span> · {pr.contratista_nombre}</p>
                <p className="truncate text-xs text-slate-500">{pr.obra_nombre} · {pr.items?.length || 0} herramienta(s) · devuelve {fecha(pr.fecha_pactada_devolucion)}</p>
              </div>
              <Badge value={pr.estado} options={ESTADOS_PREST} />
            </div>
          )) : <Empty>Sin préstamos registrados.</Empty>}
        </Panel>

        <Panel title="Alertas de morosidad" icon={AlertTriangle} action={() => go('alertas')}>
          {data?.alertas_pendientes?.length ? data.alertas_pendientes.map((a) => (
            <div key={a.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm text-slate-200">{a.contratista_nombre}</p>
                <p className="truncate text-xs text-slate-500">Préstamo {a.prestamo_folio} · {a.dias_retraso} día(s) de atraso</p>
              </div>
              <span className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-xs text-rose-300">{a.gravedad}</span>
            </div>
          )) : <Empty>Sin alertas pendientes. Todos los préstamos están al día.</Empty>}
        </Panel>

        <Panel title="Mantenimientos abiertos" icon={Building2} action={() => go('mantenimientos')}>
          {data?.mantenimientos_pendientes?.length ? data.mantenimientos_pendientes.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm text-slate-200"><span className="font-mono text-xs text-amber-300">{m.herramienta_codigo}</span> · {m.herramienta_nombre}</p>
                <p className="truncate text-xs text-slate-500">{m.tipo_display} · {m.tecnico_responsable} · {fecha(m.fecha_programada)}</p>
              </div>
              <Badge value={m.estado} options={ESTADOS_MTO} />
            </div>
          )) : <Empty>No hay herramientas en taller.</Empty>}
        </Panel>

        <Panel title="Accesos rápidos" icon={ClipboardList}>
          <div className="grid grid-cols-2 gap-2 py-2">
            <Quick label="Nuevo despacho" onClick={() => go('prestamos', 'nuevo')} />
            <Quick label="Registrar devolución" onClick={() => go('prestamos')} />
            <Quick label="Nueva herramienta" onClick={() => go('herramientas', 'nuevo')} />
            <Quick label="Orden de mantenimiento" onClick={() => go('mantenimientos', 'nuevo')} />
          </div>
        </Panel>
      </div>
    </div>
  )
}

function Leyenda({ color, label, n }) {
  return <span className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-sm ${color}`} />{label}: <span className="tabular-nums text-slate-300">{n ?? 0}</span></span>
}

function Panel({ title, icon: Icon, children, action }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
      <div className="mb-1 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-200"><Icon className="h-4 w-4 text-amber-400" />{title}</h3>
        {action && <button type="button" onClick={action} className="cursor-pointer text-xs text-amber-300 hover:text-amber-200">Ver todo →</button>}
      </div>
      <div className="divide-y divide-slate-800">{children}</div>
    </div>
  )
}

function Quick({ label, onClick }) {
  return (
    <button type="button" onClick={onClick} className="cursor-pointer rounded-lg border border-slate-700 bg-slate-950 px-3 py-3 text-left text-sm text-slate-200 hover:border-amber-500/50 hover:text-amber-300">
      {label}
    </button>
  )
}
