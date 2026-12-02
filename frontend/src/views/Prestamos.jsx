import { useEffect, useMemo, useState } from 'react'
import { Eye, PackageCheck, Plus, Printer, Undo2 } from 'lucide-react'
import * as api from '../api'
import {
  ActionBtns, Badge, Btn, CsvBtn, ErrBanner, ESTADOS_PREST, Field, IconBtn, Modal, ModalActions, OkBanner, PageHeader,
  RefreshBtn, SearchBox, Select, SelectField, SignaturePad, Table, Td, clp, ejecutar, exportarCSV, fecha, fechaHora, sumarDias, useLoader,
} from '../ui'

export default function Prestamos({ user, onExpired, intent, clearIntent }) {
  const [search, setSearch] = useState('')
  const [estado, setEstado] = useState('')
  const lista = useLoader(() => api.prestamos.list({ search, estado, ordering: '-fecha_prestamo' }), [estado], onExpired)
  const items = lista.data || []
  const [ok, setOk] = useState('')
  const [modal, setModal] = useState(null)

  useEffect(() => {
    if (intent === 'nuevo') { setModal({ tipo: 'nuevo' }); clearIntent() }
  }, [intent]) // eslint-disable-line react-hooks/exhaustive-deps

  const eliminar = async (p) => {
    if (!confirm(`¿Eliminar el préstamo cerrado ${p.codigo_prestamo}?`)) return
    await ejecutar(() => api.prestamos.remove(p.id), { onExpired, setError: lista.setError, onOk: () => { setOk('Préstamo eliminado.'); lista.reload() } })
  }

  const csv = () => exportarCSV('prestamos', [
    { label: 'Folio', value: 'codigo_prestamo' }, { label: 'Contratista', value: 'contratista_nombre' }, { label: 'Obra', value: 'obra_nombre' },
    { label: 'Herramientas', value: (p) => p.items.map((i) => i.herramienta_codigo).join(' ') },
    { label: 'Salida', value: (p) => fechaHora(p.fecha_prestamo) }, { label: 'Devolución pactada', value: 'fecha_pactada_devolucion' },
    { label: 'Devolución real', value: (p) => fechaHora(p.fecha_real_devolucion) }, { label: 'Estado', value: 'estado_display' },
    { label: 'Receptor', value: 'receptor_nombre' }, { label: 'RUT receptor', value: 'receptor_rut' }, { label: 'Despachó', value: 'responsable_username' },
  ], items)

  const hoy = new Date().toISOString().split('T')[0]

  return (
    <div>
      <PageHeader title="Préstamos y despachos" subtitle={user.is_staff ? 'Todas las guías de despacho de la empresa.' : 'Tus guías de despacho (los operadores solo ven las propias).'}>
        <CsvBtn onClick={csv} />
        <Btn variant="primary" icon={Plus} onClick={() => setModal({ tipo: 'nuevo' })}>Nuevo despacho</Btn>
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={search} onChange={setSearch} onEnter={lista.reload} placeholder="Folio, contratista o receptor (Enter)" />
        <Select value={estado} onChange={setEstado}>
          <option value="">Todos los estados</option>
          {ESTADOS_PREST.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
        </Select>
        <RefreshBtn onClick={lista.reload} loading={lista.loading} />
      </div>

      <OkBanner msg={ok} onClose={() => setOk('')} />
      <ErrBanner msg={lista.error} onClose={() => lista.setError('')} />

      <Table head={['Folio', 'Contratista / Obra', 'Herramientas', 'Devolución', 'Estado', { label: 'Acciones', right: true }]}
        empty={items.length === 0 && 'Sin préstamos para este filtro.'} loading={lista.loading}>
        {items.map((p) => {
          const abierto = p.estado === 'ACTIVO' || p.estado === 'VENCIDO_MOROSO'
          const atrasado = abierto && p.fecha_pactada_devolucion < hoy
          return (
            <tr key={p.id} className="transition hover:bg-slate-800/40">
              <Td><div className="whitespace-nowrap font-mono text-xs text-amber-300">{p.codigo_prestamo}</div><div className="text-xs text-slate-500">{fechaHora(p.fecha_prestamo)}</div></Td>
              <Td><div className="text-slate-200">{p.contratista_nombre}</div><div className="text-xs text-slate-400">{p.obra_nombre}</div></Td>
              <Td className="text-xs text-slate-300">{p.items.length ? p.items.map((i) => i.herramienta_codigo).join(', ') : <span className="text-slate-500">—</span>}</Td>
              <Td className={`tabular-nums ${atrasado ? 'text-rose-300' : 'text-slate-300'}`}>{fecha(p.fecha_pactada_devolucion)}{atrasado && <div className="text-xs">atrasado</div>}</Td>
              <Td><Badge value={p.estado} options={ESTADOS_PREST} /></Td>
              <Td className="text-right">
                <ActionBtns onDel={user.is_staff && !abierto ? () => eliminar(p) : null}>
                  <IconBtn icon={Eye} title="Ver detalle" tone="sky" onClick={() => setModal({ tipo: 'detalle', item: p })} />
                  <IconBtn icon={Printer} title="Imprimir guía" onClick={() => imprimirGuia(p)} />
                  {abierto && <IconBtn icon={Undo2} title="Registrar devolución" tone="emerald" onClick={() => setModal({ tipo: 'devolver', item: p })} />}
                </ActionBtns>
              </Td>
            </tr>
          )
        })}
      </Table>

      {modal?.tipo === 'nuevo' && <NuevoDespacho onExpired={onExpired} onClose={() => setModal(null)} onDone={(p) => { setModal(null); setOk(`Despacho ${p.codigo_prestamo} registrado con ${p.items.length} herramienta(s).`); lista.reload() }} />}
      {modal?.tipo === 'devolver' && <Devolucion prestamo={modal.item} onExpired={onExpired} onClose={() => setModal(null)} onDone={(r) => {
        setModal(null)
        const extra = r.mantenimientos_generados.length ? ` Se abrieron ${r.mantenimientos_generados.length} orden(es) de mantenimiento automáticas.` : ''
        setOk(`Devolución de ${r.prestamo.codigo_prestamo} registrada (${r.prestamo.estado_display}).${extra}`)
        lista.reload()
      }} />}
      {modal?.tipo === 'detalle' && <Detalle prestamo={modal.item} onExpired={onExpired} onClose={() => setModal(null)} />}
    </div>
  )
}

function NuevoDespacho({ onClose, onDone, onExpired }) {
  const datos = useLoader(() => Promise.all([
    api.contratistas.list(), api.obras.list({ activa: 'true' }), api.herramientas.list({ estado: 'DISPONIBLE' }),
  ]), [], onExpired)
  const [contratistas, obras, disponibles] = datos.data || [[], [], []]
  const [form, setForm] = useState({ contratista: '', obra: '', fecha_pactada_devolucion: sumarDias(7), receptor_nombre: '', receptor_rut: '', observaciones_entrega: '' })
  const [seleccion, setSeleccion] = useState([])
  const [filtro, setFiltro] = useState('')
  const [firma, setFirma] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const contratista = contratistas.find((c) => String(c.id) === form.contratista)
  const bloqueado = contratista && contratista.estado !== 'HABILITADO'
  const visibles = useMemo(() => disponibles.filter((h) => `${h.codigo_inventario} ${h.nombre} ${h.categoria_nombre}`.toLowerCase().includes(filtro.toLowerCase())), [disponibles, filtro])
  const toggle = (id) => setSeleccion((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))

  const enviar = async (e) => {
    e.preventDefault()
    if (!seleccion.length) return setError('Selecciona al menos una herramienta disponible.')
    if (!firma) return setError('Falta la firma del receptor.')
    setSaving(true); setError('')
    const r = await ejecutar(() => api.prestamos.create({
      ...form, contratista: Number(form.contratista), obra: Number(form.obra), herramientas: seleccion, firma_digital_entrega: firma,
    }), { onExpired, setError })
    setSaving(false)
    if (r) onDone(r)
  }

  return (
    <Modal title="Nuevo despacho (guía de entrega)" onClose={onClose} wide>
      <ErrBanner msg={error || datos.error} onClose={() => setError('')} />
      <form onSubmit={enviar} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <SelectField label="Contratista *" value={form.contratista} onChange={(v) => setForm({ ...form, contratista: v })}
            options={contratistas.map((c) => ({ value: c.id, label: `${c.razon_social}${c.estado !== 'HABILITADO' ? ' (BLOQUEADO)' : ''}` }))} />
          <SelectField label="Obra de destino *" value={form.obra} onChange={(v) => setForm({ ...form, obra: v })} options={obras.map((o) => ({ value: o.id, label: o.nombre }))} />
          <Field label="Devolución pactada *" type="date" value={form.fecha_pactada_devolucion} onChange={(v) => setForm({ ...form, fecha_pactada_devolucion: v })} />
        </div>
        {bloqueado && <ErrBanner msg={`${contratista.razon_social} está ${contratista.estado_display.toLowerCase()}: la API rechazará el despacho hasta que se regularice. ${contratista.motivo_bloqueo || ''}`} />}
        {(contratistas.length === 0 || obras.length === 0) && datos.data && <ErrBanner msg="Necesitas al menos un contratista y una obra activa (menú Contratistas y Obras)." />}

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-medium text-slate-300">Herramientas a entregar * <span className="text-slate-500">({seleccion.length} seleccionada(s) de {disponibles.length} disponibles)</span></label>
            <input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Filtrar..." className="w-40 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200 focus:border-amber-500 focus:outline-none" />
          </div>
          <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-700 bg-slate-950">
            {visibles.length === 0 && <p className="px-3 py-4 text-center text-xs text-slate-500">No hay herramientas disponibles en bodega.</p>}
            {visibles.map((h) => (
              <label key={h.id} className={`flex cursor-pointer items-center gap-3 border-b border-slate-800 px-3 py-2 text-sm last:border-0 hover:bg-slate-800/50 ${seleccion.includes(h.id) ? 'bg-amber-500/5' : ''}`}>
                <input type="checkbox" checked={seleccion.includes(h.id)} onChange={() => toggle(h.id)} className="accent-amber-500" />
                <span className="font-mono text-xs text-amber-300">{h.codigo_inventario}</span>
                <span className="flex-1 text-slate-200">{h.nombre} <span className="text-xs text-slate-500">· {h.categoria_nombre}</span></span>
                <span className="text-xs tabular-nums text-slate-500">{h.horas_uso_acumuladas} h</span>
              </label>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Recibe en obra (nombre) *" value={form.receptor_nombre} onChange={(v) => setForm({ ...form, receptor_nombre: v })} placeholder="Juan Soto" />
          <Field label="RUT de quien recibe *" value={form.receptor_rut} onChange={(v) => setForm({ ...form, receptor_rut: v })} placeholder="15.222.333-4" />
        </div>
        <Field label="Observaciones de entrega" type="textarea" value={form.observaciones_entrega} onChange={(v) => setForm({ ...form, observaciones_entrega: v })} required={false} placeholder="Estado visual, accesorios entregados..." />
        <SignaturePad label="Firma de quien recibe" value={firma} onChange={setFirma} />
        <ModalActions onCancel={onClose} saving={saving} label="Registrar despacho" disabled={bloqueado} />
      </form>
    </Modal>
  )
}

function Devolucion({ prestamo, onClose, onDone, onExpired }) {
  const [form, setForm] = useState({ entregado_por_nombre: prestamo.receptor_nombre, entregado_por_rut: prestamo.receptor_rut, costo_penalizacion: '0', observaciones_recepcion: '' })
  const [items, setItems] = useState(() => Object.fromEntries(prestamo.items.map((i) => [i.id, { horas: String(i.horas_uso_iniciales), obs: '' }])))
  const [firma, setFirma] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const atraso = Math.max(0, Math.floor((Date.now() - new Date(`${prestamo.fecha_pactada_devolucion}T23:59:59`)) / 86400000))

  const enviar = async (e) => {
    e.preventDefault()
    if (!firma) return setError('Falta la firma de quien devuelve.')
    setSaving(true); setError('')
    const r = await ejecutar(() => api.prestamos.action(prestamo.id, 'devolver', {
      ...form, firma_digital_devolucion: firma,
      items: prestamo.items.map((i) => ({ id: i.id, horas_uso_finales: Number(items[i.id].horas), observaciones: items[i.id].obs })),
    }), { onExpired, setError })
    setSaving(false)
    if (r) onDone(r)
  }

  return (
    <Modal title={`Devolución · ${prestamo.codigo_prestamo}`} onClose={onClose} wide>
      <ErrBanner msg={error} onClose={() => setError('')} />
      <p className="mb-3 text-sm text-slate-400">{prestamo.contratista_nombre} · {prestamo.obra_nombre} · pactada para el {fecha(prestamo.fecha_pactada_devolucion)}
        {atraso > 0 && <span className="text-rose-300"> · {atraso} día(s) de atraso</span>}</p>
      <form onSubmit={enviar} className="space-y-4">
        <div className="overflow-hidden rounded-lg border border-slate-700">
          <table className="w-full text-sm">
            <thead className="bg-slate-950 text-xs uppercase text-slate-400"><tr><th className="px-3 py-2 text-left">Herramienta</th><th className="px-3 py-2 text-left">Horómetro salida</th><th className="px-3 py-2 text-left">Horómetro regreso *</th><th className="px-3 py-2 text-left">Observación</th></tr></thead>
            <tbody className="divide-y divide-slate-800">
              {prestamo.items.map((i) => (
                <tr key={i.id}>
                  <td className="px-3 py-2"><span className="font-mono text-xs text-amber-300">{i.herramienta_codigo}</span> <span className="text-slate-300">{i.herramienta_nombre}</span></td>
                  <td className="px-3 py-2 tabular-nums text-slate-400">{i.horas_uso_iniciales} h</td>
                  <td className="px-3 py-2"><input type="number" min={i.horas_uso_iniciales} required value={items[i.id].horas}
                    onChange={(e) => setItems({ ...items, [i.id]: { ...items[i.id], horas: e.target.value } })}
                    className="w-24 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-sm text-slate-100 focus:border-amber-500 focus:outline-none" /></td>
                  <td className="px-3 py-2"><input value={items[i.id].obs} placeholder="Sin daños"
                    onChange={(e) => setItems({ ...items, [i.id]: { ...items[i.id], obs: e.target.value } })}
                    className="w-full rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-sm text-slate-100 focus:border-amber-500 focus:outline-none" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-500">Si una herramienta supera su umbral de horas, el sistema la deja en mantenimiento y abre la orden automáticamente. Cualquier observación o multa deja el préstamo como “Devuelto con observaciones”.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Entrega (nombre) *" value={form.entregado_por_nombre} onChange={(v) => setForm({ ...form, entregado_por_nombre: v })} />
          <Field label="RUT *" value={form.entregado_por_rut} onChange={(v) => setForm({ ...form, entregado_por_rut: v })} />
          <Field label="Multa / penalización (CLP)" type="number" min="0" value={form.costo_penalizacion} onChange={(v) => setForm({ ...form, costo_penalizacion: v })} />
        </div>
        <Field label="Observaciones de recepción" type="textarea" value={form.observaciones_recepcion} onChange={(v) => setForm({ ...form, observaciones_recepcion: v })} required={false} />
        <SignaturePad label="Firma de quien devuelve" value={firma} onChange={setFirma} />
        <ModalActions onCancel={onClose} saving={saving} label="Registrar devolución" />
      </form>
    </Modal>
  )
}

function Detalle({ prestamo: p, onClose, onExpired }) {
  const cerrado = p.estado === 'DEVUELTO' || p.estado === 'DEVUELTO_OBSERVADO'
  const acta = useLoader(() => (cerrado ? api.prestamos.detail(p.id, 'acta') : Promise.resolve(null)), [p.id], onExpired)
  const a = acta.data
  return (
    <Modal title={`Préstamo ${p.codigo_prestamo}`} onClose={onClose} wide>
      <div className="grid gap-3 text-sm sm:grid-cols-2">
        <Dato label="Contratista" value={p.contratista_nombre} />
        <Dato label="Obra" value={p.obra_nombre} />
        <Dato label="Salida" value={fechaHora(p.fecha_prestamo)} />
        <Dato label="Devolución pactada / real" value={`${fecha(p.fecha_pactada_devolucion)} / ${fechaHora(p.fecha_real_devolucion)}`} />
        <Dato label="Recibió en obra" value={`${p.receptor_nombre} (${p.receptor_rut})`} />
        <Dato label="Despachó" value={p.responsable_username} />
      </div>
      <div className="mt-3"><Badge value={p.estado} options={ESTADOS_PREST} /></div>
      {p.observaciones_entrega && <p className="mt-3 text-sm text-slate-300"><span className="text-slate-500">Obs. de entrega:</span> {p.observaciones_entrega}</p>}

      <h3 className="mb-2 mt-5 text-sm font-semibold text-slate-200">Herramientas</h3>
      <div className="divide-y divide-slate-800 rounded-lg border border-slate-800">
        {p.items.map((i) => (
          <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
            <span><span className="font-mono text-xs text-amber-300">{i.herramienta_codigo}</span> {i.herramienta_nombre}</span>
            <span className="text-xs text-slate-400">{i.horas_uso_iniciales} → {i.horas_uso_finales ?? '…'} h {i.observaciones_devolucion && `· ${i.observaciones_devolucion}`}</span>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Firma titulo="Firma de entrega" src={p.firma_digital_entrega} />
        {a && <Firma titulo={`Firma de devolución (${a.entregado_por_nombre})`} src={a.firma_digital_devolucion} />}
      </div>
      {a && (
        <div className="mt-4 rounded-lg border border-slate-800 bg-slate-950/50 p-3 text-sm text-slate-300">
          <PackageCheck className="mr-1.5 inline h-4 w-4 text-emerald-400" />
          Recibido por <b>{a.recibido_por_username}</b> el {fechaHora(a.fecha_devolucion)} · multa {clp(a.costo_penalizacion)}
          {a.observaciones_recepcion && <div className="mt-1 text-slate-400">{a.observaciones_recepcion}</div>}
        </div>
      )}
      <div className="mt-5 flex justify-end"><Btn icon={Printer} onClick={() => imprimirGuia(p, a)}>Imprimir guía</Btn></div>
    </Modal>
  )
}

function Dato({ label, value }) {
  return <div><p className="text-xs text-slate-500">{label}</p><p className="text-slate-200">{value || '—'}</p></div>
}

function Firma({ titulo, src }) {
  const valida = src && src.startsWith('data:image/png;base64,') && src.length > 100
  return (
    <div>
      <p className="mb-1 text-xs text-slate-500">{titulo}</p>
      {valida ? <img src={src} alt={titulo} className="h-24 w-full rounded-md border border-slate-700 bg-white object-contain" /> : <p className="text-xs text-slate-500">Firma registrada (sin imagen).</p>}
    </div>
  )
}

/* Guía de despacho imprimible (abre una ventana con HTML propio y llama a print). */
function imprimirGuia(p, acta) {
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const img = (src) => (src && src.startsWith('data:image/png;base64,') ? `<img src="${src}" style="height:80px">` : '<i>(firma registrada)</i>')
  const filas = p.items.map((i) => `<tr><td>${esc(i.herramienta_codigo)}</td><td>${esc(i.herramienta_nombre)}</td><td>${i.horas_uso_iniciales}</td><td>${i.horas_uso_finales ?? ''}</td><td>${esc(i.observaciones_devolucion)}</td></tr>`).join('')
  const w = window.open('', '_blank', 'width=820,height=900')
  if (!w) return alert('Permite las ventanas emergentes para imprimir la guía.')
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Guía ${esc(p.codigo_prestamo)}</title>
  <style>body{font-family:system-ui,sans-serif;margin:32px;color:#111}h1{font-size:20px;margin:0}table{width:100%;border-collapse:collapse;margin-top:12px}
  td,th{border:1px solid #999;padding:6px;font-size:12px;text-align:left}.g{display:grid;grid-template-columns:1fr 1fr;gap:6px 24px;font-size:13px;margin-top:16px}
  .f{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:28px;font-size:12px}.muted{color:#555;font-size:12px}</style></head><body>
  <h1>BuildCorp · Guía de despacho de herramientas</h1><p class="muted">Folio <b>${esc(p.codigo_prestamo)}</b> · emitida ${esc(fechaHora(p.fecha_prestamo))}</p>
  <div class="g"><div><b>Contratista:</b> ${esc(p.contratista_nombre)}</div><div><b>Obra:</b> ${esc(p.obra_nombre)}</div>
  <div><b>Recibe:</b> ${esc(p.receptor_nombre)} (${esc(p.receptor_rut)})</div><div><b>Despacha:</b> ${esc(p.responsable_username)}</div>
  <div><b>Devolución pactada:</b> ${esc(fecha(p.fecha_pactada_devolucion))}</div><div><b>Estado:</b> ${esc(p.estado_display)}</div></div>
  <table><thead><tr><th>Código</th><th>Herramienta</th><th>Horómetro salida</th><th>Horómetro regreso</th><th>Observación</th></tr></thead><tbody>${filas}</tbody></table>
  ${p.observaciones_entrega ? `<p class="muted"><b>Obs. entrega:</b> ${esc(p.observaciones_entrega)}</p>` : ''}
  <div class="f"><div>${img(p.firma_digital_entrega)}<br>Firma de recepción en obra</div>
  ${acta ? `<div>${img(acta.firma_digital_devolucion)}<br>Firma de devolución · ${esc(acta.entregado_por_nombre)} · multa ${esc(clp(acta.costo_penalizacion))}</div>` : '<div><br><br>______________________<br>Firma de devolución</div>'}</div>
  <script>window.onload=()=>window.print()<\/script></body></html>`)
  w.document.close()
}
