import { useEffect, useState } from 'react'
import { ArrowRight, Check, Copy, ExternalLink, MessageCircle, Phone, Save, Truck, XCircle } from 'lucide-react'
import { allowedNext, can, FLOW, STATUS_LABEL } from '../lib/perms'
import { dateTime, money, relTime } from '../lib/format'
import type { Order, Status } from '../lib/types'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { Avatar, Drawer, StatusBadge } from './kit'

export const CARRIERS: Record<string, string> = {
  Servientrega: 'https://www.servientrega.com/wps/portal/rastreo-envio',
  Coordinadora: 'https://coordinadora.com/rastreo/rastreo-de-guia/',
  Interrapidísimo: 'https://www.interrapidisimo.com/sigue-tu-envio/',
  Envía: 'https://www.envia.co/',
  'Reparto propio': '',
}

export function OrderDrawer() {
  const { orderId, openOrder } = useUi()
  const { state } = useStore()
  const order = state.orders.find(o => o.id === orderId)
  if (!order) return null
  return <OrderDrawerInner key={order.id} order={order} onClose={() => openOrder(null)} />
}

function OrderDrawerInner({ order, onClose }: { order: Order; onClose: () => void }) {
  const { user, state, changeStatus, updateOrder } = useStore()
  const { toast, confirm } = useUi()
  const role = user!.role
  const showPrices = can(role, 'prices'), canEdit = can(role, 'orders.edit')
  const [carrier, setCarrier] = useState(order.carrier ?? '')
  const [guide, setGuide] = useState(order.guide ?? '')
  const [notes, setNotes] = useState(order.notes)
  const [assigned, setAssigned] = useState(order.assignedTo ?? '')
  useEffect(() => { setCarrier(order.carrier ?? ''); setGuide(order.guide ?? '') }, [order.carrier, order.guide])
  const dirty = carrier !== (order.carrier ?? '') || guide !== (order.guide ?? '') || notes !== order.notes || assigned !== (order.assignedTo ?? '')
  const next = allowedNext(role, order.status)
  const products = state.products
  const repartidores = state.users.filter(u => u.role === 'repartidor' && u.active)
  const idx = FLOW.indexOf(order.status)

  const save = () => {
    const r = updateOrder(order.id, { carrier: carrier || undefined, guide: guide || undefined, notes, assignedTo: assigned || undefined })
    toast(r.ok ? { tone: 'ok', title: 'Cambios guardados' } : { tone: 'error', title: 'No se pudo guardar', body: r.reason })
  }
  const move = async (to: Status) => {
    if (to === 'cancelado') {
      const ok = await confirm({ title: `¿Cancelar el pedido PD-${order.number}?`, body: 'El cliente recibirá un correo y el pedido quedará cerrado. Esta acción queda registrada en la auditoría.', confirmLabel: 'Sí, cancelar pedido', tone: 'danger' })
      if (!ok) return
    }
    const r = changeStatus(order.id, to, { carrier: carrier || undefined, guide: guide || undefined })
    if (r.ok) toast({ tone: 'ok', title: `PD-${order.number} → ${STATUS_LABEL[to]}`, body: state.settings.emailCliente ? 'Se avisó al cliente por correo.' : undefined })
    else toast({ tone: 'error', title: 'No se pudo cambiar el estado', body: r.reason })
  }
  const copy = (text: string, what: string) => navigator.clipboard?.writeText(text).then(() => toast({ tone: 'ok', title: `${what} copiado` })).catch(() => toast({ tone: 'warn', title: 'No se pudo copiar' }))
  const tel = order.customer.phone.replace(/\D/g, '')
  const label = (s: Status) => (s === 'cancelado' ? 'Cancelar pedido' : s === 'preparacion' ? 'Pasar a preparación' : s === 'enviado' ? 'Marcar como enviado' : 'Marcar como entregado')

  return (
    <Drawer onClose={onClose} eyebrow={`Pedido · ${relTime(order.createdAt)}`} title={`PD-${order.number}`} aside={<StatusBadge status={order.status} />}
      footer={<>
        {next.filter(s => s !== 'cancelado').map(s => <button key={s} className="btn btn-primary btn-lg" style={{ flex: 1, minWidth: 180 }} onClick={() => move(s)}>{s === 'entregado' ? <Check /> : <ArrowRight />}{label(s)}</button>)}
        {next.includes('cancelado') && can(role, 'orders.cancel') && <button className="btn btn-danger btn-lg" onClick={() => move('cancelado')}><XCircle />Cancelar</button>}
        {next.length === 0 && <span className="muted" style={{ alignSelf: 'center' }}>Este pedido está {order.status === 'entregado' ? 'entregado' : 'cancelado'} y ya no admite cambios de estado.</span>}
      </>}>

      {order.status === 'cancelado'
        ? <div className="badge s-cancelado plain" style={{ height: 'auto', padding: '10px 14px', borderRadius: 12 }}>Pedido cancelado</div>
        : <div className="stepper" role="list" aria-label="Progreso del pedido">{FLOW.map((s, i) => <div key={s} role="listitem" className={`step ${i < idx ? 'done' : i === idx ? 'now' : ''} ${i <= idx ? '' : ''}`} aria-current={i === idx ? 'step' : undefined}><i>{i < idx || order.status === 'entregado' ? <Check /> : null}</i>{STATUS_LABEL[s]}</div>)}</div>}

      <section>
        <div className="sec-title">Cliente</div>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 14 }}>
          <Avatar name={order.customer.name} /><div><b style={{ fontSize: 16 }}>{order.customer.name}</b><div className="muted">{order.customer.city}</div></div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            <a className="icon-btn bordered" href={`tel:+${tel}`} aria-label="Llamar al cliente"><Phone /></a>
            <a className="icon-btn bordered" href={`https://wa.me/${tel}`} target="_blank" rel="noreferrer" aria-label="Escribir por WhatsApp"><MessageCircle /></a>
          </div>
        </div>
        <dl className="kv">
          <dt>Dirección</dt><dd>{order.customer.address}, {order.customer.city} <button className="btn btn-sm btn-ghost" onClick={() => copy(`${order.customer.address}, ${order.customer.city}`, 'Dirección')} aria-label="Copiar dirección"><Copy /></button></dd>
          <dt>Teléfono</dt><dd className="tnum">{order.customer.phone}</dd>
          {role !== 'repartidor' && role !== 'inventario' && <><dt>Correo</dt><dd>{order.customer.email}</dd></>}
          <dt>Creado</dt><dd>{dateTime(order.createdAt)}</dd>
          {showPrices && <><dt>Pago</dt><dd>{order.payment} · Bold</dd></>}
        </dl>
      </section>

      <section>
        <div className="sec-title">Productos</div>
        <div className="card" style={{ overflow: 'hidden' }}>
          {order.items.map(it => { const p = products.find(x => x.id === it.productId); return (
            <div className="list-row" key={it.productId}>
              <span className="avatar" style={{ background: p?.hue, color: '#fff', borderRadius: 10 }} aria-hidden="true">{it.qty}×</span>
              <div className="grow"><b>{p?.name ?? 'Producto'}</b><small>{p?.sku}</small></div>
              {showPrices && <span className="tnum">{money(it.price * it.qty)}</span>}
            </div>) })}
          {showPrices && <div className="list-row" style={{ background: 'var(--bg-sunk)' }}><div className="grow muted">Total (IVA incluido)</div><b className="display tnum" style={{ fontSize: 20 }}>{money(order.total)}</b></div>}
        </div>
      </section>

      <section>
        <div className="sec-title">Envío y seguimiento</div>
        <div className="grid g-2" style={{ gap: 12 }}>
          <label className="field"><span>Transportadora</span>
            <select className="select" value={carrier} onChange={e => setCarrier(e.target.value)} disabled={!canEdit}>
              <option value="">Sin asignar</option>{Object.keys(CARRIERS).map(c => <option key={c}>{c}</option>)}
            </select></label>
          <label className="field"><span>Número de guía</span><input className="input tnum" value={guide} onChange={e => setGuide(e.target.value.trim())} disabled={!canEdit} placeholder="Ej. 2041837652" /></label>
        </div>
        {(order.guide || guide) && (
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-sm" onClick={() => copy(guide || order.guide!, 'Guía')}><Copy />Copiar guía</button>
            {carrier && CARRIERS[carrier] && <a className="btn btn-sm" href={CARRIERS[carrier]} target="_blank" rel="noreferrer"><ExternalLink />Abrir rastreo de {carrier}</a>}
          </div>
        )}
        {canEdit && <label className="field" style={{ marginTop: 12 }}><span>Repartidor asignado</span>
          <select className="select" value={assigned} onChange={e => setAssigned(e.target.value)}><option value="">Sin asignar</option>{repartidores.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>}
      </section>

      <section>
        <div className="sec-title">Notas internas</div>
        <textarea className="input" value={notes} onChange={e => setNotes(e.target.value)} disabled={!canEdit} placeholder="Instrucciones de empaque, observaciones del cliente…" />
        {canEdit && dirty && <div style={{ marginTop: 10 }}><button className="btn btn-primary btn-sm" onClick={save}><Save />Guardar cambios</button></div>}
      </section>

      <section>
        <div className="sec-title">Línea de tiempo</div>
        <div className="timeline">
          {[...order.timeline].reverse().map((e, i) => (
            <div className="tl" key={i} style={{ ['--c' as string]: e.status === 'nota' ? 'var(--ink-faint)' : `var(--s-${e.status})` }}>
              <i /><div><b>{e.status === 'nota' ? 'Nota' : STATUS_LABEL[e.status]}</b><small>{dateTime(e.at)} · {e.by}</small>{e.note && <p>{e.note}</p>}</div>
            </div>))}
        </div>
      </section>
      {state.settings.emailCliente && order.status !== 'entregado' && order.status !== 'cancelado' && <p className="faint" style={{ fontSize: 12.5, display: 'flex', gap: 8, alignItems: 'center' }}><Truck size={15} />Cada cambio de estado envía un correo automático al cliente.</p>}
    </Drawer>
  )
}
