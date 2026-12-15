import { useMemo, useState } from 'react'
import { Download, FileText, Lock, Printer } from 'lucide-react'
import { Donut, TimeChart } from '../components/charts'
import { Empty, PageHead, useCountUp } from '../components/kit'
import { printJob, type MonthlyDoc } from '../components/PrintSheet'
import { useExporter } from '../components/exporter'
import { dateShort, dayKey, money, moneyShort, num } from '../lib/format'
import { can, PAYMENT_METHODS, STATUS_LABEL, STATUS_ORDER } from '../lib/perms'
import { byStatus, customersCsv, customersFromOrders, dailySeries, grossMargin, isSale, reconciliation, siigoCsv, sum, topProducts } from '../lib/stats'
import type { Order, Product } from '../lib/types'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'

const DAY = 864e5
const pct1 = (n: number) => `${n.toFixed(1).replace('.', ',')} %`
const delta = (a: number, b: number) => (b ? ((a - b) / b) * 100 : null)
const fmtDelta = (d: number | null) => (d == null ? '—' : `${d >= 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(0)} %`)
const fmtAxis = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : n >= 1e3 ? `${Math.round(n / 1e3)} mil` : String(n))
const channelName = (o: Order) => (o.channel === 'web' ? 'Web' : 'WhatsApp')
const dayOfMonth = (o: Order) => String(new Date(o.createdAt).getDate()).padStart(2, '0')

function Stat({ label, value, fmt, note }: { label: string; value: number; fmt: (n: number) => string; note?: string }) {
  const v = useCountUp(value)
  return <div className="card kpi"><div className="label">{label}</div><div className="value tnum">{fmt(v)}</div>{note && <div className="faint" style={{ fontSize: 12.5 }}>{note}</div>}</div>
}

interface Group { key: string; total: number; count: number; units: number }
const EMPTY: Group = { key: 'x', total: 0, count: 0, units: 0 }
function groupBy(orders: Order[], from: number, to: number, key: (o: Order) => string): Map<string, Group> {
  const m = new Map<string, Group>()
  for (const o of orders) {
    const t = +new Date(o.createdAt); if (!isSale(o) || t < from || t >= to) continue
    const k = key(o), g = m.get(k) ?? { key: k, total: 0, count: 0, units: 0 }
    g.total += o.total; g.count++; g.units += o.items.reduce((s, i) => s + i.qty, 0); m.set(k, g)
  }
  return m
}
function productGroup(orders: Order[], products: Product[], from: number, to: number): Map<string, Group> {
  const m = new Map<string, Group>()
  for (const o of orders) {
    const t = +new Date(o.createdAt); if (!isSale(o) || t < from || t >= to) continue
    for (const it of o.items) { const name = products.find(p => p.id === it.productId)?.name ?? it.productId; const g = m.get(name) ?? { key: name, total: 0, count: 0, units: 0 }; g.total += it.qty * it.price; g.units += it.qty; g.count++; m.set(name, g) }
  }
  return m
}
interface Cmp { key: string; cur: number; prev: number; count: number; units: number }
function compare(cur: Map<string, Group>, prev: Map<string, Group>): Cmp[] {
  const keys = new Set([...cur.keys(), ...prev.keys()])
  return [...keys].map(k => ({ key: k, cur: cur.get(k)?.total ?? 0, prev: prev.get(k)?.total ?? 0, count: cur.get(k)?.count ?? 0, units: cur.get(k)?.units ?? 0 })).sort((a, b) => b.cur - a.cur || b.prev - a.prev)
}

function CompareTable({ title, label, rows, prevLabel }: { title: string; label: string; rows: Cmp[]; prevLabel: string }) {
  return (
    <section className="card" style={{ overflow: 'hidden' }}>
      <div className="card-head"><h2>{title}</h2></div>
      {rows.length === 0 ? <Empty title="Sin ventas en el periodo" /> : <div className="table-wrap" style={{ display: 'block', marginTop: 10 }}><table className="t" aria-label={title}>
        <thead><tr><th>{label}</th><th className="num">Este periodo</th><th className="num">{prevLabel}</th><th className="num">Variación</th></tr></thead>
        <tbody>{rows.map(r => { const d = delta(r.cur, r.prev); return <tr key={r.key} style={{ cursor: 'default' }}><td>{r.key}</td><td className="num">{money(r.cur)}</td><td className="num muted">{money(r.prev)}</td><td className="num"><span className={`delta-pill ${d != null && d >= 0 ? 'up' : 'down'}`}>{fmtDelta(d)}</span></td></tr> })}</tbody></table></div>}
    </section>
  )
}

type Tab = 'ventas' | 'diario' | 'semanal' | 'cierre' | 'conciliacion' | 'exportar'

export function Reports() {
  const { user } = useStore()
  const role = user!.role
  const tabs: [Tab, string][] = [['ventas', 'Ventas'], ['diario', 'Resumen diario'], ['semanal', 'Semanal'], ['cierre', 'Cierre mensual']]
  if (can(role, 'export.siigo')) tabs.push(['conciliacion', 'Conciliación'], ['exportar', 'Exportaciones'])
  const [tab, setTab] = useState<Tab>('ventas')
  if (!can(role, 'reports')) return <div className="page"><div className="card"><Empty icon={<Lock />} title="Sin acceso" body="Los reportes están disponibles para CEO, Ventas y Administración." /></div></div>
  const sub = { ventas: 'Ventas, productos, canales y ciudades frente al mes anterior. Los cancelados no cuentan como venta.', diario: 'Cómo va el día: ventas, pendientes y lo más vendido.', semanal: 'Ventas de los últimos 7 días por producto y canal.', cierre: 'Cierre del mes en CSV (Excel) y PDF.', conciliacion: 'Pagos del día por medio de pago, pagados y pendientes, con referencia.', exportar: 'Archivos para contabilidad (Siigo) y bases de datos.' }[tab]
  return (
    <div className="page">
      <PageHead title="Reportes" sub={sub}><div className="seg" role="tablist" aria-label="Tipo de reporte" style={{ flexWrap: 'wrap' }}>{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div></PageHead>
      {tab === 'ventas' && <SalesTab />}
      {tab === 'diario' && <DailyTab />}
      {tab === 'semanal' && <WeeklyTab />}
      {tab === 'cierre' && <MonthlyTab />}
      {tab === 'conciliacion' && <ReconTab />}
      {tab === 'exportar' && <ExportTab />}
    </div>
  )
}

/* ---------- Ventas (con comparativo contra el mes anterior) ---------- */
function SalesTab() {
  const { state } = useStore()
  const exporter = useExporter()
  const [days, setDays] = useState<30 | 60>(30)
  const [by, setBy] = useState<'dia' | 'mes'>('dia')
  const since = Date.now() - days * DAY
  const orders = useMemo(() => state.orders.filter(o => +new Date(o.createdAt) >= since), [state.orders, since])
  const valid = orders.filter(isSale)
  const series = useMemo(() => dailySeries(state.orders, days), [state.orders, days])
  const months = useMemo(() => {
    const m = new Map<string, { label: string; value: number; count: number }>()
    for (const d of dailySeries(state.orders, 62)) { const k = `${d.date.getFullYear()}-${d.date.getMonth()}`; const e = m.get(k) ?? { label: d.date.toLocaleDateString('es-CO', { month: 'long' }), value: 0, count: 0 }; e.value += d.sales; e.count += d.count; m.set(k, e) }
    return [...m.values()]
  }, [state.orders])
  const tops = useMemo(() => topProducts(state.orders, state.products, since), [state.orders, state.products, since])
  const st = byStatus(orders)
  const stList = STATUS_ORDER.filter(s => st[s] > 0)
  const revenue = sum(valid.map(o => o.total))
  const cancelRate = orders.length ? (st.cancelado / orders.length) * 100 : 0
  const data = by === 'dia' ? series.map(d => ({ label: dateShort(d.date.toISOString()).replace('.', ''), value: d.sales, sub: `${d.count} pedidos · ${dateShort(d.date.toISOString())}` })) : months.map(m => ({ label: m.label, value: m.value, sub: `${m.count} pedidos` }))

  // Comparativo: mes en curso (del 1 a hoy) frente al mismo tramo del mes anterior
  const cmp = useMemo(() => {
    const now = Date.now(), d = new Date(now), start = new Date(d.getFullYear(), d.getMonth(), 1).getTime(), ps = new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime(), pe = Math.min(ps + (now - start), start)
    return {
      channel: compare(groupBy(state.orders, start, now + 1, channelName), groupBy(state.orders, ps, pe, channelName)),
      city: compare(groupBy(state.orders, start, now + 1, o => o.customer.city), groupBy(state.orders, ps, pe, o => o.customer.city)).slice(0, 8),
      product: compare(productGroup(state.orders, state.products, start, now + 1), productGroup(state.orders, state.products, ps, pe)).slice(0, 8),
      day: compare(groupBy(state.orders, start, now + 1, dayOfMonth), groupBy(state.orders, ps, pe, dayOfMonth)).sort((a, b) => +a.key - +b.key),
    }
  }, [state.orders, state.products])
  const monthName = new Date().toLocaleDateString('es-CO', { month: 'long' })

  return (<>
    <div className="toolbar">
      <div className="seg" role="group" aria-label="Periodo">{([30, 60] as const).map(d => <button key={d} aria-pressed={days === d} onClick={() => setDays(d)}>{d} días</button>)}</div>
      <button className="btn" onClick={() => exporter('pedidos', `ventas-por-dia-${days}d.csv`, ['Fecha', 'Ventas COP', 'Pedidos'], series.map(d => [d.key, d.sales, d.count]), 'Ventas por día exportadas')}><Download />Ventas por día</button>
      <button className="btn" onClick={() => exporter('pedidos', `mas-vendidos-${days}d.csv`, ['SKU', 'Producto', 'Unidades', 'Ingresos COP'], tops.map(t => [t.product.sku, t.product.name, t.units, t.revenue]), 'Más vendidos exportado')}><Download />Más vendidos</button>
    </div>
    <div className="grid g-4">
      <Stat label="Ventas del periodo" value={revenue} fmt={n => money(Math.round(n))} />
      <Stat label="Pedidos" value={orders.length} fmt={n => num(Math.round(n))} />
      <Stat label="Ticket promedio" value={valid.length ? revenue / valid.length : 0} fmt={n => money(Math.round(n))} />
      <Stat label="Tasa de cancelación" value={cancelRate} fmt={pct1} />
    </div>
    <section className="card">
      <div className="card-head"><div><h2>Ventas</h2><div className="sub">{moneyShort(revenue)} · {by === 'dia' ? 'por día' : 'por mes'}</div></div><div className="seg right" role="group" aria-label="Agrupar"><button aria-pressed={by === 'dia'} onClick={() => setBy('dia')}>Por día</button><button aria-pressed={by === 'mes'} onClick={() => setBy('mes')}>Por mes</button></div></div>
      <div className="card-pad"><TimeChart data={data} format={fmtAxis} kind={by === 'dia' ? 'area' : 'bar'} /></div>
    </section>
    <p className="hint">Comparativo: {monthName} (del 1 a hoy) frente al mismo tramo del mes anterior.</p>
    <div className="grid g-2">
      <CompareTable title="Por canal" label="Canal" rows={cmp.channel} prevLabel="Mes anterior" />
      <CompareTable title="Por producto" label="Producto" rows={cmp.product} prevLabel="Mes anterior" />
      <CompareTable title="Por ciudad" label="Ciudad" rows={cmp.city} prevLabel="Mes anterior" />
      <CompareTable title="Por día del mes" label="Día" rows={cmp.day} prevLabel="Mismo día, mes anterior" />
    </div>
    <section className="card"><div className="card-head"><h2>Pedidos por estado</h2></div><div className="card-pad" style={{ display: 'flex', gap: 28, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
      <Donut size={150} slices={stList.map(s => ({ label: STATUS_LABEL[s], value: st[s], color: `var(--s-${s})` }))} center={{ big: String(orders.length), small: 'pedidos' }} />
      <div className="legend" style={{ minWidth: 220, flex: '1 1 220px', maxWidth: 360 }}>{stList.map(s => <div key={s} style={{ ['--c' as string]: `var(--s-${s})` }}><i />{STATUS_LABEL[s]}<b>{st[s]}</b></div>)}</div></div></section>
  </>)
}

/* ---------- Resumen diario ---------- */
function DailyTab() {
  const { user, state } = useStore()
  const [day, setDay] = useState(dayKey(new Date()))
  const [from, to] = useMemo(() => { const s = new Date(day + 'T00:00:00').getTime(); return [s, s + DAY] }, [day])
  const dayOrders = state.orders.filter(o => +new Date(o.createdAt) >= from && +new Date(o.createdAt) < to)
  const sales = dayOrders.filter(isSale)
  const revenue = sum(sales.map(o => o.total))
  const ch = groupBy(state.orders, from, to, channelName)
  const prod = [...productGroup(state.orders, state.products, from, to).values()].sort((a, b) => b.total - a.total)
  const margin = can(user!.role, 'margins') ? grossMargin(state.orders, state.products, state.params, from, to) : null
  const pending = dayOrders.filter(o => o.status === 'pendiente_pago').length
  return (<>
    <div className="toolbar"><label className="field" style={{ width: 200 }}><span>Día</span><input className="input" type="date" value={day} max={dayKey(new Date())} onChange={e => e.target.value && setDay(e.target.value)} aria-label="Día del resumen" /></label></div>
    <div className="grid g-4">
      <Stat label="Ventas del día" value={revenue} fmt={n => money(Math.round(n))} />
      <Stat label="Pedidos vendidos" value={sales.length} fmt={n => String(Math.round(n))} note={`${pending} pendientes de pago`} />
      <Stat label="Ticket promedio" value={sales.length ? revenue / sales.length : 0} fmt={n => money(Math.round(n))} />
      {margin ? <Stat label="Margen bruto" value={margin.marginPct} fmt={pct1} /> : <Stat label="Unidades" value={sum(sales.map(o => sum(o.items.map(i => i.qty))))} fmt={n => String(Math.round(n))} />}
    </div>
    <div className="grid g-2">
      <section className="card"><div className="card-head"><h2>Por canal</h2></div><div className="list" style={{ marginTop: 10 }}>
        {['Web', 'WhatsApp'].map(k => <div className="list-row" key={k}><div className="grow"><b>{k}</b><small>{ch.get(k)?.count ?? 0} pedidos</small></div><b className="tnum">{money(ch.get(k)?.total ?? 0)}</b></div>)}</div></section>
      <section className="card"><div className="card-head"><h2>Lo más vendido</h2></div><div className="list" style={{ marginTop: 10 }}>
        {prod.length === 0 ? <Empty title="Sin ventas este día" /> : prod.slice(0, 6).map(p => <div className="list-row" key={p.key}><div className="grow"><b className="ellipsis" style={{ display: 'block' }}>{p.key}</b><small>{p.units} u.</small></div><b className="tnum">{money(p.total)}</b></div>)}</div></section>
    </div>
  </>)
}

/* ---------- Semanal ---------- */
function WeeklyTab() {
  const { state } = useStore()
  const exporter = useExporter()
  const w = useMemo(() => {
    const end = new Date(); end.setHours(0, 0, 0, 0)
    const to = end.getTime() + DAY, from = to - 7 * DAY, pFrom = from - 7 * DAY
    return { product: compare(productGroup(state.orders, state.products, from, to), productGroup(state.orders, state.products, pFrom, from)), channel: compare(groupBy(state.orders, from, to, channelName), groupBy(state.orders, pFrom, from, channelName)) }
  }, [state.orders, state.products])
  const total = sum(w.product.map(r => r.cur))
  const csv = () => exporter('pedidos', 'semanal.csv', ['Sección', 'Concepto', 'Ventas COP', 'Semana anterior COP'], [...w.channel.map(r => ['Canal', r.key, r.cur, r.prev]), ...w.product.map(r => ['Producto', r.key, r.cur, r.prev])], 'Reporte semanal exportado')
  return (<>
    <div className="toolbar"><span className="muted">Últimos 7 días · <b>{money(total)}</b></span><button className="btn" style={{ marginLeft: 'auto' }} onClick={csv}><Download />Exportar CSV</button></div>
    <div className="grid g-2">
      <CompareTable title="Semana por producto" label="Producto" rows={w.product} prevLabel="Semana anterior" />
      <CompareTable title="Semana por canal" label="Canal" rows={w.channel} prevLabel="Semana anterior" />
    </div>
  </>)
}

/* ---------- Cierre mensual (CSV y PDF) ---------- */
function MonthlyTab() {
  const { user, state, recordExport } = useStore()
  const exporter = useExporter(); const { toast } = useUi()
  const [which, setWhich] = useState<'actual' | 'anterior'>('actual')
  const m = useMemo(() => {
    const now = new Date(), a = which === 'actual' ? new Date(now.getFullYear(), now.getMonth(), 1) : new Date(now.getFullYear(), now.getMonth() - 1, 1)
    const from = a.getTime(), to = new Date(a.getFullYear(), a.getMonth() + 1, 1).getTime(), pFrom = new Date(a.getFullYear(), a.getMonth() - 1, 1).getTime()
    const cur = groupBy(state.orders, from, to, () => 'x').get('x') ?? EMPTY, prev = groupBy(state.orders, pFrom, from, () => 'x').get('x') ?? EMPTY
    return {
      name: a.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }), cur, prev, from,
      channel: compare(groupBy(state.orders, from, to, channelName), groupBy(state.orders, pFrom, from, channelName)),
      product: compare(productGroup(state.orders, state.products, from, to), productGroup(state.orders, state.products, pFrom, from)),
      city: compare(groupBy(state.orders, from, to, o => o.customer.city), groupBy(state.orders, pFrom, from, o => o.customer.city)),
      day: compare(groupBy(state.orders, from, to, dayOfMonth), groupBy(state.orders, pFrom, from, dayOfMonth)).filter(r => r.cur > 0).sort((a, b) => +a.key - +b.key),
      pay: PAYMENT_METHODS.map(p => ({ key: p as string, total: sum(state.orders.filter(o => isSale(o) && o.payment === p && +new Date(o.createdAt) >= from && +new Date(o.createdAt) < to).map(o => o.total)) })),
      margin: can(user!.role, 'margins') ? grossMargin(state.orders, state.products, state.params, from, to) : null,
    }
  }, [state.orders, state.products, state.params, which, user])
  const d = delta(m.cur.total, m.prev.total)
  const doc = (): MonthlyDoc => ({
    title: `Cierre mensual · ${m.name}`, generatedBy: user!.name,
    kpis: [['Ventas del mes', money(m.cur.total)], ['Mes anterior', money(m.prev.total)], ['Variación', fmtDelta(d)], ['Pedidos vendidos', num(m.cur.count)], ['Ticket promedio', money(m.cur.count ? m.cur.total / m.cur.count : 0)], ['Margen bruto', m.margin ? pct1(m.margin.marginPct) : 'Reservado']],
    tables: [
      { title: 'Por canal', headers: ['Canal', 'Ventas COP', 'Mes anterior COP', 'Variación'], rows: m.channel.map(r => [r.key, money(r.cur), money(r.prev), fmtDelta(delta(r.cur, r.prev))]) },
      { title: 'Por producto', headers: ['Producto', 'Ventas COP', 'Mes anterior COP', 'Variación'], rows: m.product.map(r => [r.key, money(r.cur), money(r.prev), fmtDelta(delta(r.cur, r.prev))]) },
      { title: 'Por ciudad', headers: ['Ciudad', 'Ventas COP', 'Mes anterior COP', 'Variación'], rows: m.city.map(r => [r.key, money(r.cur), money(r.prev), fmtDelta(delta(r.cur, r.prev))]) },
      { title: 'Por medio de pago', headers: ['Medio', 'Ventas COP'], rows: m.pay.map(r => [r.key, money(r.total)]) },
    ],
  })
  const csv = () => {
    const rows: (string | number)[][] = [['Resumen', 'Ventas del mes', m.cur.count, m.cur.total, m.prev.total, d == null ? '' : Math.round(d)]]
    if (m.margin) rows.push(['Resumen', 'Margen bruto (%)', '', Number(m.margin.marginPct.toFixed(1)), '', ''])
    const add = (sec: string, list: Cmp[]) => list.forEach(r => { const dd = delta(r.cur, r.prev); rows.push([sec, r.key, r.count, r.cur, r.prev, dd == null ? '' : Math.round(dd)]) })
    add('Canal', m.channel); add('Producto', m.product); add('Ciudad', m.city); add('Día del mes', m.day)
    m.pay.forEach(r => rows.push(['Medio de pago', r.key, '', r.total, '', '']))
    exporter('pedidos', `cierre-mensual-${new Date(m.from).toISOString().slice(0, 7)}.csv`, ['Sección', 'Concepto', 'Pedidos', 'Ventas COP', 'Mes anterior COP', 'Variación %'], rows, 'Cierre mensual exportado (CSV)')
  }
  const pdf = () => {
    const r = recordExport('pedidos', m.channel.length + m.product.length + m.city.length)
    if (!r.ok) { toast({ tone: 'error', title: 'No se pudo generar el PDF', body: r.reason }); return }
    toast({ tone: 'info', title: 'Cierre mensual listo para imprimir', body: 'Elige «Guardar como PDF» en el diálogo de impresión.' })
    printJob({ kind: 'monthly', doc: doc() })
  }
  return (<>
    <div className="toolbar">
      <div className="seg" role="group" aria-label="Mes"><button aria-pressed={which === 'actual'} onClick={() => setWhich('actual')}>Mes en curso</button><button aria-pressed={which === 'anterior'} onClick={() => setWhich('anterior')}>Mes anterior</button></div>
      <button className="btn" style={{ marginLeft: 'auto' }} onClick={csv}><Download />Cierre en CSV</button>
      <button className="btn btn-primary" onClick={pdf}><Printer />Cierre en PDF</button>
    </div>
    <div className="grid g-4">
      <Stat label={`Ventas · ${m.name}`} value={m.cur.total} fmt={n => money(Math.round(n))} note={`${fmtDelta(d)} vs. mes anterior (${moneyShort(m.prev.total)})`} />
      <Stat label="Pedidos vendidos" value={m.cur.count} fmt={n => num(Math.round(n))} />
      <Stat label="Ticket promedio" value={m.cur.count ? m.cur.total / m.cur.count : 0} fmt={n => money(Math.round(n))} />
      {m.margin ? <Stat label="Margen bruto" value={m.margin.marginPct} fmt={pct1} /> : <Stat label="Unidades" value={m.cur.units} fmt={n => num(Math.round(n))} />}
    </div>
    <div className="grid g-2">
      <CompareTable title="Por canal" label="Canal" rows={m.channel} prevLabel="Mes anterior" />
      <CompareTable title="Por producto" label="Producto" rows={m.product} prevLabel="Mes anterior" />
      <CompareTable title="Por ciudad" label="Ciudad" rows={m.city} prevLabel="Mes anterior" />
      <section className="card"><div className="card-head"><h2>Por medio de pago</h2></div><div className="list" style={{ marginTop: 10 }}>{m.pay.map(p => <div className="list-row" key={p.key}><div className="grow"><b>{p.key}</b></div><b className="tnum">{money(p.total)}</b></div>)}</div></section>
    </div>
    {m.margin && <section className="card" style={{ overflow: 'hidden' }}><div className="card-head"><div><h2>Margen bruto por producto</h2><div className="sub">Solo porcentajes; el costo unitario lo ve únicamente Administración.</div></div></div>
      <div className="table-wrap" style={{ display: 'block', marginTop: 10 }}><table className="t" aria-label="Margen por producto"><thead><tr><th>Producto</th><th className="num">Ventas netas</th><th className="num">Margen</th></tr></thead>
        <tbody>{m.margin.byProduct.map(r => <tr key={r.productId} style={{ cursor: 'default' }}><td>{state.products.find(p => p.id === r.productId)?.name}</td><td className="num">{money(Math.round(r.revenue))}</td><td className="num">{pct1(r.marginPct)}</td></tr>)}</tbody></table></div></section>}
  </>)
}

/* ---------- Conciliación diaria ---------- */
function ReconTab() {
  const { state } = useStore()
  const exporter = useExporter()
  const [day, setDay] = useState(dayKey(new Date()))
  const rec = useMemo(() => reconciliation(state.orders, new Date(day + 'T12:00:00')), [state.orders, day])
  const paid = sum(rec.map(r => r.paidTotal)), pend = sum(rec.map(r => r.pendingTotal))
  const csv = () => exporter('pedidos', `conciliacion-${day}.csv`, ['Medio de pago', 'Estado', 'Pedido', 'Referencia', 'Total COP'], rec.flatMap(r => [...r.paid.map(x => [r.method, 'Pagado', `PD-${x.number}`, x.ref, x.total]), ...r.pending.map(x => [r.method, 'Pendiente', `PD-${x.number}`, x.ref, x.total])]), 'Conciliación exportada')
  return (<>
    <div className="toolbar"><label className="field" style={{ width: 200 }}><span>Día</span><input className="input" type="date" value={day} max={dayKey(new Date())} onChange={e => e.target.value && setDay(e.target.value)} aria-label="Día de la conciliación" /></label>
      <button className="btn" style={{ marginLeft: 'auto' }} onClick={csv}><Download />Exportar conciliación</button></div>
    <div className="grid g-2"><Stat label="Pagados" value={paid} fmt={n => money(Math.round(n))} /><Stat label="Pendientes de pago" value={pend} fmt={n => money(Math.round(n))} /></div>
    <div className="grid g-2">
      {rec.map(r => (
        <section className="card" key={r.method} aria-label={`Conciliación ${r.method}`}>
          <div className="card-head"><div><h2>{r.method}</h2><div className="sub">{r.paid.length} pagados · {r.pending.length} pendientes</div></div><b className="tnum right">{money(r.paidTotal)}</b></div>
          <div className="list" style={{ marginTop: 10 }}>
            {r.paid.length + r.pending.length === 0 ? <Empty title="Sin movimientos" /> : <>
              {r.paid.map(x => <div className="list-row" key={`p${x.number}`}><div className="grow"><b>PD-{x.number}</b><small>Ref. {x.ref || 'sin referencia'}</small></div><span className="badge t-ok">Pagado</span><span className="tnum">{money(x.total)}</span></div>)}
              {r.pending.map(x => <div className="list-row" key={`q${x.number}`}><div className="grow"><b>PD-{x.number}</b><small>Ref. {x.ref || 'sin referencia'}</small></div><span className="badge t-warn">Pendiente</span><span className="tnum">{money(x.total)}</span></div>)}</>}
          </div>
        </section>))}
    </div>
  </>)
}

/* ---------- Exportaciones (Siigo y clientes) ---------- */
function ExportTab() {
  const { user, state } = useStore()
  const exporter = useExporter()
  const [which, setWhich] = useState<'actual' | 'anterior'>('actual')
  const list = useMemo(() => {
    const n = new Date(), a = which === 'actual' ? new Date(n.getFullYear(), n.getMonth(), 1) : new Date(n.getFullYear(), n.getMonth() - 1, 1), from = a.getTime(), to = new Date(a.getFullYear(), a.getMonth() + 1, 1).getTime()
    return state.orders.filter(o => +new Date(o.createdAt) >= from && +new Date(o.createdAt) < to)
  }, [state.orders, which])
  const stamp = new Date().toISOString().slice(0, 10)
  const canClients = can(user!.role, 'customers.export')
  return (<>
    <div className="toolbar"><div className="seg" role="group" aria-label="Periodo de exportación"><button aria-pressed={which === 'actual'} onClick={() => setWhich('actual')}>Mes en curso</button><button aria-pressed={which === 'anterior'} onClick={() => setWhich('anterior')}>Mes anterior</button></div></div>
    <div className="grid g-2">
      <section className="card card-pad" style={{ display: 'grid', gap: 12 }}>
        <div><h2 style={{ fontSize: 20 }}>Pedidos para Siigo</h2><p className="muted" style={{ marginTop: 6 }}>CSV con formato de importación, una fila por producto vendido ({list.filter(isSale).length} pedidos del periodo). La integración directa con Siigo queda para una fase 2.</p></div>
        <div><button className="btn btn-primary" onClick={() => { const { headers, rows } = siigoCsv(list, state.products); exporter('siigo', `siigo-${which === 'actual' ? stamp.slice(0, 7) : 'mes-anterior'}.csv`, headers, rows, 'Archivo para Siigo exportado') }}><FileText />Exportar a Siigo</button></div>
      </section>
      <section className="card card-pad" style={{ display: 'grid', gap: 12 }}>
        <div><h2 style={{ fontSize: 20 }}>Clientes</h2><p className="muted" style={{ marginTop: 6 }}>{canClients ? 'Base de clientes con historial. Solo la Dirección puede exportarla.' : 'La base de clientes solo la exporta la Dirección: contiene teléfonos y correos.'}</p></div>
        <div><button className="btn" disabled={!canClients} onClick={() => { const { headers, rows } = customersCsv(customersFromOrders(state.orders)); exporter('clientes', `clientes-${stamp}.csv`, headers, rows, 'Base de clientes exportada') }}><Download />Exportar clientes</button></div>
      </section>
    </div>
  </>)
}
