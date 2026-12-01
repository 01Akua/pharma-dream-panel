import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { PRODUCTS, USERS, buildAudit, buildNotifs, buildOrders } from '../data/mock'
import { can, canTransition, STATUS_LABEL } from '../lib/perms'
import type { AuditEntry, Notif, Order, Product, Role, Settings, Status, User } from '../lib/types'

export interface State {
  orders: Order[]; products: Product[]; notifs: Notif[]; audit: AuditEntry[]; users: User[]
  settings: Settings; userId: string | null; seenAt: number
}
export type Result = { ok: true } | { ok: false; reason: string }

/* Pequeño bus de eventos para avisos en vivo (toasts) sin acoplar la lógica al UI. */
export type BusEvent = { tone: 'ok' | 'info' | 'warn' | 'error'; title: string; body?: string; orderId?: string }
const listeners = new Set<(e: BusEvent) => void>()
export const bus = { emit: (e: BusEvent) => listeners.forEach(l => l(e)), on: (l: (e: BusEvent) => void) => { listeners.add(l); return () => { listeners.delete(l) } } }

const DEFAULT_SETTINGS: Settings = { telegram: true, gmailAdmin: true, emailCliente: true, stockAlerts: true, dailySummary: true, live: true }

const savedUser = () => { try { return sessionStorage.getItem('pd-user') } catch { return null } }
const saveUser = (id: string | null) => { try { id ? sessionStorage.setItem('pd-user', id) : sessionStorage.removeItem('pd-user') } catch { /* sin almacenamiento */ } }

function initial(): State {
  const orders = buildOrders()
  return { orders, products: PRODUCTS.map(p => ({ ...p })), notifs: buildNotifs(orders), audit: buildAudit(orders), users: USERS.map(u => ({ ...u })), settings: { ...DEFAULT_SETTINGS }, userId: savedUser(), seenAt: Date.now() }
}
const uid = () => Math.random().toString(36).slice(2, 9)
const nowIso = () => new Date().toISOString()

export interface Api {
  state: State; user: User | null
  login: (id: string) => void; logout: () => void
  changeStatus: (orderId: string, to: Status, opts?: { carrier?: string; guide?: string; note?: string }) => Result
  updateOrder: (orderId: string, patch: Partial<Pick<Order, 'carrier' | 'guide' | 'notes' | 'assignedTo'>>) => Result
  simulateOrder: () => Order
  updateProduct: (id: string, patch: Partial<Pick<Product, 'price' | 'stock' | 'minStock'>>) => Result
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
        let carrier = opts.carrier ?? o.carrier, guide = opts.guide ?? o.guide
        if (to === 'enviado') {
          if (u.role === 'repartidor' && !carrier) { carrier = 'Reparto propio'; guide = `PD-${o.number}` }
          if (!carrier || !guide) return { ok: false, reason: 'Falta transportadora y número de guía para marcar como enviado' }
        }
        const note = opts.note ?? (to === 'enviado' ? `${carrier} · guía ${guide}` : undefined)
        const next: Order = { ...o, status: to, carrier, guide, assignedTo: o.assignedTo ?? (u.role === 'repartidor' ? u.id : undefined), timeline: [...o.timeline, { at: nowIso(), status: to, by: u.name, note }] }
        let ns: State = { ...s, orders: s.orders.map(x => (x.id === o.id ? next : x)) }
        ns = audit(ns, { userName: u.name, action: to === 'cancelado' ? 'Canceló pedido' : 'Cambió estado', target: `PD-${o.number}`, detail: `«${STATUS_LABEL[o.status]}» → «${STATUS_LABEL[to]}»` })
        if (s.settings.emailCliente) ns = notif(ns, { channel: 'cliente', kind: 'estado', orderId: o.id, state: 'ok', detail: `Correo a ${o.customer.email}: ${STATUS_LABEL[to].toLowerCase()}${to === 'enviado' ? ` (guía ${guide})` : ''}` })
        commit(ns)
        return { ok: true }
      },

      updateOrder(orderId, patch) {
        const s = cur(), u = me()
        if (!u || !can(u.role, 'orders.edit')) return { ok: false, reason: 'Tu rol no puede editar pedidos' }
        const o = s.orders.find(x => x.id === orderId); if (!o) return { ok: false, reason: 'Pedido no encontrado' }
        let ns: State = { ...s, orders: s.orders.map(x => (x.id === orderId ? { ...x, ...patch } : x)) }
        ns = audit(ns, { userName: u.name, action: 'Editó pedido', target: `PD-${o.number}`, detail: Object.keys(patch).join(', ') })
        commit(ns); return { ok: true }
      },

      simulateOrder() {
        const s = cur()
        const names = ['Gabriela Ruiz', 'Tomás Aguirre', 'Lucía Bermúdez', 'Esteban Cano', 'Mónica Lozano', 'Pablo Duarte', 'Ximena Tobón', 'Diego Pardo']
        const cities = ['Bogotá', 'Medellín', 'Cali', 'Barranquilla', 'Pereira']
        const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]!
        const name = pick(names)
        const p1 = pick(s.products), p2 = Math.random() < 0.45 ? pick(s.products) : null
        const items = [{ productId: p1.id, qty: 1, price: p1.price }]
        if (p2 && p2.id !== p1.id) items.push({ productId: p2.id, qty: 1, price: p2.price })
        const subtotal = items.reduce((a, i) => a + i.price * i.qty, 0)
        const number = Math.max(...s.orders.map(o => o.number)) + 1
        const order: Order = {
          id: `o${number}`, number, createdAt: nowIso(),
          customer: { name, email: `${name.split(' ')[0]!.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')}@example.com`, phone: '+57 310 555 0142', city: pick(cities), address: `Cll ${Math.floor(Math.random() * 120) + 1} # ${Math.floor(Math.random() * 60) + 1}-${Math.floor(Math.random() * 90) + 1}` },
          items, total: subtotal + (subtotal >= 150000 ? 0 : 12000), payment: pick(['Tarjeta', 'PSE', 'Nequi'] as const), status: 'recibido', notes: '',
          timeline: [{ at: nowIso(), status: 'recibido', by: 'Sistema · Bold', note: 'Pago aprobado' }],
        }
        const products = s.products.map(p => { const it = items.find(i => i.productId === p.id); return it ? { ...p, stock: Math.max(0, p.stock - it.qty) } : p })
        let ns: State = { ...s, orders: [order, ...s.orders], products }
        const money = new Intl.NumberFormat('es-CO').format(order.total)
        if (s.settings.telegram) ns = notif(ns, { channel: 'telegram', kind: 'nuevo', orderId: order.id, state: 'ok', detail: `Nuevo pedido PD-${number} · ${name} · $${money}` })
        if (s.settings.gmailAdmin) { const fail = Math.random() < 0.2; ns = notif(ns, { channel: 'gmail', kind: 'nuevo', orderId: order.id, state: fail ? 'fallo' : 'ok', attempts: fail ? 3 : 1, detail: fail ? 'Gmail: no se pudo entregar (3 intentos)' : `Correo al administrador · PD-${number}` }) }
        for (const p of products) { const old = s.products.find(x => x.id === p.id)!; if (s.settings.stockAlerts && old.stock >= old.minStock && p.stock < p.minStock) ns = notif(ns, { channel: 'telegram', kind: 'stock', state: 'ok', detail: `Stock bajo: ${p.name} (${p.stock} u. · mínimo ${p.minStock})` }) }
        commit(ns)
        bus.emit({ tone: 'info', title: `Nuevo pedido PD-${number}`, body: `${name} · $${money}`, orderId: order.id })
        return order
      },

      updateProduct(id, patch) {
        const s = cur(), u = me()
        if (!u || !can(u.role, 'products.edit')) return { ok: false, reason: 'Tu rol no puede editar productos' }
        const p = s.products.find(x => x.id === id); if (!p) return { ok: false, reason: 'Producto no encontrado' }
        if (patch.price !== undefined && patch.price !== p.price && !can(u.role, 'products.price')) return { ok: false, reason: 'Tu rol no puede cambiar precios' }
        const np = { ...p, ...patch }
        if (np.stock < 0 || np.price < 0 || np.minStock < 0) return { ok: false, reason: 'Los valores no pueden ser negativos' }
        let ns: State = { ...s, products: s.products.map(x => (x.id === id ? np : x)) }
        ns = audit(ns, { userName: u.name, action: 'Editó producto', target: p.sku, detail: Object.entries(patch).map(([k, v]) => `${k}: ${(p as unknown as Record<string, number>)[k]} → ${v}`).join(' · ') })
        if (s.settings.stockAlerts && p.stock >= p.minStock && np.stock < np.minStock) { ns = notif(ns, { channel: 'telegram', kind: 'stock', state: 'ok', detail: `Stock bajo: ${np.name} (${np.stock} u. · mínimo ${np.minStock})` }); bus.emit({ tone: 'warn', title: 'Stock bajo', body: `${np.name}: ${np.stock} u.` }) }
        commit(ns); return { ok: true }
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
        let ns: State = { ...s, users: s.users.map(x => (x.id === id ? { ...x, role } : x)) }
        ns = audit(ns, { userName: u.name, action: 'Cambió rol', target: t.name, detail: `${t.role} → ${role}` })
        commit(ns); return { ok: true }
      },
      toggleUser(id) {
        const s = cur(), u = me()
        if (!u || !can(u.role, 'users')) return { ok: false, reason: 'Solo el CEO gestiona usuarios' }
        const t = s.users.find(x => x.id === id); if (!t) return { ok: false, reason: 'Usuario no encontrado' }
        if (t.id === u.id) return { ok: false, reason: 'No puedes desactivar tu propia cuenta' }
        let ns: State = { ...s, users: s.users.map(x => (x.id === id ? { ...x, active: !x.active } : x)) }
        ns = audit(ns, { userName: u.name, action: t.active ? 'Desactivó usuario' : 'Activó usuario', target: t.name, detail: t.email })
        commit(ns); return { ok: true }
      },
      inviteUser(email, role) {
        const s = cur(), u = me()
        if (!u || !can(u.role, 'users')) return { ok: false, reason: 'Solo el CEO gestiona usuarios' }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, reason: 'Escribe un correo de Google válido' }
        if (s.users.some(x => x.email.toLowerCase() === email.toLowerCase())) return { ok: false, reason: 'Ese correo ya tiene acceso' }
        const nu: User = { id: uid(), name: email.split('@')[0]!.replace(/[._]/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), email, role, active: true, lastSeen: nowIso() }
        let ns: State = { ...s, users: [...s.users, nu] }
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
