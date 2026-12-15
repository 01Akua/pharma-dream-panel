import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DEFAULT_PARAMS, PRODUCTS, USERS, buildAudit, buildLots, buildNotifs, buildOrders, buildPromo, stockOf } from '../data/mock'
import { parseCSV } from '../lib/csv'
import {
  CARRIERS_LIST, MIN_STOCK, STATUS_LABEL, adminWindowOpen, can, canTransition, expiryStatus, fefo, isDelayed, promoDiscount, shippingFor, trackingUrl,
} from '../lib/perms'
import type {
  AdjustReason, AuditEntry, Carrier, Customer, Lot, LotUse, Notif, Order, OrderItem, Params, PaymentMethod, PriceRequest, Product, Promo, Role,
  SaleChannel, Settings, Status, StockAdjustment, User,
} from '../lib/types'

export interface State {
  orders: Order[]; products: Product[]; lots: Lot[]; promo: Promo | null; priceRequests: PriceRequest[]; adjustments: StockAdjustment[]; params: Params
  notifs: Notif[]; audit: AuditEntry[]; users: User[]; settings: Settings; userId: string | null; seenAt: number
}
export type Result = { ok: true } | { ok: false; reason: string }
export type ResultOrder = { ok: true; order: Order } | { ok: false; reason: string }
export type ResultUrl = { ok: true; url?: string } | { ok: false; reason: string }
export type ResultImport = { ok: true; imported: number; errors: string[] } | { ok: false; reason: string }

export interface StatusOpts { carrier?: Carrier; guide?: string; note?: string; reason?: string; goodCondition?: boolean; proof?: string; paymentRef?: string }
export interface NewOrderInput { customer: Customer; items: { productId: string; qty: number }[]; payment: PaymentMethod; paymentRef: string; channel: SaleChannel; paid: boolean; notes?: string }
export interface NewLotInput { productId: string; code: string; supplier: string; expiry: string; qty: number; warehouse?: string }
export interface CostsPatch { productCosts?: Record<string, number>; commissions?: Partial<Params['commissions']>; carrierCosts?: Partial<Params['carrierCosts']> }

/* Pequeño bus de eventos para avisos en vivo (toasts) sin acoplar la lógica al UI. */
export type BusEvent = { tone: 'ok' | 'info' | 'warn' | 'error'; title: string; body?: string; orderId?: string }
const listeners = new Set<(e: BusEvent) => void>()
export const bus = { emit: (e: BusEvent) => listeners.forEach(l => l(e)), on: (l: (e: BusEvent) => void) => { listeners.add(l); return () => { listeners.delete(l) } } }

const DEFAULT_SETTINGS: Settings = { telegram: true, gmailAdmin: true, emailCliente: true, stockAlerts: true, dailySummary: true, live: true, cod: false, goals: false }

const savedUser = () => { try { return sessionStorage.getItem('pd-user') } catch { return null } }
const saveUser = (id: string | null) => { try { id ? sessionStorage.setItem('pd-user', id) : sessionStorage.removeItem('pd-user') } catch { /* sin almacenamiento */ } }

function initial(): State {
  const orders = buildOrders(), lots = buildLots()
  const products = PRODUCTS.map(p => ({ ...p, stock: stockOf(p.id, lots) }))
  return {
    orders, products, lots, promo: buildPromo(), priceRequests: [], adjustments: [], params: structuredClone(DEFAULT_PARAMS),
    notifs: buildNotifs(orders, products, lots), audit: buildAudit(orders), users: USERS.map(u => ({ ...u })), settings: { ...DEFAULT_SETTINGS }, userId: savedUser(), seenAt: Date.now(),
  }
}
const uid = () => Math.random().toString(36).slice(2, 9)
const nowIso = () => new Date().toISOString()
const fmtMoney = (n: number) => new Intl.NumberFormat('es-CO').format(n)
const syncStock = (products: Product[], lots: Lot[]) => products.map(p => { const stock = stockOf(p.id, lots); return stock === p.stock ? p : { ...p, stock } })
const available = (lots: Lot[], productId: string, now = Date.now()) => lots.filter(l => l.productId === productId && expiryStatus(l, now).state !== 'vencido').reduce((s, l) => s + l.qtyLeft, 0)

/** Descuenta `qty` unidades por FEFO (primero los lotes que vencen antes; nunca vencidos). null si no alcanza. */
function takeFefo(lots: Lot[], productId: string, qty: number, now = Date.now()): { lots: Lot[]; used: LotUse[] } | null {
  const pool = lots.filter(l => l.productId === productId && l.qtyLeft > 0 && expiryStatus(l, now).state !== 'vencido').sort(fefo)
  let left = qty; const take = new Map<string, number>(), used: LotUse[] = []
  for (const l of pool) { if (left <= 0) break; const t = Math.min(l.qtyLeft, left); take.set(l.id, t); used.push({ lotCode: l.code, qty: t }); left -= t }
  if (left > 0) return null
  return { lots: lots.map(l => (take.has(l.id) ? { ...l, qtyLeft: l.qtyLeft - take.get(l.id)! } : l)), used }
}
/** Devuelve al stock las unidades que salieron de cada lote (si el lote ya no existe, no se repone). */
function restock(lots: Lot[], items: OrderItem[]): Lot[] {
  let out = lots
  for (const it of items) for (const u of it.lots ?? []) out = out.map(l => (l.productId === it.productId && l.code === u.lotCode ? { ...l, qtyLeft: l.qtyLeft + u.qty } : l))
  return out
}
const parseDate = (v: string): string | null => {
  const m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/) ?? null, n = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  const [y, mo, d] = m ? [+m[1]!, +m[2]!, +m[3]!] : n ? [+n[3]!, +n[2]!, +n[1]!] : [0, 0, 0]
  const dt = new Date(y, mo - 1, d)
  if (!y || dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export interface Api {
  state: State; user: User | null
  login: (id: string) => void; logout: () => void
  changeStatus: (orderId: string, to: Status, opts?: StatusOpts) => Result
  updateOrder: (orderId: string, patch: Partial<Pick<Order, 'carrier' | 'guide' | 'notes' | 'deliveryProof'>>) => Result
  createManualOrder: (input: NewOrderInput) => ResultOrder
  sendTracking: (orderId: string, via: 'whatsapp' | 'correo') => ResultUrl
  simulateOrder: () => Order
  updateProduct: (id: string, patch: { price?: number }) => Result
  receiveLot: (input: NewLotInput) => Result
  importInventoryCsv: (text: string) => ResultImport
  adjustStock: (productId: string, delta: number, reason: AdjustReason, opts?: { lotId?: string; note?: string }) => Result
  requestPriceChange: (productId: string, toPrice: number, note?: string) => Result
  approvePriceChange: (requestId: string) => Result
  rejectPriceChange: (requestId: string, note?: string) => Result
  setPromo: (promo: Promo | null) => Result
  setMinStock: (value: number) => Result
  updateCosts: (patch: CostsPatch) => Result
  recordExport: (kind: 'clientes' | 'pedidos' | 'siigo' | 'inventario', count: number) => Result
  scanAlerts: () => number
  retryNotif: (id: string) => void
  setUserRole: (id: string, role: Role) => Result
  toggleUser: (id: string) => Result
  inviteUser: (email: string, role: Role) => Result
  setSettings: (patch: Partial<Settings>) => void
  markSeen: () => void
  resetDemo: () => void
}

const Ctx = createContext<Api | null>(null)
export const useStore = () => { const v = useContext(Ctx); if (!v) throw new Error('StoreProvider ausente'); return v }

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(initial)
  const ref = useRef(state)
  const commit = (next: State) => { ref.current = next; setState(next) }
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const api = useMemo<Api>(() => {
    const cur = () => ref.current
    const me = () => cur().users.find(u => u.id === cur().userId) ?? null
    const audit = (s: State, e: Omit<AuditEntry, 'id' | 'at'>): State => ({ ...s, audit: [{ id: uid(), at: nowIso(), ...e }, ...s.audit] })
    const notif = (s: State, n: Omit<Notif, 'id' | 'at' | 'attempts'> & { attempts?: number }): State => ({ ...s, notifs: [{ id: uid(), at: nowIso(), attempts: 1, ...n }, ...s.notifs] })
    const roleActive = (s: State, role: Role) => s.users.some(u => u.role === role && u.active)
    /** Aviso al CEO por Telegram (sin pedidos nuevos). */
    const toCeo = (s: State, kind: Notif['kind'], detail: string, orderId?: string, key?: string): State => (s.settings.telegram ? notif(s, { channel: 'telegram', kind, orderId, state: 'ok', to: ['ceo'], detail, key }) : s)
    /** Aviso a Administración en panel y Telegram, solo de 8:00 a. m. a 7:00 p. m.; fuera de horario queda diferido. */
    const toAdmin = (s: State, kind: Notif['kind'], detail: string, orderId?: string, key?: string): State => {
      const open = adminWindowOpen()
      let ns = notif(s, { channel: 'panel', kind, orderId, state: 'ok', to: ['admin'], detail, key })
      if (s.settings.telegram) ns = notif(ns, { channel: 'telegram', kind, orderId, state: open ? 'ok' : 'diferida', to: ['admin'], detail: open ? detail : `${detail} · se avisa desde las 8:00 a. m.` })
      return ns
    }
    /** Solo en panel, y solo si el perfil tiene personal. */
    const toPanel = (s: State, role: Role, kind: Notif['kind'], detail: string, orderId?: string): State => (roleActive(s, role) ? notif(s, { channel: 'panel', kind, orderId, state: 'ok', to: [role], detail }) : s)
    /** Alertas de stock bajo cuando un producto cruza el mínimo hacia abajo. */
    const stockAlerts = (before: State, after: State): State => {
      let ns = after
      if (!after.settings.stockAlerts) return ns
      for (const p of after.products) {
        const old = before.products.find(x => x.id === p.id)
        if (old && old.stock >= old.minStock && p.stock < p.minStock) {
          const d = `Stock bajo: ${p.name} (${p.stock} u. · mínimo ${p.minStock})`
          ns = toCeo(ns, 'stock', d, undefined, `stock:${p.id}`); ns = toAdmin(ns, 'stock', d); ns = toPanel(ns, 'inventario', 'stock', d)
          bus.emit({ tone: 'warn', title: 'Stock bajo', body: `${p.name}: ${p.stock} u.` })
        }
      }
      return ns
    }
    const denied = (u: User | null, cap: Parameters<typeof can>[1], msg: string): { ok: false; reason: string } | null => (!u || !can(u.role, cap) ? { ok: false, reason: msg } : null)

    return {
      get state() { return cur() },
      get user() { return me() },
      login: id => { saveUser(id); commit({ ...cur(), userId: id, seenAt: Date.now() }) },
      logout: () => { saveUser(null); commit({ ...cur(), userId: null }) },

      changeStatus(orderId, to, opts = {}) {
        const s = cur(), u = me()
        if (!u) return { ok: false, reason: 'Sin sesión' }
        const o = s.orders.find(x => x.id === orderId)
        if (!o) return { ok: false, reason: 'Pedido no encontrado' }
        if (!canTransition(u.role, o.status, to)) return { ok: false, reason: `Tu rol no puede pasar de «${STATUS_LABEL[o.status]}» a «${STATUS_LABEL[to]}»` }
        const reason = opts.reason?.trim() ?? ''
        const next: Order = { ...o, status: to }
        let lots = s.lots, note = opts.note
        switch (to) {
          case 'recibido':
            if (opts.paymentRef?.trim()) next.paymentRef = opts.paymentRef.trim()
            note = note ?? `Pago conciliado (${next.payment} · ${next.paymentRef})`; break
          case 'preparacion': {
            const carrier = opts.carrier ?? o.carrier
            if (!carrier || !CARRIERS_LIST.includes(carrier)) return { ok: false, reason: 'Elige la transportadora para pasar a preparación' }
            let items: OrderItem[] = []
            for (const it of o.items) {
              const t = takeFefo(lots, it.productId, it.qty)
              if (!t) { const p = s.products.find(x => x.id === it.productId); return { ok: false, reason: `Stock insuficiente de ${p?.name ?? 'un producto'} (hay ${available(lots, it.productId)} u. vigentes, se necesitan ${it.qty})` } }
              lots = t.lots; items = [...items, { ...it, lots: t.used }]
            }
            next.items = items; next.carrier = carrier
            note = note ?? `Transportadora: ${carrier} · lotes ${items.flatMap(i => i.lots ?? []).map(l => l.lotCode).join(', ')}`; break
          }
          case 'enviado': {
            const carrier = opts.carrier ?? o.carrier, guide = (opts.guide ?? o.guide)?.trim()
            if (!carrier || !guide) return { ok: false, reason: 'Falta transportadora y número de guía para marcar como enviado' }
            next.carrier = carrier; next.guide = guide; next.trackingUrl = trackingUrl(carrier, guide); delete next.failedReason
            note = note ?? `${carrier} · guía ${guide}${o.status === 'entrega_fallida' ? ' (reintento)' : ''}`; break
          }
          case 'entregado': next.deliveryProof = opts.proof?.trim() || o.trackingUrl; note = note ?? (next.deliveryProof ? `Constancia: ${next.deliveryProof}` : undefined); break
          case 'entrega_fallida':
            if (!reason) return { ok: false, reason: 'Escribe el motivo de la entrega fallida' }
            next.failedReason = reason; note = reason; break
          case 'devolucion_solicitada':
            if (!reason) return { ok: false, reason: 'Escribe el motivo de la devolución' }
            next.returnInfo = { kind: 'devolucion', reason, goodCondition: false }; note = reason; break
          case 'devuelto':
          case 'cambio': {
            const r = reason || o.returnInfo?.reason || ''
            if (!r) return { ok: false, reason: `Escribe el motivo del ${to === 'cambio' ? 'cambio' : 'retorno'}` }
            const good = opts.goodCondition ?? false
            let restocked = o.returnInfo?.restocked ?? false
            if (good && !restocked) { lots = restock(lots, o.items); restocked = true }
            next.returnInfo = { kind: to === 'cambio' ? 'cambio' : 'devolucion', reason: r, goodCondition: good || (o.returnInfo?.goodCondition ?? false), restocked }
            note = `${r} · ${good ? 'llegó en buen estado: vuelve al stock' : 'no vuelve al stock'}`; break
          }
          case 'cancelado':
            if (o.status === 'enviado' || o.status === 'entrega_fallida') {
              if (!reason) return { ok: false, reason: 'Escribe el motivo (devolución o pérdida) para cancelar un pedido enviado' }
              if (opts.goodCondition) lots = restock(lots, o.items)
              note = `${reason}${opts.goodCondition ? ' · el producto volvió al stock' : ''}`
            } else {
              if (o.status === 'preparacion') lots = restock(lots, o.items)   // aún no salió de bodega
              note = reason || note
            }
            break
          default: break
        }
        next.timeline = [...o.timeline, { at: nowIso(), status: to, by: u.name, note }]
        let ns: State = { ...s, orders: s.orders.map(x => (x.id === o.id ? next : x)), lots, products: syncStock(s.products, lots) }
        ns = audit(ns, { userName: u.name, action: to === 'cancelado' ? 'Canceló pedido' : 'Cambió estado', target: `PD-${o.number}`, detail: `«${STATUS_LABEL[o.status]}» → «${STATUS_LABEL[to]}»${note && (to === 'cancelado' || NEEDS_NOTE.includes(to)) ? ` · ${note}` : ''}` })
        if (s.settings.emailCliente && to !== 'pendiente_pago') ns = notif(ns, { channel: 'cliente', kind: 'estado', orderId: o.id, state: 'ok', to: ['admin'], detail: `Correo a ${o.customer.email}: ${STATUS_LABEL[to].toLowerCase()}${to === 'enviado' ? ` (guía ${next.guide})` : ''}` })
        if (to === 'cancelado') ns = toCeo(ns, 'cancelacion', `Pedido cancelado: PD-${o.number} · ${o.customer.name} (por ${u.name})`, o.id, `cancel:${o.id}`)
        if (to === 'entrega_fallida') ns = toAdmin(ns, 'transportadora', `Novedad de ${next.carrier}: PD-${o.number} entrega fallida · ${reason}`, o.id)
        ns = stockAlerts(s, ns)
        commit(ns)
        return { ok: true }
      },

      updateOrder(orderId, patch) {
        const s = cur(), u = me()
        const d = denied(u, 'orders.edit', 'Tu rol no puede editar pedidos'); if (d) return d
        const o = s.orders.find(x => x.id === orderId); if (!o) return { ok: false, reason: 'Pedido no encontrado' }
        if (patch.carrier && !CARRIERS_LIST.includes(patch.carrier)) return { ok: false, reason: 'Transportadora no válida' }
        const merged: Order = { ...o, ...patch }
        if (merged.carrier && merged.guide) merged.trackingUrl = trackingUrl(merged.carrier, merged.guide)
        let ns: State = { ...s, orders: s.orders.map(x => (x.id === orderId ? merged : x)) }
        ns = audit(ns, { userName: u!.name, action: 'Editó pedido', target: `PD-${o.number}`, detail: Object.keys(patch).join(', ') })
        commit(ns); return { ok: true }
      },

      createManualOrder(input) {
        const s = cur(), u = me()
        if (!u || !can(u.role, 'orders.create')) return { ok: false, reason: 'Tu rol no puede crear pedidos' }
        const c = { ...input.customer, name: input.customer.name.trim(), email: input.customer.email.trim(), phone: input.customer.phone.trim(), city: input.customer.city.trim(), address: input.customer.address.trim() }
        if (!c.name || !c.phone || !c.city || !c.address) return { ok: false, reason: 'Completa nombre, teléfono, ciudad y dirección del cliente' }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) return { ok: false, reason: 'Escribe un correo válido para el cliente' }
        if (input.items.length === 0) return { ok: false, reason: 'Agrega al menos un producto' }
        if (input.paid && !input.paymentRef.trim()) return { ok: false, reason: 'Escribe la referencia del pago o márcalo como pendiente' }
        const items: OrderItem[] = []
        for (const it of input.items) {
          const p = s.products.find(x => x.id === it.productId)
          if (!p) return { ok: false, reason: 'Producto no encontrado' }
          if (!Number.isInteger(it.qty) || it.qty < 1) return { ok: false, reason: `Cantidad no válida para ${p.name}` }
          const already = items.filter(x => x.productId === p.id).reduce((a, x) => a + x.qty, 0)
          if (available(s.lots, p.id) < it.qty + already) return { ok: false, reason: `Solo hay ${available(s.lots, p.id)} u. disponibles de ${p.name}` }
          items.push({ productId: p.id, qty: it.qty, price: p.price })
        }
        const subtotal = items.reduce((a, i) => a + i.price * i.qty, 0)
        const discount = promoDiscount(items, s.promo)   // única fuente de descuento: la promoción del mes
        const number = Math.max(1163, ...s.orders.map(x => x.number)) + 1
        const order: Order = {
          id: `o${number}`, number, createdAt: nowIso(), customer: c, items, channel: input.channel,
          total: subtotal - discount + shippingFor(subtotal), discount, ...(discount ? { promoPct: s.promo!.pct } : {}), shippingCost: shippingFor(subtotal),
          payment: input.payment, paymentRef: input.paymentRef.trim(), status: input.paid ? 'recibido' : 'pendiente_pago', notes: input.notes?.trim() ?? '',
          timeline: [{ at: nowIso(), status: input.paid ? 'recibido' : 'pendiente_pago', by: u.name, note: `Pedido creado a mano (${input.channel === 'web' ? 'web' : 'WhatsApp'}) · ${input.payment}${input.paymentRef.trim() ? ` ${input.paymentRef.trim()}` : ''}${discount ? ` · promoción ${s.promo!.pct} %` : ''}` }],
        }
        let ns: State = { ...s, orders: [order, ...s.orders] }
        ns = audit(ns, { userName: u.name, action: 'Creó pedido', target: `PD-${number}`, detail: `${input.channel === 'web' ? 'Web' : 'WhatsApp'} · ${fmtMoney(order.total)} COP${discount ? ` · descuento ${fmtMoney(discount)}` : ''}` })
        if (u.role !== 'admin') ns = toAdmin(ns, 'nuevo', `Nuevo pedido PD-${number} · ${c.name} · $${fmtMoney(order.total)}`, order.id)
        commit(ns); return { ok: true, order }
      },

      sendTracking(orderId, via) {
        const s = cur(), u = me()
        if (!u || !can(u.role, 'orders.all')) return { ok: false, reason: 'Tu rol no puede enviar el rastreo' }
        const o = s.orders.find(x => x.id === orderId); if (!o) return { ok: false, reason: 'Pedido no encontrado' }
        if (!o.carrier || !o.guide || !o.trackingUrl) return { ok: false, reason: 'El pedido aún no tiene transportadora y guía' }
        const msg = `Hola ${o.customer.name.split(' ')[0]}, tu pedido PD-${o.number} de Pharma Dream va con ${o.carrier}, guía ${o.guide}. Rastréalo aquí: ${o.trackingUrl}`
        const url = via === 'whatsapp' ? `https://wa.me/${o.customer.phone.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}` : undefined
        let ns: State = { ...s, orders: s.orders.map(x => (x.id === o.id ? { ...x, timeline: [...x.timeline, { at: nowIso(), status: 'nota' as const, by: u.name, note: `Rastreo enviado al cliente por ${via === 'whatsapp' ? 'WhatsApp' : 'correo'}` }] } : x)) }
        ns = notif(ns, { channel: 'cliente', kind: 'rastreo', orderId: o.id, state: 'ok', to: ['admin'], detail: `Rastreo enviado a ${via === 'whatsapp' ? o.customer.phone : o.customer.email} · guía ${o.guide}` })
        ns = audit(ns, { userName: u.name, action: 'Envió rastreo', target: `PD-${o.number}`, detail: via })
        commit(ns); return { ok: true, url }
      },

      simulateOrder() {
        const s = cur()
        const names = ['Gabriela Ruiz', 'Tomás Aguirre', 'Lucía Bermúdez', 'Esteban Cano', 'Mónica Lozano', 'Pablo Duarte', 'Ximena Tobón', 'Diego Pardo']
        const cities = ['Bogotá', 'Medellín', 'Cali', 'Barranquilla', 'Pereira']
        const pays: PaymentMethod[] = ['Bold', 'PSE', 'Nequi', 'Tarjeta', 'Transferencia']
        const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]!
        const name = pick(names)
        const p1 = pick(s.products), p2 = Math.random() < 0.45 ? pick(s.products) : null
        const items: OrderItem[] = [{ productId: p1.id, qty: 1, price: p1.price }]
        if (p2 && p2.id !== p1.id) items.push({ productId: p2.id, qty: 1, price: p2.price })
        const subtotal = items.reduce((a, i) => a + i.price * i.qty, 0)
        const discount = promoDiscount(items, s.promo)
        const number = Math.max(...s.orders.map(o => o.number)) + 1
        const payment = pick(pays), channel: SaleChannel = Math.random() < 0.7 ? 'web' : 'whatsapp'
        const pending = payment === 'Transferencia' && Math.random() < 0.5
        const prefix = { Bold: 'BLD', PSE: 'PSE', Nequi: 'NEQ', Tarjeta: 'TC', Transferencia: 'TRF' }[payment]
        const order: Order = {
          id: `o${number}`, number, createdAt: nowIso(), channel,
          customer: { name, email: `${name.split(' ')[0]!.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')}@example.com`, phone: '+57 310 555 0142', city: pick(cities), address: `Cll ${Math.floor(Math.random() * 120) + 1} # ${Math.floor(Math.random() * 60) + 1}-${Math.floor(Math.random() * 90) + 1}` },
          items, discount, ...(discount ? { promoPct: s.promo!.pct } : {}), shippingCost: shippingFor(subtotal), total: subtotal - discount + shippingFor(subtotal),
          payment, paymentRef: `${prefix}-${Math.floor(Math.random() * 9e6) + 1e6}`, status: pending ? 'pendiente_pago' : 'recibido', notes: '',
          timeline: [{ at: nowIso(), status: pending ? 'pendiente_pago' : 'recibido', by: channel === 'web' ? 'Sistema · Bold' : 'Daniela Piñeros', note: pending ? `Esperando pago (${payment})` : `Pago aprobado (${payment})` }],
        }
        let ns: State = { ...s, orders: [order, ...s.orders] }   // el stock se descuenta al pasar a preparación (FEFO)
        const money = fmtMoney(order.total)
        // El pedido nuevo avisa a Administración (y a Ventas/Inventario solo en panel si hay personal), nunca al CEO.
        ns = toAdmin(ns, 'nuevo', `Nuevo pedido PD-${number} · ${name} · $${money}`, order.id)
        if (s.settings.gmailAdmin) { const fail = Math.random() < 0.2; ns = notif(ns, { channel: 'gmail', kind: 'nuevo', orderId: order.id, state: fail ? 'fallo' : 'ok', attempts: fail ? 3 : 1, to: ['admin'], detail: fail ? 'Gmail: no se pudo entregar (3 intentos)' : `Correo a Administración · PD-${number}` }) }
        ns = toPanel(ns, 'ventas', 'nuevo', `Nuevo pedido PD-${number} · ${name}`, order.id)
        commit(ns)
        if (me()?.role !== 'ceo') bus.emit({ tone: 'info', title: `Nuevo pedido PD-${number}`, body: `${name} · $${money}`, orderId: order.id })
        return order
      },

      updateProduct(id, patch) {
        const s = cur(), u = me()
        if (patch.price !== undefined && u && !can(u.role, 'products.price')) return { ok: false, reason: can(u.role, 'price.request') ? 'Administración propone el cambio de precio y el CEO lo aprueba' : 'Tu rol no puede cambiar precios' }
        const d = denied(u, 'products.price', 'Tu rol no puede cambiar precios'); if (d) return d
        const p = s.products.find(x => x.id === id); if (!p) return { ok: false, reason: 'Producto no encontrado' }
        if (patch.price === undefined || patch.price === p.price) return { ok: true }
        if (!Number.isFinite(patch.price) || patch.price <= 0) return { ok: false, reason: 'El precio debe ser mayor que cero' }
        let ns: State = { ...s, products: s.products.map(x => (x.id === id ? { ...x, price: patch.price! } : x)) }
        ns = audit(ns, { userName: u!.name, action: 'Cambió precio', target: p.sku, detail: `price: ${p.price} → ${patch.price}` })
        commit(ns); return { ok: true }
      },

      receiveLot(input) {
        const s = cur(), u = me()
        const d = denied(u, 'lots.receive', 'Tu rol no puede registrar entradas de mercancía'); if (d) return d
        const p = s.products.find(x => x.id === input.productId); if (!p) return { ok: false, reason: 'Producto no encontrado' }
        const code = input.code.trim().toUpperCase(), expiry = parseDate(input.expiry.trim())
        if (!code || !input.supplier.trim()) return { ok: false, reason: 'Escribe el lote y el proveedor' }
        if (!expiry) return { ok: false, reason: 'Fecha de vencimiento no válida' }
        if (+new Date(expiry + 'T23:59:59') < Date.now()) return { ok: false, reason: 'No se puede recibir un lote que ya está vencido' }
        if (!Number.isInteger(input.qty) || input.qty < 1) return { ok: false, reason: 'La cantidad debe ser un entero mayor que cero' }
        if (s.lots.some(l => l.productId === p.id && l.code === code)) return { ok: false, reason: `El lote ${code} ya existe para este producto` }
        const lot: Lot = { id: `l${uid()}`, productId: p.id, code, supplier: input.supplier.trim(), expiry, qtyIn: input.qty, qtyLeft: input.qty, receivedAt: nowIso(), warehouse: input.warehouse ?? 'Bogotá' }
        const lots = [...s.lots, lot]
        let ns: State = { ...s, lots, products: syncStock(s.products, lots) }
        ns = audit(ns, { userName: u!.name, action: 'Recibió mercancía', target: p.sku, detail: `Lote ${code} · ${input.qty} u. · vence ${expiry} · ${lot.supplier}` })
        commit(ns); return { ok: true }
      },

      importInventoryCsv(text) {
        const s = cur(), u = me()
        const d = denied(u, 'lots.receive', 'Tu rol no puede importar inventario'); if (d) return d
        const rows = parseCSV(text)
        if (rows.length === 0) return { ok: false, reason: 'El archivo está vacío' }
        const head = rows[0]!.map(h => h.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''))
        const hasHead = head.includes('sku')
        const col = (name: string, fallback: number) => (hasHead ? head.indexOf(name) : fallback)
        const ix = { sku: col('sku', 0), lote: col('lote', 1), venc: col('vencimiento', 2), qty: col('cantidad', 3), sup: col('proveedor', 4) }
        if (hasHead && (ix.lote < 0 || ix.venc < 0 || ix.qty < 0)) return { ok: false, reason: 'Faltan columnas: sku, lote, vencimiento, cantidad, proveedor' }
        let lots = s.lots; const errors: string[] = []; let imported = 0
        ;(hasHead ? rows.slice(1) : rows).forEach((r, i) => {
          const line = i + (hasHead ? 2 : 1)
          const p = s.products.find(x => x.sku.toLowerCase() === (r[ix.sku] ?? '').toLowerCase())
          const code = (r[ix.lote] ?? '').toUpperCase(), expiry = parseDate(r[ix.venc] ?? ''), qty = Number(r[ix.qty])
          if (!p) return void errors.push(`Fila ${line}: el SKU «${r[ix.sku] ?? ''}» no existe`)
          if (!code) return void errors.push(`Fila ${line}: falta el lote`)
          if (!expiry) return void errors.push(`Fila ${line}: vencimiento no válido (usa AAAA-MM-DD o DD/MM/AAAA)`)
          if (!Number.isInteger(qty) || qty < 1) return void errors.push(`Fila ${line}: cantidad no válida`)
          if (lots.some(l => l.productId === p.id && l.code === code)) return void errors.push(`Fila ${line}: el lote ${code} ya existe`)
          lots = [...lots, { id: `l${uid()}`, productId: p.id, code, supplier: (ix.sup >= 0 ? r[ix.sup] : '') || 'Sin proveedor', expiry, qtyIn: qty, qtyLeft: qty, receivedAt: nowIso(), warehouse: 'Bogotá' }]
          imported++
        })
        let ns: State = { ...s, lots, products: syncStock(s.products, lots) }
        ns = audit(ns, { userName: u!.name, action: 'Importó inventario', target: 'CSV', detail: `${imported} lotes importados${errors.length ? `, ${errors.length} filas con error` : ''}` })
        ns = stockAlerts(s, ns)
        commit(ns); return { ok: true, imported, errors }
      },

      adjustStock(productId, delta, reason, opts = {}) {
        const s = cur(), u = me()
        const d = denied(u, 'inventory.adjust', 'Los ajustes de inventario los autoriza Administración'); if (d) return d
        const p = s.products.find(x => x.id === productId); if (!p) return { ok: false, reason: 'Producto no encontrado' }
        if (!Number.isInteger(delta) || delta === 0) return { ok: false, reason: 'Indica una cantidad entera distinta de cero' }
        if (!['daño', 'vencido', 'muestra', 'error de conteo'].includes(reason)) return { ok: false, reason: 'El motivo es obligatorio' }
        if (delta > 0 && reason !== 'error de conteo') return { ok: false, reason: 'Solo un error de conteo puede sumar unidades' }
        let lots = s.lots, lotCode: string | undefined
        if (delta > 0) {
          const target = [...lots.filter(l => l.productId === productId)].sort(fefo).pop()
          if (!target) return { ok: false, reason: 'No hay lotes del producto: registra una entrada de mercancía' }
          lotCode = target.code; lots = lots.map(l => (l.id === target.id ? { ...l, qtyLeft: l.qtyLeft + delta } : l))
        } else if (opts.lotId) {
          const l = lots.find(x => x.id === opts.lotId && x.productId === productId); if (!l) return { ok: false, reason: 'Lote no encontrado' }
          if (l.qtyLeft < -delta) return { ok: false, reason: `El lote ${l.code} solo tiene ${l.qtyLeft} u.` }
          lotCode = l.code; lots = lots.map(x => (x.id === l.id ? { ...x, qtyLeft: x.qtyLeft + delta } : x))
        } else {
          if (p.stock < -delta) return { ok: false, reason: `Solo hay ${p.stock} u. en stock` }
          // 'vencido' descuenta primero de lotes vencidos; el resto, FEFO
          const pool = lots.filter(l => l.productId === productId && l.qtyLeft > 0).sort((a, b) => (reason === 'vencido' ? Number(expiryStatus(b).state === 'vencido') - Number(expiryStatus(a).state === 'vencido') : 0) || fefo(a, b))
          let left = -delta; const take = new Map<string, number>()
          for (const l of pool) { if (left <= 0) break; const t = Math.min(l.qtyLeft, left); take.set(l.id, t); left -= t }
          lots = lots.map(l => (take.has(l.id) ? { ...l, qtyLeft: l.qtyLeft - take.get(l.id)! } : l))
          lotCode = pool.filter(l => take.has(l.id)).map(l => l.code).join(', ')
        }
        const adj: StockAdjustment = { id: uid(), productId, lotCode, delta, reason, by: u!.name, at: nowIso(), note: opts.note?.trim() || undefined }
        let ns: State = { ...s, lots, products: syncStock(s.products, lots), adjustments: [adj, ...s.adjustments] }
        ns = audit(ns, { userName: u!.name, action: 'Ajustó stock', target: p.sku, detail: `${delta > 0 ? '+' : ''}${delta} u. · ${reason}${lotCode ? ` · lote ${lotCode}` : ''}${adj.note ? ` · ${adj.note}` : ''}` })
        ns = stockAlerts(s, ns)
        commit(ns); return { ok: true }
      },

      requestPriceChange(productId, toPrice, note) {
        const s = cur(), u = me()
        if (u?.role === 'ceo') return { ok: false, reason: 'El CEO cambia el precio directamente desde el producto' }
        const d = denied(u, 'price.request', 'Tu rol no puede proponer precios'); if (d) return d
        const p = s.products.find(x => x.id === productId); if (!p) return { ok: false, reason: 'Producto no encontrado' }
        if (!Number.isFinite(toPrice) || toPrice <= 0) return { ok: false, reason: 'El precio debe ser mayor que cero' }
        if (toPrice === p.price) return { ok: false, reason: 'El precio propuesto es igual al actual' }
        if (s.priceRequests.some(r => r.productId === productId && r.status === 'pendiente')) return { ok: false, reason: 'Ya hay una solicitud pendiente para este producto' }
        const req: PriceRequest = { id: uid(), productId, fromPrice: p.price, toPrice, requestedBy: u!.name, at: nowIso(), status: 'pendiente', note: note?.trim() || undefined }
        let ns: State = { ...s, priceRequests: [req, ...s.priceRequests] }
        ns = audit(ns, { userName: u!.name, action: 'Propuso precio', target: p.sku, detail: `${fmtMoney(p.price)} → ${fmtMoney(toPrice)} COP (pendiente de aprobación)` })
        ns = notif(ns, { channel: 'panel', kind: 'aprobacion', state: 'ok', to: ['ceo'], detail: `Aprobación pendiente: precio de ${p.name} ${fmtMoney(p.price)} → ${fmtMoney(toPrice)}` })
        commit(ns); return { ok: true }
      },
      approvePriceChange(requestId) {
        const s = cur(), u = me()
        const d = denied(u, 'price.approve', 'Solo el CEO aprueba cambios de precio'); if (d) return d
        const r = s.priceRequests.find(x => x.id === requestId); if (!r || r.status !== 'pendiente') return { ok: false, reason: 'La solicitud ya no está pendiente' }
        const p = s.products.find(x => x.id === r.productId); if (!p) return { ok: false, reason: 'Producto no encontrado' }
        let ns: State = { ...s, products: s.products.map(x => (x.id === p.id ? { ...x, price: r.toPrice } : x)), priceRequests: s.priceRequests.map(x => (x.id === r.id ? { ...x, status: 'aprobada', decidedBy: u!.name, decidedAt: nowIso() } : x)) }
        ns = audit(ns, { userName: u!.name, action: 'Aprobó precio', target: p.sku, detail: `${fmtMoney(p.price)} → ${fmtMoney(r.toPrice)} COP (propuesto por ${r.requestedBy})` })
        ns = notif(ns, { channel: 'panel', kind: 'aprobacion', state: 'ok', to: ['admin'], detail: `Precio aprobado: ${p.name} ahora ${fmtMoney(r.toPrice)} COP` })
        commit(ns); return { ok: true }
      },
      rejectPriceChange(requestId, note) {
        const s = cur(), u = me()
        const d = denied(u, 'price.approve', 'Solo el CEO rechaza cambios de precio'); if (d) return d
        const r = s.priceRequests.find(x => x.id === requestId); if (!r || r.status !== 'pendiente') return { ok: false, reason: 'La solicitud ya no está pendiente' }
        const p = s.products.find(x => x.id === r.productId)
        let ns: State = { ...s, priceRequests: s.priceRequests.map(x => (x.id === r.id ? { ...x, status: 'rechazada', decidedBy: u!.name, decidedAt: nowIso(), note: note?.trim() || x.note } : x)) }
        ns = audit(ns, { userName: u!.name, action: 'Rechazó precio', target: p?.sku ?? r.productId, detail: `${fmtMoney(r.fromPrice)} → ${fmtMoney(r.toPrice)} COP${note ? ` · ${note}` : ''}` })
        ns = notif(ns, { channel: 'panel', kind: 'aprobacion', state: 'ok', to: ['admin'], detail: `Precio rechazado: ${p?.name ?? ''}${note ? ` · ${note}` : ''}` })
        commit(ns); return { ok: true }
      },

      setPromo(promo) {
        const s = cur(), u = me()
        const d = denied(u, 'promo.set', 'Solo el CEO configura la promoción del mes'); if (d) return d
        if (promo) {
          if (!(promo.pct > 0 && promo.pct <= 90)) return { ok: false, reason: 'El porcentaje debe estar entre 1 y 90' }
          if (!parseDate(promo.from) || !parseDate(promo.to) || promo.from > promo.to) return { ok: false, reason: 'Revisa las fechas de vigencia' }
          if (promo.productIds !== 'all' && promo.productIds.length === 0) return { ok: false, reason: 'Elige al menos un producto o «todos»' }
        }
        let ns: State = { ...s, promo }
        ns = audit(ns, { userName: u!.name, action: promo ? 'Configuró promoción' : 'Quitó promoción', target: 'Promoción del mes', detail: promo ? `${promo.pct} % · ${promo.productIds === 'all' ? 'todos los productos' : `${promo.productIds.length} productos`} · ${promo.from} a ${promo.to}` : 'sin promoción vigente' })
        commit(ns); return { ok: true }
      },

      setMinStock(value) {
        const s = cur(), u = me()
        const d = denied(u, 'minstock.set', 'Solo Administración o el CEO cambian el stock mínimo'); if (d) return d
        if (!Number.isInteger(value) || value < 0) return { ok: false, reason: 'El mínimo debe ser un entero mayor o igual a cero' }
        let ns: State = { ...s, products: s.products.map(p => ({ ...p, minStock: value })) }
        ns = audit(ns, { userName: u!.name, action: 'Cambió stock mínimo', target: 'Todos los productos', detail: `${s.products[0]?.minStock ?? MIN_STOCK} → ${value} u.` })
        ns = stockAlerts(s, ns)
        commit(ns); return { ok: true }
      },

      updateCosts(patch) {
        const s = cur(), u = me()
        const d = denied(u, 'costs', 'Solo Administración carga los costos'); if (d) return d
        for (const v of [...Object.values(patch.productCosts ?? {}), ...Object.values(patch.commissions ?? {}), ...Object.values(patch.carrierCosts ?? {})]) if (!Number.isFinite(v) || v < 0) return { ok: false, reason: 'Los valores no pueden ser negativos' }
        const pc = patch.productCosts ?? {}
        let ns: State = {
          ...s, products: s.products.map(p => (pc[p.id] !== undefined ? { ...p, cost: pc[p.id]! } : p)),
          params: { commissions: { ...s.params.commissions, ...patch.commissions }, carrierCosts: { ...s.params.carrierCosts, ...patch.carrierCosts } },
        }
        ns = audit(ns, { userName: u!.name, action: 'Actualizó costos', target: 'Costos y parámetros', detail: [Object.keys(pc).length ? `${Object.keys(pc).length} productos` : '', patch.commissions ? 'comisiones' : '', patch.carrierCosts ? 'envíos' : ''].filter(Boolean).join(', ') || 'sin cambios' })
        commit(ns); return { ok: true }
      },

      recordExport(kind, count) {
        const s = cur(), u = me()
        const cap = kind === 'clientes' ? 'customers.export' : kind === 'siigo' ? 'export.siigo' : kind === 'pedidos' ? 'reports' : 'products.edit'
        if (!u || !can(u.role, cap) && !(kind === 'inventario' && can(u.role, 'lots.receive'))) return { ok: false, reason: kind === 'clientes' ? 'Solo el CEO autoriza exportar la base de clientes' : 'Tu rol no puede exportar esto' }
        commit(audit(s, { userName: u.name, action: 'Exportó datos', target: kind, detail: `${count} filas` })); return { ok: true }
      },

      scanAlerts() {
        const s = cur(), keys = new Set(s.notifs.map(n => n.key).filter(Boolean))
        let ns = s, added = 0
        for (const l of s.lots.filter(x => x.qtyLeft > 0)) {
          const e = expiryStatus(l); if (e.state === 'ok' || keys.has(`lot:${l.id}`)) continue
          const p = s.products.find(x => x.id === l.productId)
          const d = e.state === 'vencido' ? `Lote vencido: ${p?.name} · ${l.code} (${l.qtyLeft} u.)` : `Lote por vencer en ${e.days} días: ${p?.name} · ${l.code}`
          ns = toCeo(ns, 'vencimiento', d, undefined, `lot:${l.id}`); ns = toAdmin(ns, 'vencimiento', d, undefined, `lot:${l.id}`); ns = toPanel(ns, 'inventario', 'vencimiento', d); added++
        }
        for (const o of s.orders.filter(x => isDelayed(x))) {
          const k = `delay:${o.id}:${o.status}`; if (keys.has(k)) continue
          ns = toCeo(ns, 'retraso', `Pedido retrasado: PD-${o.number} · ${STATUS_LABEL[o.status]} · ${o.customer.city}`, o.id, k); added++
        }
        if (added) commit(ns)
        return added
      },

      retryNotif(id) {
        const s = cur()
        commit({ ...s, notifs: s.notifs.map(n => (n.id === id ? { ...n, state: 'reintento' } : n)) })
        const t = window.setTimeout(() => {
          const c = cur()
          commit({ ...c, notifs: c.notifs.map(n => (n.id === id ? { ...n, state: 'ok', attempts: n.attempts + 1, detail: n.detail.replace(/no se pudo entregar.*|tiempo de espera agotado.*/i, 'entregado tras reintento') } : n)) })
          bus.emit({ tone: 'ok', title: 'Notificación reenviada' })
        }, 1100)
        timers.current.push(t)
      },

      setUserRole(id, role) {
        const s = cur(), u = me()
        if (!u || !can(u.role, 'users')) return { ok: false, reason: 'Solo el CEO gestiona usuarios' }
        const t = s.users.find(x => x.id === id); if (!t) return { ok: false, reason: 'Usuario no encontrado' }
        if (t.id === u.id) return { ok: false, reason: 'No puedes cambiar tu propio rol' }
        if (t.vacant) return { ok: false, reason: 'Este perfil no tiene personal asignado' }
        let ns: State = { ...s, users: s.users.map(x => (x.id === id ? { ...x, role } : x)) }
        ns = audit(ns, { userName: u.name, action: 'Cambió rol', target: t.name, detail: `${t.role} → ${role}` })
        commit(ns); return { ok: true }
      },
      toggleUser(id) {
        const s = cur(), u = me()
        if (!u || !can(u.role, 'users')) return { ok: false, reason: 'Solo el CEO gestiona usuarios' }
        const t = s.users.find(x => x.id === id); if (!t) return { ok: false, reason: 'Usuario no encontrado' }
        if (t.id === u.id) return { ok: false, reason: 'No puedes desactivar tu propia cuenta' }
        if (t.vacant) return { ok: false, reason: 'Este perfil no tiene personal asignado: invita a una persona con ese rol' }
        let ns: State = { ...s, users: s.users.map(x => (x.id === id ? { ...x, active: !x.active } : x)) }
        ns = audit(ns, { userName: u.name, action: t.active ? 'Desactivó usuario' : 'Activó usuario', target: t.name, detail: t.email })
        commit(ns); return { ok: true }
      },
      inviteUser(email, role) {
        const s = cur(), u = me()
        if (!u || !can(u.role, 'users')) return { ok: false, reason: 'Solo el CEO gestiona usuarios' }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, reason: 'Escribe un correo de Google válido' }
        if (s.users.some(x => x.email.toLowerCase() === email.toLowerCase())) return { ok: false, reason: 'Ese correo ya tiene acceso' }
        const name = email.split('@')[0]!.replace(/[._]/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
        const vacant = s.users.find(x => x.role === role && x.vacant)
        // Una persona, un perfil: si el perfil está vacante, la persona lo ocupa.
        const users = vacant ? s.users.map(x => (x.id === vacant.id ? { ...x, name, email, active: true, vacant: false, pending: false, lastSeen: nowIso() } : x)) : [...s.users, { id: uid(), name, email, role, active: true, lastSeen: nowIso() } as User]
        let ns: State = { ...s, users }
        ns = audit(ns, { userName: u.name, action: 'Invitó usuario', target: email, detail: role })
        commit(ns); return { ok: true }
      },

      setSettings: patch => commit({ ...cur(), settings: { ...cur().settings, ...patch } }),
      markSeen: () => commit({ ...cur(), seenAt: Date.now() }),
      resetDemo: () => { const keep = cur().userId; commit({ ...initial(), userId: keep }); bus.emit({ tone: 'info', title: 'Datos de demostración restablecidos' }) },
    }
  }, [])

  // Re-expone el estado actual para que los consumidores se actualicen
  const value = useMemo<Api>(() => Object.create(api, { state: { value: state, enumerable: true }, user: { value: state.users.find(u => u.id === state.userId) ?? null, enumerable: true } }) as Api, [api, state])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

const NEEDS_NOTE: Status[] = ['entrega_fallida', 'devolucion_solicitada', 'devuelto', 'cambio']
