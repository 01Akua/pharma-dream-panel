import { useMemo, useState } from 'react'
import { AlertTriangle, Boxes, Check, DollarSign, PackageCheck, Receipt, TrendingUp, Truck } from 'lucide-react'
import { TimeChart } from '../components/charts'
import { Avatar, Empty, PageHead, StatusBadge } from '../components/kit'
import { dateShort, hoursSince, money, moneyShort, num, relTime } from '../lib/format'
import { ROLE_LABEL } from '../lib/perms'
import { dailySeries, salesByCity, sum, topProducts } from '../lib/stats'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { Kpi } from './Overview'

const hello = () => { const h = new Date().getHours(); return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches' }
const today = () => new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })

/** Resumen de Ventas: qué se vendió, qué falta confirmar y quién compra. */
export function SalesDesk() {
  const { user, state, changeStatus } = useStore()
  const { go, openOrder, toast } = useUi()
  const [range, setRange] = useState<7 | 30>(30)
  const series = useMemo(() => dailySeries(state.orders, 30), [state.orders])
  const t = series[series.length - 1]!, y = series[series.length - 2]!
  const last14 = series.slice(-14)
  const month = state.orders.filter(o => o.status !== 'cancelado' && hoursSince(o.createdAt) < 24 * 30)
  const ticket = month.length ? sum(month.map(o => o.total)) / month.length : 0
  const toConfirm = state.orders.filter(o => o.status === 'recibido')
  const tops = useMemo(() => topProducts(state.orders, state.products, Date.now() - 30 * 864e5, 5), [state.orders, state.products])
  const cities = useMemo(() => salesByCity(state.orders, Date.now() - 30 * 864e5, 5), [state.orders])
  const maxTop = Math.max(...tops.map(x => x.revenue), 1), maxCity = Math.max(...cities.map(c => c.total), 1)
  const delta = y.sales ? ((t.sales - y.sales) / y.sales) * 100 : null
  const data = series.slice(-range).map(d => ({ label: dateShort(d.date.toISOString()).replace('.', ''), value: d.sales, sub: `${d.count} pedidos · ${dateShort(d.date.toISOString())}` }))
  const confirm = (id: string, n: number) => { const r = changeStatus(id, 'preparacion'); toast(r.ok ? { tone: 'ok', title: `PD-${n} confirmado`, body: 'Pasó a preparación; Inventario lo alistará.' } : { tone: 'error', title: 'No se pudo', body: r.reason }) }
  return (
    <div className="page">
      <PageHead title={`${hello()}, ${user!.name.split(' ')[0]}`} sub={<>{today()} · <b>{toConfirm.length}</b> pedidos por confirmar · <b>{t.count}</b> ventas hoy</>}>
        <button className="btn btn-primary" onClick={() => go('pedidos')}><Receipt />Ver pedidos</button>
      </PageHead>
      <div className="grid g-4">
        <Kpi label="Ventas de hoy" icon={<DollarSign />} value={t.sales} fmt={n => money(Math.round(n))} delta={delta} series={last14.map(d => d.sales)} />
        <Kpi label="Pedidos de hoy" icon={<Receipt />} value={t.count} fmt={n => String(Math.round(n))} series={last14.map(d => d.count)} />
        <Kpi label="Ticket promedio · 30 d" icon={<TrendingUp />} value={ticket} fmt={n => money(Math.round(n))} series={last14.map(d => (d.count ? d.sales / d.count : 0))} />
        <Kpi label="Por confirmar" icon={<PackageCheck />} value={toConfirm.length} fmt={n => String(Math.round(n))} series={last14.map(d => d.count)} />
      </div>
      <div className="grid g-21">
        <section className="card">
          <div className="card-head"><div><h2>Ventas</h2><div className="sub">{moneyShort(sum(series.slice(-range).map(d => d.sales)))} en {range} días</div></div>
            <div className="seg right" role="group" aria-label="Rango">{([7, 30] as const).map(r => <button key={r} aria-pressed={range === r} onClick={() => setRange(r)}>{r} d</button>)}</div></div>
          <div className="card-pad"><TimeChart height={300} data={data} format={n => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : n >= 1e3 ? `${Math.round(n / 1e3)} mil` : String(n))} /></div>
        </section>
        <section className="card">
          <div className="card-head"><h2>Por confirmar</h2><button className="btn btn-sm btn-ghost right" onClick={() => go('seguimiento')}>Tablero</button></div>
          <div className="list" style={{ marginTop: 10 }}>
            {toConfirm.length === 0 ? <Empty icon={<Check />} title="Todo confirmado" body="No hay pedidos esperando." /> : toConfirm.slice(0, 6).map(o => (
              <div key={o.id} className="list-row">
                <Avatar name={o.customer.name} />
                <button className="grow" style={{ textAlign: 'left' }} onClick={e => openOrder(o.id, e.currentTarget)}><b data-vt-title>PD-{o.number}</b><small>{o.customer.name} · {relTime(o.createdAt)} · {moneyShort(o.total)}</small></button>
                <button className="btn btn-sm" onClick={() => confirm(o.id, o.number)}>Confirmar</button>
              </div>))}
          </div>
        </section>
      </div>
      <div className="grid g-2">
        <section className="card"><div className="card-head"><h2>Más vendidos · 30 d</h2></div><div style={{ padding: '10px 0 14px' }}>
          {tops.map((x, i) => <div className="hbar" key={x.product.id} style={{ ['--i' as string]: i }}><span className="ellipsis">{x.product.name}</span><div className="bar"><i style={{ ['--i' as string]: 0, width: `${(x.revenue / maxTop) * 100}%` }} /></div><b className="tnum" style={{ fontSize: 13 }}>{moneyShort(x.revenue)}</b></div>)}</div></section>
        <section className="card"><div className="card-head"><h2>Ventas por ciudad · 30 d</h2></div><div style={{ padding: '10px 0 14px' }}>
          {cities.map((c, i) => <div className="hbar" key={c.city} style={{ ['--i' as string]: i }}><span>{c.city}</span><div className="bar"><i style={{ ['--i' as string]: 0, width: `${(c.total / maxCity) * 100}%` }} /></div><b className="tnum" style={{ fontSize: 13 }}>{moneyShort(c.total)}</b></div>)}</div></section>
      </div>
    </div>
  )
}

/** Resumen de Inventario: qué reponer y qué alistar. Sin precios ni dinero. */
export function StockDesk() {
  const { user, state, changeStatus } = useStore()
  const { go, openOrder, openProduct, toast } = useUi()
  const low = state.products.filter(p => p.stock < p.minStock).sort((a, b) => a.stock / a.minStock - b.stock / b.minStock)
  const units = sum(state.products.map(p => p.stock))
  const toPick = state.orders.filter(o => o.status === 'recibido' || o.status === 'preparacion')
  const inPrep = state.orders.filter(o => o.status === 'preparacion').length
  const rotation = useMemo(() => state.products.map(p => ({ p, days: p.sold30 > 0 ? Math.floor(p.stock / (p.sold30 / 30)) : null })).sort((a, b) => (a.days ?? 9999) - (b.days ?? 9999)).slice(0, 6), [state.products])
  const maxDays = Math.max(...rotation.map(r => r.days ?? 0), 1)
  const pick = (id: string, n: number) => { const r = changeStatus(id, 'preparacion'); toast(r.ok ? { tone: 'ok', title: `PD-${n} en preparación` } : { tone: 'error', title: 'No se pudo', body: r.reason }) }
  const spark = state.products.slice(0, 14).map(p => p.stock)
  return (
    <div className="page">
      <PageHead title={`${hello()}, ${user!.name.split(' ')[0]}`} sub={<>{today()} · <b>{low.length}</b> productos bajo el mínimo · <b>{toPick.length - inPrep}</b> pedidos por alistar</>}>
        <button className="btn btn-primary" onClick={() => go('productos')}><Boxes />Ver inventario</button>
      </PageHead>
      <div className="grid g-4">
        <Kpi label="Unidades en bodega" icon={<Boxes />} value={units} fmt={n => num(Math.round(n))} series={spark} />
        <Kpi label="Bajo el mínimo" icon={<AlertTriangle />} value={low.length} fmt={n => String(Math.round(n))} series={spark.map(v => v % 7)} />
        <Kpi label="Por alistar" icon={<PackageCheck />} value={toPick.length - inPrep} fmt={n => String(Math.round(n))} series={spark.map(v => v % 5)} />
        <Kpi label="En preparación" icon={<Truck />} value={inPrep} fmt={n => String(Math.round(n))} series={spark.map(v => v % 4)} />
      </div>
      <div className="grid g-21">
        <section className="card">
          <div className="card-head"><div><h2>Reponer primero</h2><div className="sub">Ordenado por urgencia frente al mínimo</div></div><button className="btn btn-sm btn-ghost right" onClick={() => go('productos')}>Ver todo</button></div>
          <div className="list" style={{ marginTop: 10 }}>
            {low.length === 0 ? <Empty icon={<Check />} title="Inventario sano" /> : low.map(p => (
              <button key={p.id} className="list-row" onClick={() => { go('productos'); openProduct(p.id) }}>
                <span className="avatar" style={{ background: p.hue, color: '#fff', borderRadius: 10 }}><Boxes size={15} /></span>
                <div className="grow"><b className="ellipsis" style={{ display: 'block' }}>{p.name}</b><small>{p.sku} · mínimo {p.minStock} u. · faltan {p.minStock - p.stock}</small></div><span className="badge t-bad plain">{p.stock} u.</span>
              </button>))}
          </div>
        </section>
        <section className="card">
          <div className="card-head"><h2>Por alistar</h2><button className="btn btn-sm btn-ghost right" onClick={() => go('pedidos')}>Ver todo</button></div>
          <div className="list" style={{ marginTop: 10 }}>
            {toPick.length === 0 ? <Empty icon={<Check />} title="Nada por alistar" /> : toPick.slice(0, 6).map(o => (
              <div key={o.id} className="list-row">
                <button className="grow" style={{ textAlign: 'left' }} onClick={e => openOrder(o.id, e.currentTarget)}><b data-vt-title>PD-{o.number}</b><small>{o.items.reduce((a, i) => a + i.qty, 0)} u. · {o.customer.city} · {relTime(o.createdAt)}</small></button>
                {o.status === 'recibido' ? <button className="btn btn-sm" onClick={() => pick(o.id, o.number)}>Alistar</button> : <StatusBadge status={o.status} />}
              </div>))}
          </div>
        </section>
      </div>
      <section className="card"><div className="card-head"><div><h2>Cobertura de inventario</h2><div className="sub">Días que alcanza el stock al ritmo de ventas de los últimos 30 días</div></div></div><div style={{ padding: '10px 0 14px' }}>
        {rotation.map((r, i) => <div className="hbar" key={r.p.id} style={{ ['--i' as string]: i }}><span className="ellipsis">{r.p.name}</span><div className="bar"><i style={{ ['--i' as string]: 0, width: `${((r.days ?? 0) / maxDays) * 100}%` }} /></div><b className="tnum" style={{ fontSize: 13 }}>{r.days == null ? '—' : `${r.days} d`}</b></div>)}</div></section>
    </div>
  )
}

/** Pulso del equipo (solo CEO): actividad reciente y quién está conectado. */
export function TeamPulse() {
  const { state } = useStore()
  const recent = state.audit.slice(0, 6)
  return (
    <div className="grid g-2">
      <section className="card"><div className="card-head"><h2>Equipo</h2><span className="sub right">{state.users.filter(u => u.active).length} activos</span></div>
        <div className="list" style={{ marginTop: 10 }}>{state.users.filter(u => u.active).map(u => (
          <div key={u.id} className="list-row"><Avatar name={u.name} /><div className="grow"><b>{u.name}</b><small>{ROLE_LABEL[u.role]} · visto {relTime(u.lastSeen)}</small></div></div>))}</div></section>
      <section className="card"><div className="card-head"><h2>Actividad reciente</h2></div>
        <div className="list" style={{ marginTop: 10 }}>{recent.length === 0 ? <Empty title="Sin actividad" /> : recent.map(a => (
          <div key={a.id} className="list-row"><Avatar name={a.userName} /><div className="grow"><b>{a.action} · {a.target}</b><small>{a.userName} · {relTime(a.at)}</small></div></div>))}</div></section>
    </div>
  )
}
