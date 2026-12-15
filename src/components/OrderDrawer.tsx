import { useEffect, useState } from 'react'
import { ArrowRight, Check, Copy, ExternalLink, ListChecks, Mail, MessageCircle, Phone, Save, Tag, Truck, XCircle } from 'lucide-react'
import { allowedNext, can, CARRIERS_LIST, customerPrivacy, FLOW, isDelayed, NEEDS_REASON, STATUS_LABEL } from '../lib/perms'
import { dateTime, money, relTime } from '../lib/format'
import type { Carrier, Order, Status } from '../lib/types'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { Avatar, Drawer, StatusBadge } from './kit'
import { printJob } from './PrintSheet'

export function OrderDrawer() {
  const { orderId, openOrder } = useUi()
  const { state } = useStore()
  const order = state.orders.find(o => o.id === orderId)
  if (!order) return null
  return <OrderDrawerInner key={order.id} order={order} onClose={() => openOrder(null)} />
}

function OrderDrawerInner({ order, onClose }: { order: Order; onClose: () => void }) {
  const { user, state, changeStatus, updateOrder, sendTracking } = useStore()
  const { toast, confirm } = useUi()
  const role = user!.role
  const showPrices = can(role, 'prices'), canEdit = can(role, 'orders.edit')
  const [carrier, setCarrier] = useState(order.carrier ?? '')
  const [guide, setGuide] = useState(order.guide ?? '')
  const [notes, setNotes] = useState(order.notes)
  const [reason, setReason] = useState('')
  const [good, setGood] = useState(false)
  const priv = customerPrivacy(role)
  useEffect(() => { setCarrier(order.carrier ?? ''); setGuide(order.guide ?? '') }, [order.carrier, order.guide])
  const dirty = carrier !== (order.carrier ?? '') || guide !== (order.guide ?? '') || notes !== order.notes
  const next = allowedNext(role, order.status)
  const products = state.products
  const idx = FLOW.indexOf(order.status)

  const save = () => {
    const r = updateOrder(order.id, { carrier: (carrier || undefined) as Carrier | undefined, guide: guide || undefined, notes })
    toast(r.ok ? { tone: 'ok', title: 'Cambios guardados' } : { tone: 'error', title: 'No se pudo guardar', body: r.reason })
  }
  const move = async (to: Status) => {
    if (to === 'cancelado') {
      const ok = await confirm({ title: `¿Cancelar el pedido PD-${order.number}?`, body: 'El cliente recibirá un correo y el pedido quedará cerrado. Esta acción queda registrada en la auditoría.', confirmLabel: 'Sí, cancelar pedido', tone: 'danger' })
      if (!ok) return
    }
    const r = changeStatus(order.id, to, { carrier: (carrier || undefined) as Carrier | undefined, guide: guide || undefined, reason: reason || undefined, goodCondition: good })
    if (r.ok) { setReason(''); setGood(false) }
    if (r.ok) toast({ tone: 'ok', title: `PD-${order.number} → ${STATUS_LABEL[to]}`, body: state.settings.emailCliente ? 'Se avisó al cliente por correo.' : undefined })
    else toast({ tone: 'error', title: 'No se pudo cambiar el estado', body: r.reason })
  }
  const copy = (text: string, what: string) => navigator.clipboard?.writeText(text).then(() => toast({ tone: 'ok', title: `${what} copiado` })).catch(() => toast({ tone: 'warn', title: 'No se pudo copiar' }))
  const tel = order.customer.phone.replace(/\D/g, '')
  const label = (s: Status) => (s === 'cancelado' ? 'Cancelar pedido' : s === 'preparacion' ? 'Pasar a preparación' : s === 'enviado' ? (order.status === 'entrega_fallida' ? 'Reintentar envío' : 'Marcar como enviado') : s === 'entregado' ? 'Marcar como entregado' : s === 'recibido' ? 'Conciliar pago' : s === 'devuelto' ? 'Registrar devuelto' : STATUS_LABEL[s])
  const needsReason = next.some(s => NEEDS_REASON.includes(s) || s === 'cancelado' && (order.status === 'enviado' || order.status === 'entrega_fallida')) || next.includes('devuelto')
  const sendTr = (via: 'whatsapp' | 'correo') => { const r = sendTracking(order.id, via); if (!r.ok) { toast({ tone: 'error', title: 'No se pudo', body: r.reason }); return } if (r.url) window.open(r.url, '_blank', 'noreferrer'); toast({ tone: 'ok', title: via === 'whatsapp' ? 'Rastreo listo en WhatsApp' : 'Correo de rastreo registrado' }) }

  return (
    <Drawer onClose={onClose} eyebrow={`Pedido · ${relTime(order.createdAt)}`} title={`PD-${order.number}`} aside={<StatusBadge status={order.status} />}
      footer={<>
        {next.filter(s => s !== 'cancelado').map(s => <button key={s} className="btn btn-primary btn-lg" style={{ flex: 1, minWidth: 180 }} onClick={() => move(s)}>{s === 'entregado' ? <Check /> : <ArrowRight />}{label(s)}</button>)}
        {next.includes('cancelado') && can(role, 'orders.cancel') && <button className="btn btn-danger btn-lg" onClick={() => move('cancelado')}><XCircle />Cancelar</button>}
        {next.length === 0 && <span className="muted" style={{ alignSelf: 'center' }}>Este pedido está «{STATUS_LABEL[order.status].toLowerCase()}» y ya no admite cambios de estado para tu rol.</span>}
      </>}>

      {!FLOW.includes(order.status)
        ? <div className={`badge s-${order.status} plain`} style={{ height: 'auto', padding: '10px 14px', borderRadius: 12 }}>{STATUS_LABEL[order.status]}{order.failedReason ? ` · ${order.failedReason}` : order.returnInfo ? ` · ${order.returnInfo.reason}` : ''}</div>
        : <div className="stepper" role="list" aria-label="Progreso del pedido">{FLOW.map((s, i) => <div key={s} role="listitem" className={`step ${i < idx ? 'done' : i === idx ? 'now' : ''} ${i <= idx ? '' : ''}`} aria-current={i === idx ? 'step' : undefined}><i>{i < idx || order.status === 'entregado' ? <Check /> : null}</i>{STATUS_LABEL[s]}</div>)}</div>}

      <section>
        <div className="sec-title">Cliente</div>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 14 }}>
          <Avatar name={order.customer.name} /><div><b style={{ fontSize: 16 }}>{order.customer.name}</b><div className="muted">{order.customer.city}</div></div>
          {priv.phone && <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            <a className="icon-btn bordered" href={`tel:+${tel}`} aria-label="Llamar al cliente"><Phone /></a>
            <a className="icon-btn bordered" href={`https://wa.me/${tel}`} target="_blank" rel="noreferrer" aria-label="Escribir por WhatsApp"><MessageCircle /></a>
          </div>}
        </div>
        <dl className="kv">
          {priv.address ? <><dt>Dirección</dt><dd>{order.customer.address}, {order.customer.city} <button className="btn btn-sm btn-ghost" onClick={() => copy(`${order.customer.address}, ${order.customer.city}`, 'Dirección')} aria-label="Copiar dirección"><Copy /></button></dd></> : <><dt>Dirección</dt><dd className="faint">Solo en el rótulo impreso</dd></>}
          {priv.phone && <><dt>Teléfono</dt><dd className="tnum">{order.customer.phone}</dd></>}
          {priv.email && <><dt>Correo</dt><dd>{order.customer.email}</dd></>}
          <dt>Canal</dt><dd>{order.channel === 'web' ? 'Web' : 'WhatsApp'}</dd>
          <dt>Creado</dt><dd>{dateTime(order.createdAt)}</dd>
          {showPrices && <><dt>Pago</dt><dd>{order.payment} · {order.paymentRef}</dd></>}
        </dl>
      </section>

      <section>
        <div className="sec-title">Productos</div>
        <div className="card" style={{ overflow: 'hidden' }}>
          {order.items.map(it => { const p = products.find(x => x.id === it.productId); return (
            <div className="list-row" key={it.productId}>
              <span className="avatar" style={{ background: p?.hue, color: '#fff', borderRadius: 10 }} aria-hidden="true">{it.qty}×</span>
              <div className="grow"><b>{p?.name ?? 'Producto'}</b><small>{p?.sku}{it.lots?.length ? ` · lote ${it.lots.map(l => l.lotCode).join(', ')}` : ''}</small></div>
              {showPrices && <span className="tnum">{money(it.price * it.qty)}</span>}
            </div>) })}
          {showPrices && order.discount > 0 && <div className="list-row"><div className="grow muted">Promoción {order.promoPct} %</div><span className="tnum">−{money(order.discount)}</span></div>}
          {showPrices && <div className="list-row" style={{ background: 'var(--bg-sunk)' }}><div className="grow muted">Total (IVA incluido)</div><b className="display tnum" style={{ fontSize: 20 }}>{money(order.total)}</b></div>}
        </div>
      </section>

      <section>
        <div className="sec-title">Envío y seguimiento</div>
        <div className="grid g-2" style={{ gap: 12 }}>
          <label className="field"><span>Transportadora</span>
            <select className="select" value={carrier} onChange={e => setCarrier(e.target.value)} disabled={!canEdit}>
              <option value="">Sin asignar</option>{CARRIERS_LIST.map(c => <option key={c}>{c}</option>)}
            </select></label>
          <label className="field"><span>Número de guía</span><input className="input tnum" value={guide} onChange={e => setGuide(e.target.value.trim())} disabled={!canEdit} placeholder="Ej. 2041837652" /></label>
        </div>
        {(order.guide || guide) && (
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-sm" onClick={() => copy(guide || order.guide!, 'Guía')}><Copy />Copiar guía</button>
            {order.trackingUrl && <a className="btn btn-sm" href={order.trackingUrl} target="_blank" rel="noreferrer"><ExternalLink />Abrir rastreo de {order.carrier}</a>}
            {order.trackingUrl && can(role, 'orders.all') && <><button className="btn btn-sm" onClick={() => sendTr('whatsapp')}><MessageCircle />Enviar rastreo al cliente</button><button className="btn btn-sm" onClick={() => sendTr('correo')}><Mail />Por correo</button></>}
          </div>
        )}
        {needsReason && <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
          <label className="field"><span>Motivo (entrega fallida, devolución, cambio o cancelación de un envío)</span><input className="input" value={reason} onChange={e => setReason(e.target.value)} placeholder="Ej. Cliente ausente en dos visitas" /></label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" className="cb" checked={good} onChange={e => setGood(e.target.checked)} />El producto llegó en buen estado (vuelve al stock)</label>
        </div>}
        {order.failedReason && <p className="muted" style={{ marginTop: 10 }}>Entrega fallida: {order.failedReason}</p>}
        {order.deliveryProof && <p className="muted" style={{ marginTop: 10 }}>Prueba de entrega: {order.deliveryProof}</p>}
        {isDelayed(order) && <p className="badge t-warn plain" style={{ height: 'auto', padding: '8px 12px', borderRadius: 12, marginTop: 10 }}>Pedido retrasado frente a los tiempos máximos.</p>}
      </section>

      <section>
        <div className="sec-title">Impresión</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-sm" onClick={() => printJob({ kind: 'pick', orderIds: [order.id] })}><ListChecks />Lista de alistamiento</button>
          <button className="btn btn-sm" onClick={() => printJob({ kind: 'label', orderIds: [order.id] })}><Tag />Rótulo de envío</button>
        </div>
        <p className="hint" style={{ marginTop: 8 }}>El teléfono y la dirección completa del cliente solo aparecen en el rótulo impreso{priv.phone ? '' : ' para el perfil de Inventario'}.</p>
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
      {state.settings.emailCliente && allowedNext(role, order.status).length > 0 && <p className="faint" style={{ fontSize: 12.5, display: 'flex', gap: 8, alignItems: 'center' }}><Truck size={15} />Cada cambio de estado envía un correo automático al cliente.</p>}
    </Drawer>
  )
}
