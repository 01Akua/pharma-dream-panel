import type { AuditEntry, Customer, Notif, Order, Product, Status, TimelineEvent, User } from '../lib/types'

/* Datos 100 % ficticios y deterministas (misma semilla => mismos datos, relativos a "ahora"). */
function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const HOUR = 3_600_000, DAY = 24 * HOUR

export const USERS: User[] = [
  { id: 'u1', name: 'Marcela Ortiz', email: 'marcela@pharmadream.example', role: 'ceo', active: true, lastSeen: new Date().toISOString() },
  { id: 'u5', name: 'Santiago Ríos', email: 'santiago@pharmadream.example', role: 'ventas', active: true, lastSeen: new Date(Date.now() - 8 * 60_000).toISOString() },
  { id: 'u6', name: 'Diana Moreno', email: 'diana@pharmadream.example', role: 'inventario', active: true, lastSeen: new Date(Date.now() - 22 * 60_000).toISOString() },
  { id: 'u2', name: 'Laura Gómez', email: 'laura@pharmadream.example', role: 'admin', active: true, lastSeen: new Date(Date.now() - 35 * 60_000).toISOString() },
  { id: 'u3', name: 'Carlos Peña', email: 'carlos@pharmadream.example', role: 'repartidor', active: true, lastSeen: new Date(Date.now() - 12 * 60_000).toISOString() },
  { id: 'u4', name: 'Andrés Salazar', email: 'andres@pharmadream.example', role: 'repartidor', active: false, lastSeen: new Date(Date.now() - 19 * DAY).toISOString() },
]

export const PRODUCTS: Product[] = [
  { id: 'p1', name: 'Sérum Hidratante HEMP', sku: 'PD-SER-01', category: 'Rostro', price: 89900, stock: 42, minStock: 15, hue: '#8a9a6b', sold30: 0 },
  { id: 'p2', name: 'Crema Facial Nutritiva', sku: 'PD-CRE-02', category: 'Rostro', price: 119900, stock: 9, minStock: 12, hue: '#c2a14e', sold30: 0 },
  { id: 'p3', name: 'Limpiador Espumante Suave', sku: 'PD-LIM-03', category: 'Rostro', price: 62900, stock: 58, minStock: 20, hue: '#b3bf9c', sold30: 0 },
  { id: 'p4', name: 'Contorno de Ojos Revitalizante', sku: 'PD-OJO-04', category: 'Rostro', price: 94900, stock: 21, minStock: 10, hue: '#d6bd7c', sold30: 0 },
  { id: 'p5', name: 'Protector Solar FPS 50', sku: 'PD-SOL-05', category: 'Protección', price: 78900, stock: 7, minStock: 18, hue: '#e4d8c3', sold30: 0 },
  { id: 'p6', name: 'Aceite Corporal de Cáñamo', sku: 'PD-ACE-06', category: 'Cuerpo', price: 84900, stock: 33, minStock: 10, hue: '#5a6b3b', sold30: 0 },
  { id: 'p7', name: 'Bálsamo Labial Reparador', sku: 'PD-LAB-07', category: 'Labios', price: 24900, stock: 120, minStock: 40, hue: '#a9883a', sold30: 0 },
  { id: 'p8', name: 'Mascarilla Calmante', sku: 'PD-MAS-08', category: 'Rostro', price: 49900, stock: 26, minStock: 12, hue: '#8a9a6b', sold30: 0 },
  { id: 'p9', name: 'Tónico Equilibrante', sku: 'PD-TON-09', category: 'Rostro', price: 57900, stock: 3, minStock: 12, hue: '#b3bf9c', sold30: 0 },
  { id: 'p10', name: 'Crema de Manos Botánica', sku: 'PD-MAN-10', category: 'Cuerpo', price: 36900, stock: 64, minStock: 20, hue: '#c2a14e', sold30: 0 },
  { id: 'p11', name: 'Kit Rutina Esencial', sku: 'PD-KIT-11', category: 'Kits', price: 219900, stock: 14, minStock: 6, hue: '#2f3a23', sold30: 0 },
  { id: 'p12', name: 'Exfoliante Enzimático', sku: 'PD-EXF-12', category: 'Rostro', price: 68900, stock: 31, minStock: 10, hue: '#d6bd7c', sold30: 0 },
]

const FIRST = ['Valentina', 'Camila', 'Sofía', 'Daniela', 'Juliana', 'Mariana', 'Isabella', 'Laura', 'Paula', 'Andrea', 'Natalia', 'Carolina', 'Sebastián', 'Mateo', 'Santiago', 'Felipe', 'Juan', 'David', 'Alejandra', 'Manuela', 'Luisa', 'Catalina']
const LAST = ['Rodríguez', 'Martínez', 'Gómez', 'López', 'Herrera', 'Castaño', 'Ramírez', 'Vargas', 'Torres', 'Mejía', 'Restrepo', 'Cardona', 'Ospina', 'Quintero', 'Zapata', 'Marín', 'Rojas', 'Cárdenas']
const CITIES = ['Bogotá', 'Medellín', 'Cali', 'Barranquilla', 'Bucaramanga', 'Cartagena', 'Pereira', 'Manizales', 'Cúcuta', 'Santa Marta']
const STREETS = ['Cra', 'Cll', 'Av.', 'Dg.']
const CARRIERS = ['Servientrega', 'Coordinadora', 'Interrapidísimo', 'Envía']

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '')

export function buildOrders(now = Date.now()): Order[] {
  const r = rng(20261130)
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]!
  const out: Order[] = []
  let number = 1164
  // 62 días; más pedidos entre semana y una tendencia ligeramente creciente
  for (let d = 61; d >= 0; d--) {
    const dow = new Date(now - d * DAY).getDay()
    const base = (dow === 0 ? 1.2 : dow === 6 ? 1.7 : 2.6) * (0.75 + (61 - d) / 61 * 0.65)
    const n = Math.floor(base + r() * 1.8)
    for (let k = 0; k < n; k++) {
      const createdMs = now - d * DAY - Math.floor(r() * 14 * HOUR) - (d === 0 ? 0 : 0)
      if (createdMs > now - 4 * 60_000) continue
      const first = pick(FIRST), last = pick(LAST)
      const customer: Customer = {
        name: `${first} ${last}`, email: `${slug(first)}.${slug(last)}@example.com`,
        phone: `+57 3${Math.floor(r() * 2)}${Math.floor(r() * 10)} 555 ${String(Math.floor(r() * 10000)).padStart(4, '0')}`,
        city: pick(CITIES), address: `${pick(STREETS)} ${Math.floor(r() * 90) + 1} # ${Math.floor(r() * 90) + 1}-${Math.floor(r() * 90) + 1}${r() > 0.6 ? `, Apto ${Math.floor(r() * 9) + 1}0${Math.floor(r() * 9) + 1}` : ''}`,
      }
      const nItems = r() < 0.55 ? 1 : r() < 0.8 ? 2 : 3
      const items = Array.from({ length: nItems }, () => {
        const p = PRODUCTS[Math.floor(Math.pow(r(), 1.35) * PRODUCTS.length)]!
        return { productId: p.id, qty: r() < 0.82 ? 1 : 2, price: p.price }
      }).filter((it, i, a) => a.findIndex(x => x.productId === it.productId) === i)
      const subtotal = items.reduce((s, it) => s + it.price * it.qty, 0)
      const total = subtotal + (subtotal >= 150000 ? 0 : 12000)
      const ageH = (now - createdMs) / HOUR
      let status: Status
      const roll = r()
      if (ageH > 24 * 6) status = roll < 0.93 ? 'entregado' : 'cancelado'
      else if (ageH > 24 * 3) status = roll < 0.7 ? 'entregado' : roll < 0.95 ? 'enviado' : 'cancelado'
      else if (ageH > 30) status = roll < 0.45 ? 'enviado' : roll < 0.8 ? 'entregado' : 'preparacion'
      else if (ageH > 8) status = roll < 0.45 ? 'preparacion' : roll < 0.8 ? 'enviado' : 'recibido'
      else status = roll < 0.6 ? 'recibido' : roll < 0.9 ? 'preparacion' : 'enviado'
      const order: Order = {
        id: `o${number}`, number, createdAt: new Date(createdMs).toISOString(), customer, items, total,
        payment: r() < 0.55 ? 'Tarjeta' : r() < 0.7 ? 'PSE' : 'Nequi', status, notes: r() < 0.12 ? 'Cliente pide empaque discreto.' : '', timeline: [],
      }
      const tl: TimelineEvent[] = [{ at: order.createdAt, status: 'recibido', by: 'Sistema · Bold', note: `Pago aprobado (${order.payment})` }]
      let t = createdMs
      const step = (s: Status, by: string, note?: string) => { t += (0.5 + r() * 5) * HOUR; if (t > now) t = now - 60_000; tl.push({ at: new Date(t).toISOString(), status: s, by, note }) }
      if (status !== 'recibido') {
        if (status === 'cancelado') step('cancelado', 'Santiago Ríos', 'Cliente solicitó cancelación')
        else {
          step('preparacion', 'Diana Moreno')
          if (status !== 'preparacion') {
            order.carrier = pick(CARRIERS); order.guide = String(Math.floor(r() * 9e9) + 1e9)
            step('enviado', 'Diana Moreno', `${order.carrier} · guía ${order.guide}`)
            if (status === 'entregado') { order.assignedTo = 'u3'; step('entregado', 'Carlos Peña') }
            else if (r() < 0.6) order.assignedTo = 'u3'
          }
        }
      }
      if (status === 'preparacion' && r() < 0.5) order.assignedTo = 'u3'
      order.timeline = tl
      out.push(order); number++
    }
  }
  // Numeración cronológica (PD-xxxx crece con el tiempo) y luego más reciente primero
  out.sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))
  out.forEach((o, i) => { o.number = 1164 + i; o.id = `o${o.number}` })
  out.reverse()
  // Ventas de los últimos 30 días por producto (para reportes e inventario)
  const since = now - 30 * DAY
  for (const o of out) if (o.status !== 'cancelado' && +new Date(o.createdAt) >= since)
    for (const it of o.items) { const p = PRODUCTS.find(x => x.id === it.productId); if (p) p.sold30 += it.qty }
  return out
}

export function buildNotifs(orders: Order[]): Notif[] {
  const r = rng(77)
  const out: Notif[] = []
  let n = 0
  for (const o of orders.slice(0, 40)) {
    const money = new Intl.NumberFormat('es-CO').format(o.total)
    out.push({ id: `n${n++}`, at: o.createdAt, channel: 'telegram', kind: 'nuevo', orderId: o.id, state: 'ok', attempts: 1, detail: `Nuevo pedido PD-${o.number} · ${o.customer.name} · $${money}` })
    const failed = r() < 0.08
    out.push({ id: `n${n++}`, at: o.createdAt, channel: 'gmail', kind: 'nuevo', orderId: o.id, state: failed ? 'fallo' : 'ok', attempts: failed ? 3 : 1, detail: failed ? 'Gmail: tiempo de espera agotado (3 intentos)' : `Correo al administrador · PD-${o.number}` })
    if (o.timeline.length > 1) {
      const last = o.timeline[o.timeline.length - 1]!
      out.push({ id: `n${n++}`, at: last.at, channel: 'cliente', kind: 'estado', orderId: o.id, state: 'ok', attempts: 1, detail: `Correo a ${o.customer.email}: pedido ${last.status}` })
    }
  }
  const low = PRODUCTS.filter(p => p.stock < p.minStock)
  low.forEach(p => out.push({ id: `n${n++}`, at: new Date(Date.now() - (1 + r() * 20) * HOUR).toISOString(), channel: 'telegram', kind: 'stock', state: 'ok', attempts: 1, detail: `Stock bajo: ${p.name} (${p.stock} u. · mínimo ${p.minStock})` }))
  out.sort((a, b) => +new Date(b.at) - +new Date(a.at))
  return out
}

export function buildAudit(orders: Order[]): AuditEntry[] {
  const out: AuditEntry[] = []
  let n = 0
  for (const o of orders.slice(0, 45)) for (const e of o.timeline.slice(1)) {
    if (e.status === 'nota') continue
    out.push({ id: `a${n++}`, at: e.at, userName: e.by, action: e.status === 'cancelado' ? 'Canceló pedido' : 'Cambió estado', target: `PD-${o.number}`, detail: e.status === 'entregado' ? 'Marcó como entregado' : `Pasó a «${e.status}»` })
  }
  out.sort((a, b) => +new Date(b.at) - +new Date(a.at))
  return out
}
