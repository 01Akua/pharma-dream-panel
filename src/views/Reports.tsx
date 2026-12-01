import { useMemo, useState } from 'react'
import { Download, Lock } from 'lucide-react'
import { Donut, TimeChart } from '../components/charts'
import { Empty, PageHead, useCountUp } from '../components/kit'
import { downloadCSV } from '../lib/csv'
import { dateShort, money, moneyShort, num } from '../lib/format'
import { can, STATUS_LABEL } from '../lib/perms'
import { byStatus, dailySeries, salesByCity, sum, topProducts } from '../lib/stats'
import type { Status } from '../lib/types'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'

function Stat({ label, value, fmt }: { label: string; value: number; fmt: (n: number) => string }) {
  const v = useCountUp(value)
  return <div className="card kpi"><div className="label">{label}</div><div className="value tnum">{fmt(v)}</div></div>
}

export function Reports() {
  const { user, state } = useStore()
  const { toast } = useUi()
  const [days, setDays] = useState<30 | 60>(30)
  const [by, setBy] = useState<'dia' | 'mes'>('dia')
  const since = Date.now() - days * 864e5
  const orders = useMemo(() => state.orders.filter(o => +new Date(o.createdAt) >= since), [state.orders, since])
  const valid = orders.filter(o => o.status !== 'cancelado')
  const series = useMemo(() => dailySeries(state.orders, days), [state.orders, days])
  const months = useMemo(() => {
    const m = new Map<string, { label: string; value: number; count: number }>()
    for (const d of dailySeries(state.orders, 62)) { const k = `${d.date.getFullYear()}-${d.date.getMonth()}`; const e = m.get(k) ?? { label: d.date.toLocaleDateString('es-CO', { month: 'long' }), value: 0, count: 0 }; e.value += d.sales; e.count += d.count; m.set(k, e) }
    return [...m.values()]
  }, [state.orders])
  const tops = useMemo(() => topProducts(state.orders, state.products, since), [state.orders, state.products, since])
  const cities = useMemo(() => salesByCity(state.orders, since), [state.orders, since])
  const st = byStatus(orders)
  const revenue = sum(valid.map(o => o.total))
  const maxTop = Math.max(...tops.map(t => t.revenue), 1), maxCity = Math.max(...cities.map(c => c.total), 1)
  const cancelRate = orders.length ? (st.cancelado / orders.length) * 100 : 0
  if (!can(user!.role, 'reports')) return <div className="page"><div className="card"><Empty icon={<Lock />} title="Sin acceso" body="Los reportes están disponibles para CEO, Ventas y Administración." /></div></div>
  const fmtAxis = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : n >= 1e3 ? `${Math.round(n / 1e3)} mil` : String(n))
  const data = by === 'dia' ? series.map(d => ({ label: dateShort(d.date.toISOString()).replace('.', ''), value: d.sales, sub: `${d.count} pedidos · ${dateShort(d.date.toISOString())}` })) : months.map(m => ({ label: m.label, value: m.value, sub: `${m.count} pedidos` }))

  return (
    <div className="page">
      <PageHead title="Reportes" sub="Ventas, productos más vendidos y estado de los pedidos. Los cancelados no cuentan como venta.">
        <div className="seg" role="group" aria-label="Periodo">{([30, 60] as const).map(d => <button key={d} aria-pressed={days === d} onClick={() => setDays(d)}>{d} días</button>)}</div>
        <button className="btn" onClick={() => { downloadCSV(`ventas-por-dia-${days}d.csv`, ['Fecha', 'Ventas COP', 'Pedidos'], series.map(d => [d.key, d.sales, d.count])); toast({ tone: 'ok', title: 'Ventas por día exportadas' }) }}><Download />Ventas por día</button>
        <button className="btn" onClick={() => { downloadCSV(`mas-vendidos-${days}d.csv`, ['SKU', 'Producto', 'Unidades', 'Ingresos COP'], tops.map(t => [t.product.sku, t.product.name, t.units, t.revenue])); toast({ tone: 'ok', title: 'Más vendidos exportado' }) }}><Download />Más vendidos</button>
      </PageHead>
      <div className="grid g-4">
        <Stat label="Ventas del periodo" value={revenue} fmt={n => money(Math.round(n))} />
        <Stat label="Pedidos" value={orders.length} fmt={n => num(Math.round(n))} />
        <Stat label="Ticket promedio" value={valid.length ? revenue / valid.length : 0} fmt={n => money(Math.round(n))} />
        <Stat label="Tasa de cancelación" value={cancelRate} fmt={n => `${n.toFixed(1).replace('.', ',')} %`} />
      </div>
      <section className="card">
        <div className="card-head"><div><h2>Ventas</h2><div className="sub">{moneyShort(revenue)} · {by === 'dia' ? 'por día' : 'por mes'}</div></div><div className="seg right" role="group" aria-label="Agrupar"><button aria-pressed={by === 'dia'} onClick={() => setBy('dia')}>Por día</button><button aria-pressed={by === 'mes'} onClick={() => setBy('mes')}>Por mes</button></div></div>
        <div className="card-pad"><TimeChart data={data} format={fmtAxis} kind={by === 'dia' ? 'area' : 'bar'} /></div>
      </section>
      <div className="grid g-3">
        <section className="card"><div className="card-head"><h2>Más vendidos</h2></div><div style={{ padding: '10px 0 14px' }}>
          {tops.map((t, i) => <div className="hbar" key={t.product.id} style={{ ['--i' as string]: i }}><span className="ellipsis">{t.product.name}</span><div className="bar"><i style={{ ['--i' as string]: 0, width: `${(t.revenue / maxTop) * 100}%` }} /></div><b className="tnum" style={{ fontSize: 13 }}>{t.units} u.</b></div>)}</div></section>
        <section className="card"><div className="card-head"><h2>Por ciudad</h2></div><div style={{ padding: '10px 0 14px' }}>
          {cities.map((c, i) => <div className="hbar" key={c.city} style={{ ['--i' as string]: i }}><span>{c.city}</span><div className="bar"><i style={{ ['--i' as string]: 0, width: `${(c.total / maxCity) * 100}%` }} /></div><b className="tnum" style={{ fontSize: 13 }}>{moneyShort(c.total)}</b></div>)}</div></section>
        <section className="card"><div className="card-head"><h2>Pedidos por estado</h2></div><div className="card-pad" style={{ display: 'grid', gap: 14, justifyItems: 'center' }}>
          <Donut size={150} slices={(['entregado', 'enviado', 'preparacion', 'recibido', 'cancelado'] as Status[]).map(s => ({ label: STATUS_LABEL[s], value: st[s], color: `var(--s-${s})` }))} center={{ big: String(orders.length), small: 'pedidos' }} />
          <div className="legend" style={{ width: '100%' }}>{(['entregado', 'enviado', 'preparacion', 'recibido', 'cancelado'] as Status[]).map(s => <div key={s} style={{ ['--c' as string]: `var(--s-${s})` }}><i />{STATUS_LABEL[s]}<b>{st[s]}</b></div>)}</div></div></section>
      </div>
    </div>
  )
}
