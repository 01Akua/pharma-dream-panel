import { useMemo, useState } from 'react'
import { ArrowRight, Clock, Search, Truck } from 'lucide-react'
import { PageHead } from '../components/kit'
import { hoursSince, moneyShort, relTime } from '../lib/format'
import { allowedNext, can, canTransition, isDelayed, STATUS_LABEL, visibleOrders } from '../lib/perms'
import type { Order, Status } from '../lib/types'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'

const COLS: Status[] = ['pendiente_pago', 'recibido', 'preparacion', 'enviado', 'entrega_fallida', 'entregado', 'devolucion_solicitada']
function sla(o: Order) {
  if (!['recibido', 'preparacion', 'enviado'].includes(o.status)) return null
  return { h: hoursSince(o.timeline[o.timeline.length - 1]!.at), cls: isDelayed(o) ? 'bad' : 'ok' }
}

export function Board() {
  const { user, state, changeStatus } = useStore()
  const { openOrder, toast } = useUi()
  const role = user!.role, prices = can(role, 'prices')
  const [q, setQ] = useState(''), [drag, setDrag] = useState<Order | null>(null), [over, setOver] = useState<Status | null>(null), [shake, setShake] = useState<Status | null>(null)
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase()
    return visibleOrders(role, user!.id, state.orders).filter(o => !ql || `pd-${o.number} ${o.customer.name} ${o.customer.city}`.toLowerCase().includes(ql))
  }, [state.orders, q, role, user])
  const cols = COLS.filter(s => role !== 'inventario' || s !== 'pendiente_pago').map(s => ({ s, items: list.filter(o => o.status === s && (s !== 'entregado' || hoursSince(o.timeline[o.timeline.length - 1]!.at) < 24 * 7)) }))
  const cancelled = list.filter(o => o.status === 'cancelado' && hoursSince(o.createdAt) < 24 * 7).length

  const tryMove = (o: Order, to: Status) => {
    if (o.status === to) return
    if (!canTransition(role, o.status, to)) {
      setShake(to); setTimeout(() => setShake(null), 450)
      toast({ tone: 'error', title: 'Movimiento no permitido', body: `De «${STATUS_LABEL[o.status]}» a «${STATUS_LABEL[to]}»: los pedidos avanzan paso a paso${role === 'ceo' ? '' : ' y según tu rol'}.` }); return
    }
    const r = changeStatus(o.id, to)
    if (r.ok) toast({ tone: 'ok', title: `PD-${o.number} → ${STATUS_LABEL[to]}` })
    else { toast({ tone: 'warn', title: 'Falta información', body: r.reason }); openOrder(o.id) }
  }

  return (
    <div className="page">
      <PageHead title="Seguimiento" sub="Arrastra un pedido a la siguiente columna o usa el botón de cada tarjeta.">
        <div className="input-wrap" style={{ width: 280 }}><Search /><input className="input" placeholder="Buscar en el tablero" value={q} onChange={e => setQ(e.target.value)} aria-label="Buscar en el tablero" /></div>
      </PageHead>
      <div className="board" role="list">
        {cols.map(({ s, items }) => {
          const valid = drag ? canTransition(role, drag.status, s) : true
          const total = items.reduce((a, o) => a + o.total, 0)
          return (
            <section key={s} role="listitem" aria-label={STATUS_LABEL[s]} className={`col ${shake === s ? 'shake' : ''} ${over === s && drag && drag.status !== s ? (valid ? 'over-ok' : 'over-bad') : ''}`} style={{ ['--c' as string]: `var(--s-${s})` }}
              onDragOver={e => { e.preventDefault(); setOver(s) }} onDragLeave={() => setOver(o => (o === s ? null : o))}
              onDrop={e => { e.preventDefault(); setOver(null); const o = state.orders.find(x => x.id === e.dataTransfer.getData('text/plain')); setDrag(null); if (o) tryMove(o, s) }}>
              <div className="col-head"><i />{STATUS_LABEL[s]}<span className="n">{items.length}</span></div>
              <div className="col-sum tnum">{prices ? `${moneyShort(total)} en la columna` : `${items.length} pedidos`}</div>
              <div className="col-body">
                {items.length === 0 && <div className="faint" style={{ textAlign: 'center', padding: '28px 8px', fontSize: 13 }}>Sin pedidos</div>}
                {items.slice(0, 30).map(o => {
                  const sl = sla(o), nx = allowedNext(role, o.status).find(x => x === 'recibido' || x === 'preparacion' || x === 'enviado' || x === 'entregado')
                  return (
                    <article key={o.id} className={`kcard ${drag?.id === o.id ? 'dragging' : ''}`} draggable onDragStart={e => { e.dataTransfer.setData('text/plain', o.id); e.dataTransfer.effectAllowed = 'move'; setDrag(o) }} onDragEnd={() => { setDrag(null); setOver(null) }}>
                      <div className="top"><b data-vt-title>PD-{o.number}</b>{sl && <span className={`sla ${sl.cls}`}><Clock size={11} style={{ verticalAlign: -1 }} /> {sl.h < 1 ? '<1 h' : sl.h < 48 ? `${Math.round(sl.h)} h` : `${Math.round(sl.h / 24)} d`}</span>}{prices && <span className="tnum" style={{ marginLeft: 'auto', fontWeight: 600 }}>{moneyShort(o.total)}</span>}</div>
                      <button style={{ textAlign: 'left' }} onClick={e => openOrder(o.id, e.currentTarget)} aria-label={`Abrir PD-${o.number}`}><div style={{ fontWeight: 600 }}>{o.customer.name}</div><div className="meta"><span>{o.customer.city}</span><span>·</span><span>{relTime(o.createdAt)}</span>{o.carrier && <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 4, alignItems: 'center' }}><Truck size={12} />{o.carrier}</span>}</div></button>
                      {nx && <button className="btn btn-sm" onClick={() => tryMove(o, nx)} aria-label={`Mover PD-${o.number} a ${STATUS_LABEL[nx]}`}>{STATUS_LABEL[nx]}<ArrowRight /></button>}
                    </article>)
                })}
              </div>
            </section>)
        })}
      </div>
      {cancelled > 0 && <p className="faint">{cancelled} pedidos cancelados en los últimos 7 días (no se muestran en el tablero). Búscalos en «Pedidos».</p>}
    </div>
  )
}
