import { dayKey } from './format'
import { PAYMENT_METHODS, STATUS_ORDER } from './perms'
import type { Order, Params, PaymentMethod, Product, Role, SaleChannel, Status } from './types'

const DAY = 864e5
export interface DayStat { date: Date; key: string; sales: number; count: number }

/** Una venta cuenta si está pagada y no se canceló ni se devolvió. */
export const isSale = (o: Order) => o.status !== 'cancelado' && o.status !== 'pendiente_pago' && o.status !== 'devuelto'

/** Ventas y pedidos por día (solo ventas) para los últimos `days` días, incluido hoy. */
export function dailySeries(orders: Order[], days: number, now = Date.now()): DayStat[] {
  const map = new Map<string, DayStat>()
  for (let i = days - 1; i >= 0; i--) { const d = new Date(now - i * DAY); d.setHours(0, 0, 0, 0); map.set(dayKey(d), { date: d, key: dayKey(d), sales: 0, count: 0 }) }
  for (const o of orders) { if (!isSale(o)) continue; const s = map.get(dayKey(new Date(o.createdAt))); if (s) { s.sales += o.total; s.count++ } }
  return [...map.values()]
}
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)

export function topProducts(orders: Order[], products: Product[], sinceMs: number, limit = 6) {
  const m = new Map<string, { units: number; revenue: number }>()
  for (const o of orders) { if (!isSale(o) || +new Date(o.createdAt) < sinceMs) continue; for (const it of o.items) { const c = m.get(it.productId) ?? { units: 0, revenue: 0 }; c.units += it.qty; c.revenue += it.qty * it.price; m.set(it.productId, c) } }
  return [...m.entries()].map(([id, v]) => ({ product: products.find(p => p.id === id)!, ...v })).filter(x => x.product).sort((a, b) => b.revenue - a.revenue).slice(0, limit)
}
export function byStatus(orders: Order[]): Record<Status, number> {
  const r = Object.fromEntries(STATUS_ORDER.map(s => [s, 0])) as Record<Status, number>
  for (const o of orders) r[o.status]++
  return r
}
export function salesByCity(orders: Order[], sinceMs: number, limit = 5) {
  const m = new Map<string, number>()
  for (const o of orders) if (isSale(o) && +new Date(o.createdAt) >= sinceMs) m.set(o.customer.city, (m.get(o.customer.city) ?? 0) + o.total)
  return [...m.entries()].map(([city, total]) => ({ city, total })).sort((a, b) => b.total - a.total).slice(0, limit)
}
export function salesByChannel(orders: Order[], sinceMs: number, untilMs = Infinity): Record<SaleChannel, { total: number; count: number }> {
  const r: Record<SaleChannel, { total: number; count: number }> = { web: { total: 0, count: 0 }, whatsapp: { total: 0, count: 0 } }
  for (const o of orders) { const t = +new Date(o.createdAt); if (isSale(o) && t >= sinceMs && t < untilMs) { r[o.channel].total += o.total; r[o.channel].count++ } }
  return r
}

/* ---------- Comparativos contra el mes anterior ---------- */
export interface Totals { sales: number; count: number; ticket: number }
export function totalsBetween(orders: Order[], fromMs: number, toMs: number): Totals {
  const v = orders.filter(o => isSale(o) && +new Date(o.createdAt) >= fromMs && +new Date(o.createdAt) < toMs)
  const sales = sum(v.map(o => o.total))
  return { sales, count: v.length, ticket: v.length ? sales / v.length : 0 }
}
export const avgTicket = (orders: Order[], fromMs: number, toMs = Infinity) => totalsBetween(orders, fromMs, toMs).ticket
const pctDelta = (a: number, b: number) => (b ? ((a - b) / b) * 100 : null)
export interface MonthCompare {
  today: Totals; yesterday: Totals
  /** Del 1 al día de hoy. */
  monthToDate: Totals
  /** Mismo tramo (días 1..hoy) del mes anterior, para comparar parejo. */
  prevSamePeriod: Totals
  /** Mes anterior completo. */
  prevMonth: Totals
  deltaToday: number | null; deltaMonth: number | null
}
export function monthCompare(orders: Order[], now = Date.now()): MonthCompare {
  const d = new Date(now), start = new Date(d.getFullYear(), d.getMonth(), 1).getTime(), prevStart = new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime()
  const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const prevSameEnd = Math.min(prevStart + (now - start), start)
  const today = totalsBetween(orders, dayStart, now + 1), yesterday = totalsBetween(orders, dayStart - DAY, dayStart)
  const monthToDate = totalsBetween(orders, start, now + 1), prevSamePeriod = totalsBetween(orders, prevStart, prevSameEnd), prevMonth = totalsBetween(orders, prevStart, start)
  return { today, yesterday, monthToDate, prevSamePeriod, prevMonth, deltaToday: pctDelta(today.sales, yesterday.sales), deltaMonth: pctDelta(monthToDate.sales, prevSamePeriod.sales) }
}
/** Ventas por producto del mes en curso vs. mes anterior (mismo tramo). */
export function productCompare(orders: Order[], products: Product[], now = Date.now()) {
  const d = new Date(now), start = new Date(d.getFullYear(), d.getMonth(), 1).getTime(), prevStart = new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime(), prevEnd = Math.min(prevStart + (now - start), start)
  const acc = (from: number, to: number) => { const m = new Map<string, number>(); for (const o of orders) { const t = +new Date(o.createdAt); if (isSale(o) && t >= from && t < to) for (const it of o.items) m.set(it.productId, (m.get(it.productId) ?? 0) + it.qty * it.price) } return m }
  const cur = acc(start, now + 1), prev = acc(prevStart, prevEnd)
  return products.map(p => ({ product: p, current: cur.get(p.id) ?? 0, previous: prev.get(p.id) ?? 0, delta: pctDelta(cur.get(p.id) ?? 0, prev.get(p.id) ?? 0) }))
}

/* ---------- Margen bruto ---------- */
export interface Margin {
  revenue: number
  /** Costo de lo vendido + comisiones por medio de pago + costo de envío por transportadora. Es información interna: la pantalla del CEO muestra solo el % de margen. */
  cost: number; margin: number; marginPct: number
  byProduct: { productId: string; revenue: number; marginPct: number }[]
}
export function grossMargin(orders: Order[], products: Product[], params: Params, fromMs: number, toMs = Infinity): Margin {
  const cost = new Map(products.map(p => [p.id, p.cost])), avgShip = sum(Object.values(params.carrierCosts)) / Math.max(1, Object.values(params.carrierCosts).length)
  let revenue = 0, totalCost = 0
  const prod = new Map<string, { rev: number; cost: number }>()
  for (const o of orders) {
    const t = +new Date(o.createdAt); if (!isSale(o) || t < fromMs || t >= toMs) continue
    const gross = sum(o.items.map(i => i.price * i.qty))
    revenue += o.total
    let cogs = 0
    for (const it of o.items) {
      const share = gross ? (it.price * it.qty) / gross : 0, net = it.price * it.qty - o.discount * share, c = (cost.get(it.productId) ?? 0) * it.qty
      cogs += c
      const e = prod.get(it.productId) ?? { rev: 0, cost: 0 }; e.rev += net; e.cost += c; prod.set(it.productId, e)
    }
    totalCost += cogs + (o.total * (params.commissions[o.payment] ?? 0)) / 100 + (o.carrier ? params.carrierCosts[o.carrier] : avgShip)
  }
  const margin = revenue - totalCost
  return { revenue, cost: totalCost, margin, marginPct: revenue ? (margin / revenue) * 100 : 0, byProduct: [...prod.entries()].map(([productId, e]) => ({ productId, revenue: e.rev, marginPct: e.rev ? ((e.rev - e.cost) / e.rev) * 100 : 0 })).sort((a, b) => b.revenue - a.revenue) }
}

/* ---------- Conciliación diaria por medio de pago ---------- */
export interface ReconRow { method: PaymentMethod; paid: { number: number; ref: string; total: number }[]; pending: { number: number; ref: string; total: number }[]; paidTotal: number; pendingTotal: number }
export function reconciliation(orders: Order[], day = new Date()): ReconRow[] {
  const key = dayKey(day)
  return PAYMENT_METHODS.map(method => {
    const mine = orders.filter(o => o.payment === method && o.status !== 'cancelado' && dayKey(new Date(o.createdAt)) === key)
    const row = (o: Order) => ({ number: o.number, ref: o.paymentRef, total: o.total })
    const paid = mine.filter(o => o.status !== 'pendiente_pago').map(row), pending = mine.filter(o => o.status === 'pendiente_pago').map(row)
    return { method, paid, pending, paidTotal: sum(paid.map(x => x.total)), pendingTotal: sum(pending.map(x => x.total)) }
  })
}

/* ---------- Clientes y recompra a 30 días ---------- */
export interface CustomerRec { key: string; name: string; email: string; phone: string; city: string; orders: number; total: number; lastPurchase: string; history: { id: string; number: number; at: string; total: number }[] }
export function customersFromOrders(orders: Order[]): CustomerRec[] {
  const m = new Map<string, CustomerRec>()
  for (const o of orders) {
    if (!isSale(o)) continue
    const k = o.customer.email.toLowerCase()
    const c = m.get(k) ?? { key: k, name: o.customer.name, email: o.customer.email, phone: o.customer.phone, city: o.customer.city, orders: 0, total: 0, lastPurchase: o.createdAt, history: [] }
    c.orders++; c.total += o.total; c.history.push({ id: o.id, number: o.number, at: o.createdAt, total: o.total })
    if (o.createdAt > c.lastPurchase) { c.lastPurchase = o.createdAt; c.phone = o.customer.phone; c.city = o.customer.city }
    m.set(k, c)
  }
  return [...m.values()].map(c => ({ ...c, history: c.history.sort((a, b) => +new Date(b.at) - +new Date(a.at)) })).sort((a, b) => +new Date(b.lastPurchase) - +new Date(a.lastPurchase))
}
/** Clientes cuya última compra fue hace 30 días o más (hasta `maxDays`): lista de recordatorio de recompra. */
export function repurchaseDue(customers: CustomerRec[], now = Date.now(), maxDays = 90): (CustomerRec & { daysSince: number })[] {
  return customers.map(c => ({ ...c, daysSince: Math.floor((now - +new Date(c.lastPurchase)) / DAY) })).filter(c => c.daysSince >= 30 && c.daysSince <= maxDays).sort((a, b) => a.daysSince - b.daysSince)
}
/** % de clientes que volvieron a comprar dentro de los 30 días siguientes a una compra. */
export function repurchaseRate30(customers: CustomerRec[]): number {
  if (!customers.length) return 0
  const again = customers.filter(c => { const t = c.history.map(h => +new Date(h.at)).sort((a, b) => a - b); return t.some((x, i) => i > 0 && x - t[i - 1]! <= 30 * DAY) }).length
  return (again / customers.length) * 100
}

/* ---------- Exportaciones ---------- */
const dmy = (iso: string) => { const d = new Date(iso); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}` }
/** CSV de pedidos: el teléfono y la dirección solo se incluyen para el CEO (spec §6). */
export function ordersCsv(list: Order[], role: Role, statusLabel: (s: Status) => string) {
  const pii = role === 'ceo'
  const headers = ['Pedido', 'Fecha', 'Canal', 'Cliente', 'Ciudad', ...(pii ? ['Teléfono', 'Dirección'] : []), 'Unidades', 'Descuento COP', 'Total COP', 'Pago', 'Referencia', 'Estado', 'Transportadora', 'Guía', 'Lotes']
  const rows = list.map(o => [`PD-${o.number}`, dmy(o.createdAt), o.channel === 'web' ? 'Web' : 'WhatsApp', o.customer.name, o.customer.city, ...(pii ? [o.customer.phone, o.customer.address] : []),
    o.items.reduce((s, i) => s + i.qty, 0), o.discount, o.total, o.payment, o.paymentRef, statusLabel(o.status), o.carrier ?? '', o.guide ?? '', o.items.flatMap(i => i.lots ?? []).map(l => l.lotCode).join(' ')])
  return { headers, rows }
}
/** Base de clientes (solo CEO). */
export function customersCsv(customers: CustomerRec[]) {
  return { headers: ['Nombre', 'Correo', 'Teléfono', 'Ciudad', 'Compras', 'Total COP', 'Última compra'], rows: customers.map((c: CustomerRec) => [c.name, c.email, c.phone, c.city, c.orders, c.total, dmy(c.lastPurchase)]) }
}
/** CSV de pedidos con formato de importación a Siigo (fase 1; la integración directa es fase 2). Una fila por línea de producto. */
export function siigoCsv(list: Order[], products: Product[]) {
  const headers = ['Tipo de comprobante', 'Número', 'Fecha', 'Cliente', 'Correo', 'Ciudad', 'Código producto', 'Descripción', 'Cantidad', 'Valor unitario', 'Descuento', 'Medio de pago', 'Referencia de pago', 'Valor envío', 'Total pedido']
  const rows: (string | number)[][] = []
  for (const o of list.filter(isSale)) {
    const gross = sum(o.items.map(i => i.price * i.qty))
    o.items.forEach((it, idx) => {
      const p = products.find(x => x.id === it.productId)
      rows.push(['FV', `PD-${o.number}`, dmy(o.createdAt), o.customer.name, o.customer.email, o.customer.city, p?.sku ?? it.productId, p?.name ?? '', it.qty, it.price, gross ? Math.round(o.discount * (it.price * it.qty) / gross) : 0, o.payment, o.paymentRef, idx === 0 ? o.shippingCost : 0, idx === 0 ? o.total : ''])
    })
  }
  return { headers, rows }
}
