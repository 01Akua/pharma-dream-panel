import { useMemo, useState } from 'react'
import { AlertTriangle, Check, ClipboardList, DollarSign, MapPin, MessageCircle, Navigation, Package, Phone, PackageCheck, Receipt, Sparkles, Truck } from 'lucide-react'
import { Donut, Sparkline, TimeChart } from '../components/charts'
import { Avatar, Empty, PageHead, StatusBadge, useCountUp } from '../components/kit'
import { dateShort, hoursSince, money, moneyShort, relTime } from '../lib/format'
import { STATUS_LABEL, visibleOrders } from '../lib/perms'
import { byStatus, dailySeries, sum } from '../lib/stats'
import type { Status } from '../lib/types'
import { SalesDesk, StockDesk, TeamPulse } from './RoleDesks'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'

export function Kpi({ label, icon, value, fmt, delta, series }: { label: string; icon: React.ReactNode; value: number; fmt: (n: number) => string; delta?: number | null; series: number[] }) {
  const v = useCountUp(value)
  return (
    <div className="card kpi">
      <div className="label">{icon}{label}</div>
      <div className="value tnum">{fmt(v)}</div>
      {delta != null && <div className={`delta ${delta >= 0 ? 'up' : 'down'}`}>{delta >= 0 ? '▲' : '▼'} {Math.abs(Math.round(delta))}% <span className="faint" style={{ fontWeight: 500 }}>vs. ayer</span></div>}
      <Sparkline values={series} />
    </div>
  )
}

export function Overview() {
  const { user } = useStore()
  switch (user!.role) {
    case 'repartidor': return <Deliveries />
    case 'ventas': return <SalesDesk />
    case 'inventario': return <StockDesk />
    default: return <Dashboard />
  }
}

function Dashboard() {
  const { user, state, simulateOrder } = useStore()
  const { go, openOrder, openProduct } = useUi()
  const [range, setRange] = useState<7 | 30 | 60>(30)
  const orders = state.orders
  const series = useMemo(() => dailySeries(orders, 60), [orders])
  const today = series[series.length - 1]!, yest = series[series.length - 2]!
  const last14 = series.slice(-14)
  const pend = orders.filter(o => o.status === 'recibido' || o.status === 'preparacion')
  const ticket = useMemo(() => { const v = orders.filter(o => o.status !== 'cancelado' && hoursSince(o.createdAt) < 24 * 30); return v.length ? sum(v.map(o => o.total)) / v.length : 0 }, [orders])
  const low = state.products.filter(p => p.stock < p.minStock).sort((a, b) => a.stock / a.minStock - b.stock / b.minStock)
  const attention = orders.filter(o => (o.status === 'recibido' && hoursSince(o.createdAt) > 2) || (o.status === 'preparacion' && hoursSince(o.timeline[o.timeline.length - 1]!.at) > 20)).slice(0, 5)
  const st = byStatus(orders.filter(o => hoursSince(o.createdAt) < 24 * 30))
  const chartData = series.slice(-range).map(d => ({ label: dateShort(d.date.toISOString()).replace('.', ''), value: d.sales, sub: `${d.count} pedidos · ${dateShort(d.date.toISOString())}` }))
  const hour = new Date().getHours(), greet = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches'
  const delta = yest.sales ? ((today.sales - yest.sales) / yest.sales) * 100 : null

  return (
    <div className="page">
      <PageHead title={`${greet}, ${user!.name.split(' ')[0]}`} sub={<>{new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })} · <b>{pend.length}</b> pedidos por atender · <b>{low.length}</b> productos con stock bajo</>}>
        <button className="btn" onClick={() => simulateOrder()} title="Genera un pedido ficticio para ver el flujo en vivo"><Sparkles />Simular pedido nuevo</button>
        <button className="btn btn-primary" onClick={() => go('pedidos')}><ClipboardList />Ver pedidos</button>
      </PageHead>

      <div className="grid g-4">
        <Kpi label="Ventas de hoy" icon={<DollarSign />} value={today.sales} fmt={n => money(Math.round(n))} delta={delta} series={last14.map(d => d.sales)} />
        <Kpi label="Pedidos de hoy" icon={<Receipt />} value={today.count} fmt={n => String(Math.round(n))} series={last14.map(d => d.count)} />
        <Kpi label="Por despachar" icon={<PackageCheck />} value={pend.length} fmt={n => String(Math.round(n))} series={last14.map(d => d.count)} />
        <Kpi label="Ticket promedio" icon={<Truck />} value={ticket} fmt={n => money(Math.round(n))} series={last14.map(d => (d.count ? d.sales / d.count : 0))} />
      </div>

      <div className="grid g-21">
        <section className="card">
          <div className="card-head"><div><h2>Ventas</h2><div className="sub">{moneyShort(sum(series.slice(-range).map(d => d.sales)))} en {range} días</div></div>
            <div className="seg right" role="group" aria-label="Rango">{([7, 30, 60] as const).map(r => <button key={r} aria-pressed={range === r} onClick={() => setRange(r)}>{r} d</button>)}</div></div>
          <div className="card-pad"><TimeChart height={320} data={chartData} format={n => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : n >= 1e3 ? `${Math.round(n / 1e3)} mil` : String(n))} /></div>
        </section>
        <section className="card">
          <div className="card-head"><div><h2>Pedidos por estado</h2><div className="sub">Últimos 30 días</div></div></div>
          <div className="card-pad" style={{ display: 'grid', gap: 18, justifyItems: 'center' }}>
            <Donut size={176} slices={(['entregado', 'enviado', 'preparacion', 'recibido', 'cancelado'] as Status[]).map(s => ({ label: STATUS_LABEL[s], value: st[s], color: `var(--s-${s})` }))} center={{ big: String(sum(Object.values(st))), small: 'pedidos' }} />
            <div className="legend" style={{ width: '100%' }}>{(['entregado', 'enviado', 'preparacion', 'recibido', 'cancelado'] as Status[]).map(s => <div key={s} style={{ ['--c' as string]: `var(--s-${s})` }}><i />{STATUS_LABEL[s]}<b>{st[s]}</b></div>)}</div>
          </div>
        </section>
      </div>

      <div className="grid g-3">
        <section className="card">
          <div className="card-head"><h2>Requieren atención</h2></div>
          <div className="list" style={{ marginTop: 10 }}>
            {attention.length === 0 ? <Empty icon={<Check />} title="Todo al día" body="No hay pedidos retrasados." /> : attention.map(o => (
              <button key={o.id} className="list-row" onClick={e => openOrder(o.id, e.currentTarget)}>
                <span className="avatar" style={{ background: 'var(--warn-bg)', color: 'var(--warn)' }}><AlertTriangle size={16} /></span>
                <div className="grow"><b><span data-vt-title>PD-{o.number}</span> · {o.customer.name}</b><small>{o.status === 'recibido' ? 'Sin atender' : 'En preparación'} {relTime(o.timeline[o.timeline.length - 1]!.at)}</small></div><StatusBadge status={o.status} />
              </button>))}
          </div>
        </section>
        <section className="card">
          <div className="card-head"><h2>Stock bajo</h2><button className="btn btn-sm btn-ghost right" onClick={() => go('productos')}>Ver todo</button></div>
          <div className="list" style={{ marginTop: 10 }}>
            {low.length === 0 ? <Empty icon={<Check />} title="Inventario sano" /> : low.slice(0, 5).map(p => (
              <button key={p.id} className="list-row" onClick={() => { go('productos'); openProduct(p.id) }}>
                <span className="avatar" style={{ background: p.hue, color: '#fff', borderRadius: 10 }}><Package size={15} /></span>
                <div className="grow"><b className="ellipsis" style={{ display: 'block' }}>{p.name}</b><small>Mínimo {p.minStock} u.</small></div><span className="badge t-bad plain">{p.stock} u.</span>
              </button>))}
          </div>
        </section>
        <section className="card">
          <div className="card-head"><h2>Pedidos recientes</h2><button className="btn btn-sm btn-ghost right" onClick={() => go('pedidos')}>Ver todo</button></div>
          <div className="list" style={{ marginTop: 10 }}>
            {orders.slice(0, 5).map(o => (
              <button key={o.id} className="list-row" onClick={e => openOrder(o.id, e.currentTarget)}>
                <Avatar name={o.customer.name} /><div className="grow"><b data-vt-title>PD-{o.number}</b><small>{o.customer.name} · {relTime(o.createdAt)}</small></div><span className="tnum muted">{moneyShort(o.total)}</span>
              </button>))}
          </div>
        </section>
      </div>
      {user!.role === 'ceo' && <TeamPulse />}
    </div>
  )
}

/** Vista del repartidor: móvil primero, sin precios ni datos de dinero. */
function Deliveries() {
  const { user, state, changeStatus } = useStore()
  const { toast, openOrder } = useUi()
  const mine = visibleOrders(user!.role, user!.id, state.orders)
  const toDeliver = mine.filter(o => o.status === 'enviado'), toDepart = mine.filter(o => o.status === 'preparacion')
  const doneToday = mine.filter(o => o.status === 'entregado' && o.timeline[o.timeline.length - 1]!.by === user!.name && hoursSince(o.timeline[o.timeline.length - 1]!.at) < 24).length
  const act = (id: string, n: number, to: Status) => { const r = changeStatus(id, to); toast(r.ok ? { tone: 'ok', title: `PD-${n} → ${STATUS_LABEL[to]}` } : { tone: 'error', title: 'No se pudo', body: r.reason }) }
  const card = (o: (typeof mine)[number], to: Status, cta: string) => {
    const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${o.customer.address}, ${o.customer.city}`)}`, tel = o.customer.phone.replace(/\D/g, '')
    return (
      <article key={o.id} className="card dcard">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><b className="display" style={{ fontSize: 20 }}>PD-{o.number}</b><StatusBadge status={o.status} /><button className="btn btn-sm btn-ghost" style={{ marginLeft: 'auto' }} onClick={() => openOrder(o.id)}>Detalle</button></div>
        <div><div className="addr"><MapPin size={16} style={{ verticalAlign: -3, marginRight: 6, color: 'var(--accent-deep)' }} />{o.customer.address}</div><div className="muted">{o.customer.city} · {o.customer.name}</div></div>
        <div className="acts"><a className="btn" href={maps} target="_blank" rel="noreferrer"><Navigation />Cómo llegar</a><a className="btn" href={`tel:+${tel}`}><Phone />Llamar</a></div>
        <div className="acts" style={{ gridTemplateColumns: '1fr auto' }}><button className="btn btn-primary" onClick={() => act(o.id, o.number, to)}><Check />{cta}</button><a className="btn" href={`https://wa.me/${tel}`} target="_blank" rel="noreferrer" aria-label="WhatsApp"><MessageCircle /></a></div>
      </article>)
  }
  return (
    <div className="page">
      <PageHead title="Mis entregas" sub={<><b>{toDeliver.length}</b> por entregar · <b>{toDepart.length}</b> por salir · <b>{doneToday}</b> entregadas hoy</>} />
      {toDeliver.length === 0 && toDepart.length === 0 && <div className="card"><Empty icon={<Check />} title="Sin entregas pendientes" body="Cuando haya pedidos para despachar aparecerán aquí." /></div>}
      {toDeliver.length > 0 && <section style={{ display: 'grid', gap: 14 }}><div className="sec-title" style={{ margin: 0 }}>Por entregar</div><div className="pgrid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>{toDeliver.map(o => card(o, 'entregado', 'Marcar entregado'))}</div></section>}
      {toDepart.length > 0 && <section style={{ display: 'grid', gap: 14 }}><div className="sec-title" style={{ margin: 0 }}>Por salir</div><div className="pgrid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>{toDepart.map(o => card(o, 'enviado', 'Marcar enviado'))}</div></section>}
    </div>
  )
}
