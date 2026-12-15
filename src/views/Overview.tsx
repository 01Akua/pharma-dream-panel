import { useMemo, useState } from 'react'
import { AlertTriangle, Boxes, Check, ClipboardList, DollarSign, Hourglass, Package, PackageCheck, Percent, RefreshCw, Sparkles, Tag, Timer, Truck, Wallet } from 'lucide-react'
import { Donut, Sparkline, TimeChart } from '../components/charts'
import { ExpiryBadge } from './Products'
import { Avatar, Empty, PageHead, StatusBadge, useCountUp } from '../components/kit'
import { dateShort, hoursSince, money, moneyShort, relTime } from '../lib/format'
import { EXPIRY_LABEL, STATUS_LABEL, STATUS_ORDER, expiryStatus, fefo, isDelayed } from '../lib/perms'
import { byStatus, customersFromOrders, dailySeries, grossMargin, monthCompare, reconciliation, repurchaseDue, sum } from '../lib/stats'
import { SalesDesk, StockDesk, TeamPulse } from './RoleDesks'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'

export function Kpi({ label, icon, value, fmt, delta, series, vs = 'vs. ayer', note }: { label: string; icon: React.ReactNode; value: number; fmt: (n: number) => string; delta?: number | null; series: number[]; vs?: string; note?: string }) {
  const v = useCountUp(value)
  return (
    <div className="card kpi">
      <div className="label">{icon}{label}</div>
      <div className="value tnum">{fmt(v)}</div>
      {delta != null && <div className={`delta ${delta >= 0 ? 'up' : 'down'}`}>{delta >= 0 ? '▲' : '▼'} {Math.abs(Math.round(delta))}% <span className="faint" style={{ fontWeight: 500 }}>{vs}</span></div>}
      {note && <div className="faint" style={{ fontSize: 12.5 }}>{note}</div>}
      <Sparkline values={series} />
    </div>
  )
}

export function Overview() {
  const { user } = useStore()
  switch (user!.role) {
    case 'ventas': return <SalesDesk />
    case 'inventario': return <StockDesk />
    default: return <Dashboard />
  }
}

function Dashboard() {
  const { user, state, simulateOrder } = useStore()
  const { go, openOrder, openProduct } = useUi()
  const role = user!.role, ceo = role === 'ceo'
  const [range, setRange] = useState<7 | 30 | 60>(30)
  const orders = state.orders
  const series = useMemo(() => dailySeries(orders, 60), [orders])
  const last14 = series.slice(-14)
  const mc = useMemo(() => monthCompare(orders), [orders])
  const monthStart = useMemo(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).getTime() }, [])
  const margin = useMemo(() => grossMargin(orders, state.products, state.params, monthStart), [orders, state.products, state.params, monthStart])
  const pend = orders.filter(o => o.status === 'recibido' || o.status === 'preparacion' || o.status === 'pendiente_pago')
  const delayed = orders.filter(o => isDelayed(o))
  const low = state.products.filter(p => p.stock < p.minStock).sort((a, b) => a.stock / a.minStock - b.stock / b.minStock)
  const lotsAlert = state.lots.filter(l => l.qtyLeft > 0 && expiryStatus(l).state !== 'ok').sort(fefo)
  const pendingPrices = state.priceRequests.filter(r => r.status === 'pendiente')
  const attention = orders.filter(o => isDelayed(o) || o.status === 'entrega_fallida' || o.status === 'devolucion_solicitada').slice(0, 5)
  const st = byStatus(orders.filter(o => hoursSince(o.createdAt) < 24 * 30))
  const stList = STATUS_ORDER.filter(s => st[s] > 0)
  const chartData = series.slice(-range).map(d => ({ label: dateShort(d.date.toISOString()).replace('.', ''), value: d.sales, sub: `${d.count} pedidos · ${dateShort(d.date.toISOString())}` }))
  const hour = new Date().getHours(), greet = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches'
  const cust = useMemo(() => customersFromOrders(orders), [orders])
  const due = useMemo(() => repurchaseDue(cust), [cust])
  const recon = useMemo(() => reconciliation(orders), [orders])
  const reconPaid = sum(recon.map(r => r.paidTotal)), reconPend = sum(recon.map(r => r.pendingTotal))
  const toPay = orders.filter(o => o.status === 'pendiente_pago'), toConfirm = orders.filter(o => o.status === 'recibido')
  const carrierIssues = orders.filter(o => o.status === 'entrega_fallida')
  const pct = (n: number) => `${n.toFixed(1).replace('.', ',')} %`

  return (
    <div className="page">
      <PageHead title={`${greet}, ${user!.name.split(' ')[0]}`} sub={<>{new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })} · <b>{pend.length}</b> pedidos por atender · <b>{delayed.length}</b> retrasados · <b>{low.length}</b> productos bajo el mínimo</>}>
        <button className="btn" onClick={() => simulateOrder()} title="Genera un pedido ficticio para ver el flujo en vivo"><Sparkles />Simular pedido nuevo</button>
        <button className="btn btn-primary" onClick={() => go('pedidos')}><ClipboardList />Ver pedidos</button>
      </PageHead>

      {ceo ? (<>
        <div className="grid g-4">
          <Kpi label="Ventas de hoy" icon={<DollarSign />} value={mc.today.sales} fmt={n => money(Math.round(n))} delta={mc.deltaToday} series={last14.map(d => d.sales)} />
          <Kpi label="Ventas del mes" icon={<Wallet />} value={mc.monthToDate.sales} fmt={n => money(Math.round(n))} delta={mc.deltaMonth} vs="vs. mes anterior" series={last14.map(d => d.sales)} />
          <Kpi label="Pendientes · retrasados" icon={<Hourglass />} value={pend.length} fmt={n => String(Math.round(n))} note={`${delayed.length} retrasados frente a los tiempos máximos`} series={last14.map(d => d.count)} />
          <Kpi label="Margen bruto del mes" icon={<Percent />} value={margin.marginPct} fmt={pct} note="Sobre ventas, tras costo, comisión y envío" series={last14.map(d => d.sales)} />
        </div>
        <div className="grid g-4">
          <Kpi label="Ticket promedio · mes" icon={<Truck />} value={mc.monthToDate.ticket} fmt={n => money(Math.round(n))} series={last14.map(d => (d.count ? d.sales / d.count : 0))} />
          <Kpi label="Productos bajo 50 u." icon={<Boxes />} value={low.length} fmt={n => String(Math.round(n))} series={last14.map(d => d.count)} />
          <Kpi label="Lotes por vencer o vencidos" icon={<Timer />} value={lotsAlert.length} fmt={n => String(Math.round(n))} note="Alerta a 90 días del vencimiento" series={last14.map(d => d.count)} />
          <Kpi label="Precios por aprobar" icon={<Tag />} value={pendingPrices.length} fmt={n => String(Math.round(n))} note={pendingPrices.length ? 'Solicitudes de Administración' : 'Sin solicitudes pendientes'} series={last14.map(d => d.count)} />
        </div>
      </>) : (
        <div className="grid g-4">
          <Kpi label="Pendientes de pago" icon={<Wallet />} value={toPay.length} fmt={n => String(Math.round(n))} series={last14.map(d => d.count)} />
          <Kpi label="Por confirmar" icon={<PackageCheck />} value={toConfirm.length} fmt={n => String(Math.round(n))} note="Recibidos: elegir transportadora" series={last14.map(d => d.count)} />
          <Kpi label="Retrasados" icon={<Hourglass />} value={delayed.length} fmt={n => String(Math.round(n))} series={last14.map(d => d.count)} />
          <Kpi label="Novedades de transportadora" icon={<Truck />} value={carrierIssues.length} fmt={n => String(Math.round(n))} note="Entregas fallidas por resolver" series={last14.map(d => d.count)} />
        </div>
      )}

      {ceo ? (
        <div className="grid g-21">
          <section className="card">
            <div className="card-head"><div><h2>Ventas</h2><div className="sub">{moneyShort(sum(series.slice(-range).map(d => d.sales)))} en {range} días</div></div>
              <div className="seg right" role="group" aria-label="Rango">{([7, 30, 60] as const).map(r => <button key={r} aria-pressed={range === r} onClick={() => setRange(r)}>{r} d</button>)}</div></div>
            <div className="card-pad"><TimeChart height={320} data={chartData} format={n => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : n >= 1e3 ? `${Math.round(n / 1e3)} mil` : String(n))} /></div>
          </section>
          <section className="card">
            <div className="card-head"><div><h2>Pedidos por estado</h2><div className="sub">Últimos 30 días</div></div></div>
            <div className="card-pad" style={{ display: 'grid', gap: 18, justifyItems: 'center' }}>
              <Donut size={176} slices={stList.map(s => ({ label: STATUS_LABEL[s], value: st[s], color: `var(--s-${s})` }))} center={{ big: String(sum(Object.values(st))), small: 'pedidos' }} />
              <div className="legend" style={{ width: '100%' }}>{stList.map(s => <div key={s} style={{ ['--c' as string]: `var(--s-${s})` }}><i />{STATUS_LABEL[s]}<b>{st[s]}</b></div>)}</div>
            </div>
          </section>
        </div>
      ) : (
        <div className="grid g-21">
          <section className="card">
            <div className="card-head"><div><h2>Conciliación del día</h2><div className="sub">{money(reconPaid)} pagados · {money(reconPend)} pendientes · por medio de pago</div></div><button className="btn btn-sm btn-ghost right" onClick={() => go('reportes')}>Ver conciliación</button></div>
            <div className="table-wrap" style={{ display: 'block', marginTop: 10 }}><table className="t" aria-label="Conciliación del día">
              <thead><tr><th>Medio</th><th className="num">Pagados</th><th className="num">Pendientes</th></tr></thead>
              <tbody>{recon.map(r => <tr key={r.method}><td>{r.method}</td><td className="num">{r.paid.length} · {money(r.paidTotal)}</td><td className="num">{r.pending.length} · {money(r.pendingTotal)}</td></tr>)}</tbody></table></div>
          </section>
          <section className="card">
            <div className="card-head"><div><h2><RefreshCw size={16} style={{ verticalAlign: '-2px' }} /> Recompras a 30 días</h2><div className="sub">{due.length} clientes para recordar</div></div><button className="btn btn-sm btn-ghost right" onClick={() => go('clientes')}>Ver clientes</button></div>
            <div className="list" style={{ marginTop: 10 }}>{due.length === 0 ? <Empty icon={<Check />} title="Sin recordatorios" /> : due.slice(0, 5).map(c => <div key={c.key} className="list-row"><Avatar name={c.name} /><div className="grow"><b>{c.name}</b><small>{c.city} · hace {c.daysSince} días</small></div></div>)}</div>
          </section>
        </div>
      )}

      <div className="grid g-3">
        <section className="card">
          <div className="card-head"><h2>Requieren atención</h2></div>
          <div className="list" style={{ marginTop: 10 }}>
            {attention.length === 0 ? <Empty icon={<Check />} title="Todo al día" body="No hay pedidos retrasados." /> : attention.map(o => (
              <button key={o.id} className="list-row" onClick={e => openOrder(o.id, e.currentTarget)}>
                <span className="avatar" style={{ background: 'var(--warn-bg)', color: 'var(--warn)' }}><AlertTriangle size={16} /></span>
                <div className="grow"><b><span data-vt-title>PD-{o.number}</span> · {o.customer.name}</b><small>{isDelayed(o) ? 'Retrasado · ' : ''}{STATUS_LABEL[o.status]} {relTime(o.timeline[o.timeline.length - 1]!.at)}</small></div><StatusBadge status={o.status} />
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
          <div className="card-head"><h2>Lotes por vencer</h2><button className="btn btn-sm btn-ghost right" onClick={() => go('productos')}>Ver lotes</button></div>
          <div className="list" style={{ marginTop: 10 }}>
            {lotsAlert.length === 0 ? <Empty icon={<Check />} title="Sin lotes por vencer" body="Ningún lote vence en los próximos 90 días." /> : lotsAlert.slice(0, 5).map(l => { const p = state.products.find(x => x.id === l.productId); return (
              <button key={l.id} className="list-row" onClick={() => { go('productos'); if (p) openProduct(p.id) }} aria-label={`${EXPIRY_LABEL[expiryStatus(l).state]}: ${p?.name} lote ${l.code}`}>
                <div className="grow"><b className="ellipsis" style={{ display: 'block' }}>{p?.name}</b><small>Lote {l.code} · {l.qtyLeft} u.</small></div><ExpiryBadge lot={l} />
              </button>) })}
          </div>
        </section>
      </div>
      {ceo && pendingPrices.length > 0 && (
        <section className="card">
          <div className="card-head"><div><h2>Solicitudes de precio por aprobar</h2><div className="sub">Propuestas de Administración que esperan tu decisión</div></div><button className="btn btn-sm btn-primary right" onClick={() => go('precios')}>Revisar</button></div>
          <div className="list" style={{ marginTop: 10 }}>{pendingPrices.map(r => <div key={r.id} className="list-row"><div className="grow"><b>{state.products.find(p => p.id === r.productId)?.name}</b><small>{money(r.fromPrice)} → {money(r.toPrice)} · {r.requestedBy}</small></div></div>)}</div>
        </section>)}
      {ceo && <TeamPulse />}
    </div>
  )
}
