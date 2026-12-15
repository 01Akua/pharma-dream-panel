import type { Carrier, Lot, Order, OrderItem, PaymentMethod, Promo, Role, Status } from './types'

export type Cap =
  | 'prices' | 'orders.cancel' | 'orders.edit' | 'products.edit' | 'products.price' | 'reports' | 'audit' | 'users' | 'notifications' | 'orders.all'
  | 'costs' | 'margins' | 'promo.set' | 'price.request' | 'price.approve' | 'orders.create' | 'lots.receive' | 'inventory.adjust'
  | 'minstock.set' | 'export.siigo' | 'customers.export' | 'customers.view'

/* Matriz de permisos por rol (docs/diseno.md §4, spec cuestionario 2026-12-11). En producción se replica en reglas de Firestore.
   - Costos: solo Administración los carga y los ve. El CEO ve márgenes, no costos unitarios.
   - Precios: Administración propone, el CEO aprueba (o cambia directo). */
const CAPS: Record<Role, Cap[]> = {
  ceo: ['prices', 'orders.cancel', 'orders.edit', 'products.edit', 'products.price', 'reports', 'audit', 'users', 'notifications', 'orders.all', 'margins', 'promo.set', 'price.approve', 'orders.create', 'lots.receive', 'inventory.adjust', 'minstock.set', 'export.siigo', 'customers.export', 'customers.view'],
  ventas: ['prices', 'orders.cancel', 'orders.edit', 'reports', 'notifications', 'orders.all', 'orders.create', 'customers.view'],
  inventario: ['orders.edit', 'lots.receive'],
  admin: ['prices', 'orders.cancel', 'orders.edit', 'products.edit', 'reports', 'audit', 'notifications', 'orders.all', 'costs', 'margins', 'price.request', 'orders.create', 'lots.receive', 'inventory.adjust', 'minstock.set', 'export.siigo', 'customers.view'],
}
export const can = (role: Role, cap: Cap) => CAPS[role].includes(cap)

export const ROLES: Role[] = ['ceo', 'ventas', 'inventario', 'admin']
export const ROLE_LABEL: Record<Role, string> = { ceo: 'CEO', ventas: 'Ventas', inventario: 'Inventario', admin: 'Administración' }
export const STATUS_LABEL: Record<Status, string> = {
  pendiente_pago: 'Pendiente de pago', recibido: 'Recibido', preparacion: 'En preparación', enviado: 'Enviado', entregado: 'Entregado',
  entrega_fallida: 'Entrega fallida', devolucion_solicitada: 'Devolución solicitada', devuelto: 'Devuelto', cambio: 'Cambio', cancelado: 'Cancelado',
}
export const STATUS_ORDER: Status[] = ['pendiente_pago', 'recibido', 'preparacion', 'enviado', 'entregado', 'entrega_fallida', 'devolucion_solicitada', 'devuelto', 'cambio', 'cancelado']
/** Camino feliz del pedido. */
export const FLOW: Status[] = ['recibido', 'preparacion', 'enviado', 'entregado']
/** Estados que exigen un motivo escrito. */
export const NEEDS_REASON: Status[] = ['entrega_fallida', 'devolucion_solicitada', 'cambio']
export const CARRIERS_LIST: Carrier[] = ['Servientrega', 'Interrapidísimo', 'Coordinadora']
export const PAYMENT_METHODS: PaymentMethod[] = ['Bold', 'PSE', 'Nequi', 'Tarjeta', 'Transferencia']
export const MIN_STOCK = 50
export const EXPIRY_ALERT_DAYS = 90

const NEXT: Record<Status, Status[]> = {
  pendiente_pago: ['recibido', 'cancelado'],
  recibido: ['preparacion', 'cancelado'],
  preparacion: ['enviado', 'cancelado'],
  enviado: ['entregado', 'entrega_fallida', 'cancelado'],
  entrega_fallida: ['enviado', 'devolucion_solicitada', 'cancelado'],
  entregado: ['devolucion_solicitada', 'cambio'],
  devolucion_solicitada: ['devuelto', 'cambio'],
  devuelto: [],
  cambio: [],
  cancelado: [],
}

/** Transiciones permitidas para un rol (modelo de estados de docs/diseno.md §5.1). */
export function allowedNext(role: Role, from: Status): Status[] {
  const base = NEXT[from]
  // Cancelar un pedido ya enviado (o con entrega fallida) es solo del CEO.
  const noLateCancel = base.filter(s => !(s === 'cancelado' && (from === 'enviado' || from === 'entrega_fallida')))
  switch (role) {
    case 'ceo': return base
    case 'admin': return noLateCancel
    case 'ventas':
      if (from === 'pendiente_pago' || from === 'recibido') return noLateCancel
      if (from === 'entregado' || from === 'devolucion_solicitada') return noLateCancel
      return []
    case 'inventario':
      if (from === 'preparacion') return ['enviado']
      if (from === 'entrega_fallida') return ['enviado']
      if (from === 'devolucion_solicitada') return ['devuelto']
      return []
  }
}
export const canTransition = (role: Role, from: Status, to: Status) => allowedNext(role, from).includes(to)

/** Qué pedidos ve cada rol. Ventas/Administración/CEO: todos. Inventario: lo que se alista, despacha o devuelve. */
export function visibleOrders(role: Role, _userId: string, orders: Order[]): Order[] {
  if (can(role, 'orders.all')) return orders
  return orders.filter(o => ['recibido', 'preparacion', 'enviado', 'entrega_fallida', 'devolucion_solicitada', 'devuelto'].includes(o.status))
}

/** Privacidad de datos del cliente por rol (spec §3 y §6). Inventario solo ve nombre y ciudad en pantalla; teléfono y dirección solo en el rótulo impreso. */
export interface CustomerPrivacy { name: boolean; city: boolean; email: boolean; phone: boolean; address: boolean; printLabel: boolean }
export function customerPrivacy(role: Role): CustomerPrivacy {
  if (role === 'inventario') return { name: true, city: true, email: false, phone: false, address: false, printLabel: true }
  return { name: true, city: true, email: true, phone: true, address: true, printLabel: true }
}

/* ---------- Retrasos (spec §2) ---------- */
const BIZ_START = 8, BIZ_END = 18
/** Horas hábiles (lunes a viernes, 8:00–18:00) entre dos instantes. Se corta a 400 h de calendario para no iterar de más. */
export function businessHoursBetween(fromMs: number, toMs: number): number {
  if (toMs <= fromMs) return 0
  if (toMs - fromMs > 400 * 3_600_000) return 999
  let h = 0
  const d = new Date(fromMs); d.setMinutes(0, 0, 0)
  for (let t = d.getTime(); t < toMs; t += 3_600_000) {
    const x = new Date(t), dow = x.getDay(), hr = x.getHours()
    if (dow >= 1 && dow <= 5 && hr >= BIZ_START && hr < BIZ_END) {
      const a = Math.max(t, fromMs), b = Math.min(t + 3_600_000, toMs)
      h += Math.max(0, b - a) / 3_600_000
    }
  }
  return h
}
/** Instante en que el pedido entró a su estado actual. */
export function statusSince(o: Order): number {
  for (let i = o.timeline.length - 1; i >= 0; i--) if (o.timeline[i]!.status === o.status) return +new Date(o.timeline[i]!.at)
  return +new Date(o.createdAt)
}
/** «Retrasado»: recibido > 4 h hábiles, en preparación > 24 h, enviado > 3 días (Bogotá) o 5 días (otras ciudades). */
export function isDelayed(o: Order, now = Date.now()): boolean {
  const since = statusSince(o)
  switch (o.status) {
    case 'recibido': return businessHoursBetween(since, now) > 4
    case 'preparacion': return now - since > 24 * 3_600_000
    case 'enviado': return now - since > (o.customer.city === 'Bogotá' ? 3 : 5) * 864e5
    default: return false
  }
}

/* ---------- Rastreo ---------- */
const TRACK: Record<Carrier, string> = {
  Servientrega: 'https://www.servientrega.com/wps/portal/rastreo-envio?guia={g}',
  Interrapidísimo: 'https://www.interrapidisimo.com/sigue-tu-envio/?guia={g}',
  Coordinadora: 'https://coordinadora.com/rastreo/rastreo-de-guia/?guia={g}',
}
export const trackingUrl = (carrier: Carrier, guide: string) => TRACK[carrier].replace('{g}', encodeURIComponent(guide))

/* ---------- Lotes y vencimientos (alerta a 90 días) ---------- */
export type ExpiryState = 'vencido' | 'por_vencer' | 'ok'
export function expiryStatus(lot: Pick<Lot, 'expiry'>, now = Date.now()): { state: ExpiryState; days: number } {
  const days = Math.ceil((+new Date(lot.expiry) - now) / 864e5)
  return { state: days < 0 ? 'vencido' : days <= EXPIRY_ALERT_DAYS ? 'por_vencer' : 'ok', days }
}
export const EXPIRY_LABEL: Record<ExpiryState, string> = { vencido: 'Vencido', por_vencer: 'Por vencer', ok: 'Vigente' }
/** Orden FEFO: primero el que vence antes. */
export const fefo = (a: Lot, b: Lot) => +new Date(a.expiry) - +new Date(b.expiry)

/* ---------- Promoción del mes (sin descuentos libres) ---------- */
export function promoActive(promo: Promo | null | undefined, at = Date.now()): promo is Promo {
  if (!promo) return false
  const from = +new Date(promo.from + 'T00:00:00'), to = +new Date(promo.to + 'T23:59:59')
  return at >= from && at <= to
}
/** Descuento en COP que la promoción vigente aplica a estas líneas. */
export function promoDiscount(items: Pick<OrderItem, 'productId' | 'qty' | 'price'>[], promo: Promo | null | undefined, at = Date.now()): number {
  if (!promoActive(promo, at)) return 0
  const base = items.filter(i => promo.productIds === 'all' || promo.productIds.includes(i.productId)).reduce((s, i) => s + i.price * i.qty, 0)
  return Math.round(base * promo.pct / 100)
}
export const FREE_SHIPPING_FROM = 150000, SHIPPING_FEE = 12000
export const shippingFor = (subtotal: number) => (subtotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_FEE)

/* ---------- Horario de avisos a Administración (8:00 a. m.–7:00 p. m.) ---------- */
export function adminWindowOpen(at = new Date()): boolean { const h = at.getHours(); return h >= 8 && h < 19 }
