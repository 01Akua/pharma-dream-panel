import { dayKey } from './format'
import type { Order, Product, Status } from './types'

const DAY = 864e5
export interface DayStat { date: Date; key: string; sales: number; count: number }

/** Ventas y pedidos por día (excluye cancelados) para los últimos `days` días, incluido hoy. */
export function dailySeries(orders: Order[], days: number, now = Date.now()): DayStat[] {
  const map = new Map<string, DayStat>()
  for (let i = days - 1; i >= 0; i--) { const d = new Date(now - i * DAY); d.setHours(0, 0, 0, 0); map.set(dayKey(d), { date: d, key: dayKey(d), sales: 0, count: 0 }) }
  for (const o of orders) { if (o.status === 'cancelado') continue; const s = map.get(dayKey(new Date(o.createdAt))); if (s) { s.sales += o.total; s.count++ } }
  return [...map.values()]
}
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)

export function topProducts(orders: Order[], products: Product[], sinceMs: number, limit = 6) {
  const m = new Map<string, { units: number; revenue: number }>()
  for (const o of orders) { if (o.status === 'cancelado' || +new Date(o.createdAt) < sinceMs) continue; for (const it of o.items) { const c = m.get(it.productId) ?? { units: 0, revenue: 0 }; c.units += it.qty; c.revenue += it.qty * it.price; m.set(it.productId, c) } }
  return [...m.entries()].map(([id, v]) => ({ product: products.find(p => p.id === id)!, ...v })).filter(x => x.product).sort((a, b) => b.revenue - a.revenue).slice(0, limit)
}
export function byStatus(orders: Order[]): Record<Status, number> {
  const r: Record<Status, number> = { recibido: 0, preparacion: 0, enviado: 0, entregado: 0, cancelado: 0 }
  for (const o of orders) r[o.status]++
  return r
}
export function salesByCity(orders: Order[], sinceMs: number, limit = 5) {
  const m = new Map<string, number>()
  for (const o of orders) if (o.status !== 'cancelado' && +new Date(o.createdAt) >= sinceMs) m.set(o.customer.city, (m.get(o.customer.city) ?? 0) + o.total)
  return [...m.entries()].map(([city, total]) => ({ city, total })).sort((a, b) => b.total - a.total).slice(0, limit)
}
