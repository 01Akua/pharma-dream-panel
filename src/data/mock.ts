import { EXPIRY_ALERT_DAYS, MIN_STOCK, expiryStatus, isDelayed, promoDiscount, shippingFor, trackingUrl } from '../lib/perms'
import type { AuditEntry, Carrier, Customer, Lot, Notif, Order, OrderItem, Params, PaymentMethod, Product, Promo, SaleChannel, Status, TimelineEvent, User } from '../lib/types'

/* Datos 100 % ficticios y deterministas (misma semilla => mismos datos, relativos a "ahora"). */
function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const HOUR = 3_600_000, DAY = 24 * HOUR
const iso = (ms: number) => new Date(ms).toISOString()
const dateOnly = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** Personas del equipo. Solo Raúl (CEO) y Daniela (Administración) están activos; Ventas e Inventario son perfiles vacantes con correo «por crear». */
export const ADMIN_NAME = 'Daniela Piñeros'
export const CEO_NAME = 'Raúl Pineda'
export const USERS: User[] = [
  { id: 'u1', name: CEO_NAME, email: 'direccion.pharmadream@gmail.com', role: 'ceo', active: true, lastSeen: new Date().toISOString() },
  { id: 'u2', name: ADMIN_NAME, email: 'admin.pharmadream@gmail.com', role: 'admin', active: true, lastSeen: new Date(Date.now() - 12 * 60_000).toISOString() },
  { id: 'u3', name: 'Perfil de Ventas', email: 'ventas.pharmadream@gmail.com', role: 'ventas', active: false, vacant: true, pending: true, lastSeen: '' },
  { id: 'u4', name: 'Perfil de Inventario', email: 'inventario.pharmadream@gmail.com', role: 'inventario', active: false, vacant: true, pending: true, lastSeen: '' },
]

export const PRODUCTS: Product[] = [
  { id: 'p1', name: 'Sérum Hidratante HEMP', sku: 'PD-SER-01', category: 'Rostro', price: 89900, cost: 31500, stock: 0, minStock: MIN_STOCK, hue: '#8a9a6b', sold30: 0 },
  { id: 'p2', name: 'Crema Facial Nutritiva', sku: 'PD-CRE-02', category: 'Rostro', price: 119900, cost: 44800, stock: 0, minStock: MIN_STOCK, hue: '#c2a14e', sold30: 0 },
  { id: 'p3', name: 'Limpiador Espumante Suave', sku: 'PD-LIM-03', category: 'Rostro', price: 62900, cost: 21900, stock: 0, minStock: MIN_STOCK, hue: '#b3bf9c', sold30: 0 },
  { id: 'p4', name: 'Contorno de Ojos Revitalizante', sku: 'PD-OJO-04', category: 'Rostro', price: 94900, cost: 36200, stock: 0, minStock: MIN_STOCK, hue: '#d6bd7c', sold30: 0 },
  { id: 'p5', name: 'Protector Solar FPS 50', sku: 'PD-SOL-05', category: 'Protección', price: 78900, cost: 28400, stock: 0, minStock: MIN_STOCK, hue: '#e4d8c3', sold30: 0 },
  { id: 'p6', name: 'Aceite Corporal de Cáñamo', sku: 'PD-ACE-06', category: 'Cuerpo', price: 84900, cost: 30100, stock: 0, minStock: MIN_STOCK, hue: '#5a6b3b', sold30: 0 },
  { id: 'p7', name: 'Bálsamo Labial Reparador', sku: 'PD-LAB-07', category: 'Labios', price: 24900, cost: 8200, stock: 0, minStock: MIN_STOCK, hue: '#a9883a', sold30: 0 },
  { id: 'p8', name: 'Mascarilla Calmante', sku: 'PD-MAS-08', category: 'Rostro', price: 49900, cost: 17600, stock: 0, minStock: MIN_STOCK, hue: '#8a9a6b', sold30: 0 },
  { id: 'p9', name: 'Tónico Equilibrante', sku: 'PD-TON-09', category: 'Rostro', price: 57900, cost: 20300, stock: 0, minStock: MIN_STOCK, hue: '#b3bf9c', sold30: 0 },
  { id: 'p10', name: 'Crema de Manos Botánica', sku: 'PD-MAN-10', category: 'Cuerpo', price: 36900, cost: 12400, stock: 0, minStock: MIN_STOCK, hue: '#c2a14e', sold30: 0 },
  { id: 'p11', name: 'Kit Rutina Esencial', sku: 'PD-KIT-11', category: 'Kits', price: 219900, cost: 86000, stock: 0, minStock: MIN_STOCK, hue: '#2f3a23', sold30: 0 },
  { id: 'p12', name: 'Exfoliante Enzimático', sku: 'PD-EXF-12', category: 'Rostro', price: 68900, cost: 23700, stock: 0, minStock: MIN_STOCK, hue: '#d6bd7c', sold30: 0 },
]

/** Parámetros de ejemplo (editables por Administración). */
export const DEFAULT_PARAMS: Params = {
  commissions: { Bold: 2.9, PSE: 1.9, Nequi: 1.5, Tarjeta: 3.4, Transferencia: 0 },
  carrierCosts: { Servientrega: 9800, Interrapidísimo: 8900, Coordinadora: 10400 },
}

/** Promoción del mes de ejemplo: 10 % en limpiador, bálsamo y crema de manos, durante el mes en curso. */
export function buildPromo(now = Date.now()): Promo {
  const d = new Date(now), from = new Date(d.getFullYear(), d.getMonth(), 1), to = new Date(d.getFullYear(), d.getMonth() + 1, 0)
  return { name: 'Promoción del mes', pct: 10, productIds: ['p3', 'p7', 'p10'], from: dateOnly(+from), to: dateOnly(+to) }
}

const SUP_A = 'Laboratorios Andinos S.A.S.', SUP_B = 'Botánica del Pacífico Ltda.'
/* [producto, código de lote, proveedor, vence en (días; negativo = vencido), cantidad recibida, cantidad restante, recibido hace (días)] */
const LOT_ROWS: [string, string, string, number, number, number, number][] = [
  ['p1', 'SER-2506A', SUP_A, 75, 120, 18, 150], ['p1', 'SER-2611B', SUP_A, 380, 100, 44, 25],
  ['p2', 'CRE-2609A', SUP_B, 210, 80, 9, 60],
  ['p3', 'LIM-2610A', SUP_A, 300, 150, 58, 40],
  ['p4', 'OJO-2507A', SUP_B, 60, 60, 9, 170], ['p4', 'OJO-2612A', SUP_B, 500, 40, 12, 10],
  ['p5', 'SOL-2511A', SUP_A, -12, 90, 4, 200], ['p5', 'SOL-2608A', SUP_A, 250, 60, 3, 70],
  ['p6', 'ACE-2610A', SUP_B, 330, 140, 80, 35],
  ['p7', 'LAB-2607A', SUP_A, 180, 200, 70, 90], ['p7', 'LAB-2612A', SUP_A, 540, 100, 50, 8],
  ['p8', 'MAS-2508A', SUP_B, 85, 70, 8, 160], ['p8', 'MAS-2611A', SUP_B, 400, 90, 52, 22],
  ['p9', 'TON-2609A', SUP_A, 150, 60, 3, 65],
  ['p10', 'MAN-2610A', SUP_B, 270, 100, 64, 38],
  ['p11', 'KIT-2611A', SUP_A, 700, 40, 14, 20],
  ['p12', 'EXF-2611A', SUP_B, 420, 110, 72, 28],
]
export function buildLots(now = Date.now()): Lot[] {
  return LOT_ROWS.map(([productId, code, supplier, exp, qtyIn, qtyLeft, recv], i) => ({
    id: `l${i + 1}`, productId, code, supplier, expiry: dateOnly(now + exp * DAY), qtyIn, qtyLeft, receivedAt: iso(now - recv * DAY), warehouse: 'Bogotá',
  }))
}
export const LOTS: Lot[] = buildLots()
/** Stock del producto = suma de `qtyLeft` de sus lotes. */
export const stockOf = (productId: string, lots: Lot[]) => lots.filter(l => l.productId === productId).reduce((s, l) => s + l.qtyLeft, 0)
for (const p of PRODUCTS) p.stock = stockOf(p.id, LOTS)

const FIRST = ['Valentina', 'Camila', 'Sofía', 'Daniela', 'Juliana', 'Mariana', 'Isabella', 'Laura', 'Paula', 'Andrea', 'Natalia', 'Carolina', 'Sebastián', 'Mateo', 'Santiago', 'Felipe', 'Juan', 'David', 'Alejandra', 'Manuela', 'Luisa', 'Catalina']
const LAST = ['Rodríguez', 'Martínez', 'Gómez', 'López', 'Herrera', 'Castaño', 'Ramírez', 'Vargas', 'Torres', 'Mejía', 'Restrepo', 'Cardona', 'Ospina', 'Quintero', 'Zapata', 'Marín', 'Rojas', 'Cárdenas']
const CITIES = ['Bogotá', 'Medellín', 'Cali', 'Barranquilla', 'Bucaramanga', 'Cartagena', 'Pereira', 'Manizales', 'Cúcuta', 'Santa Marta']
const STREETS = ['Cra', 'Cll', 'Av.', 'Dg.']
const CARRIERS: Carrier[] = ['Servientrega', 'Interrapidísimo', 'Coordinadora']
const FAIL_REASONS = ['Cliente ausente en dos visitas', 'Dirección incompleta o no ubicable', 'Cliente rechazó el paquete', 'Zona de difícil acceso']
const RETURN_REASONS = ['Producto no era el esperado', 'Reacción en la piel', 'Empaque llegó dañado', 'Cliente se arrepintió']
const REF_PREFIX: Record<PaymentMethod, string> = { Bold: 'BLD', PSE: 'PSE', Nequi: 'NEQ', Tarjeta: 'TC', Transferencia: 'TRF' }

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '')

/** Clientes ficticios reutilizables (para que existan recompras). */
function buildCustomers(): Customer[] {
  const r = rng(4242), out: Customer[] = [], seen = new Set<string>()
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]!
  while (out.length < 70) {
    const first = pick(FIRST), last = pick(LAST), email = `${slug(first)}.${slug(last)}@example.com`
    if (seen.has(email)) continue
    seen.add(email)
    out.push({
      name: `${first} ${last}`, email, phone: `+57 3${Math.floor(r() * 2)}${Math.floor(r() * 10)} 555 ${String(Math.floor(r() * 10000)).padStart(4, '0')}`,
      city: pick(CITIES), address: `${pick(STREETS)} ${Math.floor(r() * 90) + 1} # ${Math.floor(r() * 90) + 1}-${Math.floor(r() * 90) + 1}${r() > 0.6 ? `, Apto ${Math.floor(r() * 9) + 1}0${Math.floor(r() * 9) + 1}` : ''}`,
    })
  }
  return out
}

const PATHS: Record<Status, Status[]> = {
  pendiente_pago: [], recibido: [], preparacion: ['preparacion'], enviado: ['preparacion', 'enviado'], entregado: ['preparacion', 'enviado', 'entregado'],
  entrega_fallida: ['preparacion', 'enviado', 'entrega_fallida'], devolucion_solicitada: ['preparacion', 'enviado', 'entregado', 'devolucion_solicitada'],
  devuelto: ['preparacion', 'enviado', 'entregado', 'devolucion_solicitada', 'devuelto'], cambio: ['preparacion', 'enviado', 'entregado', 'cambio'], cancelado: ['cancelado'],
}

/** Fija el estado del pedido y reconstruye todo lo derivado (línea de tiempo, transportadora, guía, lotes, devolución). */
function applyStatus(o: Order, status: Status, r: () => number, now: number) {
  const createdMs = +new Date(o.createdAt)
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]!
  delete o.carrier; delete o.guide; delete o.trackingUrl; delete o.returnInfo; delete o.failedReason; delete o.deliveryProof
  for (const it of o.items) delete it.lots
  o.status = status
  const manual = o.channel === 'whatsapp'
  const tl: TimelineEvent[] = [status === 'pendiente_pago'
    ? { at: o.createdAt, status: 'pendiente_pago', by: manual ? ADMIN_NAME : 'Sistema · Bold', note: `Esperando pago (${o.payment} · ${o.paymentRef})` }
    : { at: o.createdAt, status: 'recibido', by: manual ? ADMIN_NAME : 'Sistema · Bold', note: manual ? `Pedido creado a mano (WhatsApp) · pago ${o.payment} ${o.paymentRef}` : `Pago aprobado (${o.payment} · ${o.paymentRef})` }]
  let t = createdMs
  const step = (s: Status, by: string, hours: [number, number], note?: string) => { t += (hours[0] + r() * (hours[1] - hours[0])) * HOUR; if (t > now) t = now - 60_000; tl.push({ at: iso(t), status: s, by, note }) }
  for (const s of PATHS[status]) {
    switch (s) {
      case 'preparacion':
        o.carrier = pick(CARRIERS)
        for (const it of o.items) {
          const lot = LOTS.filter(l => l.productId === it.productId && +new Date(l.expiry) > createdMs).sort((a, b) => +new Date(a.expiry) - +new Date(b.expiry))[0]
          if (lot) it.lots = [{ lotCode: lot.code, qty: it.qty }]
        }
        step('preparacion', ADMIN_NAME, [0.5, 5.5], `Transportadora: ${o.carrier}`); break
      case 'enviado':
        o.guide = String(Math.floor(r() * 9e9) + 1e9); o.trackingUrl = trackingUrl(o.carrier!, o.guide)
        step('enviado', ADMIN_NAME, [1, 6], `${o.carrier} · guía ${o.guide}`); break
      case 'entregado':
        o.deliveryProof = o.trackingUrl
        step('entregado', ADMIN_NAME, [24, 72], 'Constancia: enlace de rastreo'); break
      case 'entrega_fallida':
        o.failedReason = pick(FAIL_REASONS); step('entrega_fallida', ADMIN_NAME, [24, 60], o.failedReason); break
      case 'devolucion_solicitada': {
        const reason = pick(RETURN_REASONS); o.returnInfo = { kind: 'devolucion', reason, goodCondition: false }
        step('devolucion_solicitada', ADMIN_NAME, [24, 96], reason); break
      }
      case 'devuelto': {
        const good = r() < 0.7; o.returnInfo = { ...o.returnInfo!, goodCondition: good, restocked: good }
        step('devuelto', ADMIN_NAME, [48, 120], good ? 'Llegó en buen estado: vuelve al stock' : 'Llegó en mal estado: no vuelve al stock'); break
      }
      case 'cambio': {
        const reason = pick(RETURN_REASONS); o.returnInfo = { kind: 'cambio', reason, goodCondition: true, restocked: true }
        step('cambio', ADMIN_NAME, [24, 96], reason); break
      }
      case 'cancelado': step('cancelado', ADMIN_NAME, [0.5, 6], pick(['Cliente solicitó cancelación', 'Pago no confirmado'])); break
      default: break
    }
  }
  o.timeline = tl
}

export function buildOrders(now = Date.now()): Order[] {
  const r = rng(20261211)
  const customers = buildCustomers(), promo = buildPromo(now)
  for (const p of PRODUCTS) p.sold30 = 0
  const out: Order[] = []
  let number = 1164
  // 62 días; más pedidos entre semana y una tendencia ligeramente creciente
  for (let d = 61; d >= 0; d--) {
    const dow = new Date(now - d * DAY).getDay()
    const base = (dow === 0 ? 1.2 : dow === 6 ? 1.7 : 2.6) * (0.75 + (61 - d) / 61 * 0.65)
    const n = Math.floor(base + r() * 1.8)
    for (let k = 0; k < n; k++) {
      const createdMs = now - d * DAY - Math.floor(r() * 14 * HOUR)
      if (createdMs > now - 4 * 60_000) continue
      const customer = { ...customers[Math.floor(Math.pow(r(), 1.5) * customers.length)]! }
      const nItems = r() < 0.55 ? 1 : r() < 0.8 ? 2 : 3
      const items: OrderItem[] = Array.from({ length: nItems }, () => {
        const p = PRODUCTS[Math.floor(Math.pow(r(), 1.35) * PRODUCTS.length)]!
        return { productId: p.id, qty: r() < 0.82 ? 1 : 2, price: p.price }
      }).filter((it, i, a) => a.findIndex(x => x.productId === it.productId) === i)
      const subtotal = items.reduce((s, it) => s + it.price * it.qty, 0)
      const discount = promoDiscount(items, promo, createdMs), shippingCost = shippingFor(subtotal)
      const pr = r(), payment: PaymentMethod = pr < 0.3 ? 'Bold' : pr < 0.52 ? 'Tarjeta' : pr < 0.72 ? 'PSE' : pr < 0.9 ? 'Nequi' : 'Transferencia'
      const channel: SaleChannel = r() < 0.7 ? 'web' : 'whatsapp'
      const ageH = (now - createdMs) / HOUR
      let status: Status
      const roll = r()
      if (ageH > 24 * 6) status = roll < 0.86 ? 'entregado' : roll < 0.9 ? 'cancelado' : roll < 0.93 ? 'devuelto' : roll < 0.96 ? 'cambio' : roll < 0.98 ? 'devolucion_solicitada' : 'entrega_fallida'
      else if (ageH > 24 * 3) status = roll < 0.65 ? 'entregado' : roll < 0.9 ? 'enviado' : roll < 0.95 ? 'entrega_fallida' : 'cancelado'
      else if (ageH > 30) status = roll < 0.45 ? 'enviado' : roll < 0.8 ? 'entregado' : 'preparacion'
      else if (ageH > 8) status = roll < 0.45 ? 'preparacion' : roll < 0.8 ? 'enviado' : 'recibido'
      else status = roll < 0.5 ? 'recibido' : roll < 0.75 ? 'preparacion' : roll < 0.9 ? 'enviado' : 'pendiente_pago'
      const order: Order = {
        id: `o${number}`, number, createdAt: iso(createdMs), customer, items, channel,
        total: subtotal - discount + shippingCost, discount, ...(discount ? { promoPct: promo.pct } : {}), shippingCost,
        payment, paymentRef: `${REF_PREFIX[payment]}-${String(Math.floor(r() * 9e6) + 1e6)}`, status: 'recibido',
        notes: r() < 0.12 ? 'Cliente pide empaque discreto.' : '', timeline: [],
      }
      applyStatus(order, status, r, now)
      out.push(order); number++
    }
  }
  // Numeración cronológica (PD-xxxx crece con el tiempo)
  out.sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))
  out.forEach((o, i) => { o.number = 1164 + i; o.id = `o${o.number}` })
  // Garantiza que existan ejemplos de cada estado nuevo (la semilla es fija, así que es determinista)
  const need: Status[] = ['pendiente_pago', 'entrega_fallida', 'devolucion_solicitada', 'devuelto', 'cambio']
  need.forEach((st, k) => {
    if (out.some(o => o.status === st)) return
    if (st === 'pendiente_pago') { const o = out[out.length - 1 - k]!; applyStatus(o, st, r, now); return }
    const pool = out.filter(o => now - +new Date(o.createdAt) > 6 * DAY && o.status === 'entregado')
    const o = pool[Math.max(0, pool.length - 1 - k * 5)]; if (o) applyStatus(o, st, r, now)
  })
  // Pedidos recientes por confirmar (uno de ellos antiguo, para ver la marca «retrasado»)
  if (out.filter(o => o.status === 'recibido').length < 3) for (const k of [2, 3, 6]) { const o = out[out.length - k]; if (o && o.status !== 'pendiente_pago') applyStatus(o, 'recibido', r, now) }
  out.reverse()
  // Ventas de los últimos 30 días por producto (para reportes e inventario)
  const since = now - 30 * DAY
  for (const o of out) if (o.status !== 'cancelado' && o.status !== 'pendiente_pago' && o.status !== 'devuelto' && +new Date(o.createdAt) >= since)
    for (const it of o.items) { const p = PRODUCTS.find(x => x.id === it.productId); if (p) p.sold30 += it.qty }
  return out
}

export function buildNotifs(orders: Order[], products: Product[], lots: Lot[], now = Date.now()): Notif[] {
  const r = rng(77)
  const out: Notif[] = []
  let n = 0
  const add = (x: Omit<Notif, 'id' | 'attempts'> & { attempts?: number }) => out.push({ id: `n${n++}`, attempts: 1, ...x })
  // Pedido nuevo: solo avisa a Administración (el CEO no recibe aviso de pedidos nuevos).
  for (const o of orders.slice(0, 40)) {
    const money = new Intl.NumberFormat('es-CO').format(o.total)
    add({ at: o.createdAt, channel: 'telegram', kind: 'nuevo', orderId: o.id, state: 'ok', to: ['admin'], detail: `Nuevo pedido PD-${o.number} · ${o.customer.name} · $${money}` })
    const failed = r() < 0.08
    add({ at: o.createdAt, channel: 'gmail', kind: 'nuevo', orderId: o.id, state: failed ? 'fallo' : 'ok', attempts: failed ? 3 : 1, to: ['admin'], detail: failed ? 'Gmail: tiempo de espera agotado (3 intentos)' : `Correo a Administración · PD-${o.number}` })
    if (o.timeline.length > 1) {
      const last = o.timeline[o.timeline.length - 1]!
      add({ at: last.at, channel: 'cliente', kind: 'estado', orderId: o.id, state: 'ok', to: ['admin'], detail: `Correo a ${o.customer.email}: pedido ${last.status.replace('_', ' ')}` })
    }
  }
  for (const p of products.filter(x => x.stock < x.minStock))
    add({ at: iso(now - (1 + r() * 20) * HOUR), channel: 'telegram', kind: 'stock', state: 'ok', to: ['ceo', 'admin'], key: `stock:${p.id}`, detail: `Stock bajo: ${p.name} (${p.stock} u. · mínimo ${p.minStock})` })
  for (const l of lots.filter(x => x.qtyLeft > 0)) {
    const e = expiryStatus(l, now); if (e.state === 'ok') continue
    const p = products.find(x => x.id === l.productId)
    add({ at: iso(now - (1 + r() * 30) * HOUR), channel: 'telegram', kind: 'vencimiento', state: 'ok', to: ['ceo', 'admin'], key: `lot:${l.id}`, detail: e.state === 'vencido' ? `Lote vencido: ${p?.name} · ${l.code} (${l.qtyLeft} u.)` : `Lote por vencer en ${e.days} días (límite ${EXPIRY_ALERT_DAYS}): ${p?.name} · ${l.code}` })
  }
  for (const o of orders.filter(x => isDelayed(x, now)).slice(0, 6))
    add({ at: iso(now - r() * 6 * HOUR), channel: 'telegram', kind: 'retraso', orderId: o.id, state: 'ok', to: ['ceo'], key: `delay:${o.id}:${o.status}`, detail: `Pedido retrasado: PD-${o.number} · ${o.customer.city}` })
  for (const o of orders.filter(x => x.status === 'cancelado' && now - +new Date(x.createdAt) < 7 * DAY).slice(0, 4))
    add({ at: o.timeline[o.timeline.length - 1]!.at, channel: 'telegram', kind: 'cancelacion', orderId: o.id, state: 'ok', to: ['ceo'], key: `cancel:${o.id}`, detail: `Pedido cancelado: PD-${o.number} · ${o.customer.name}` })
  const y = new Date(now - DAY); y.setHours(19, 0, 0, 0)
  add({ at: y.toISOString(), channel: 'telegram', kind: 'resumen', state: 'ok', to: ['ceo'], detail: 'Resumen diario de ayer · 7:00 p. m.' })
  out.sort((a, b) => +new Date(b.at) - +new Date(a.at))
  return out
}

export function buildAudit(orders: Order[]): AuditEntry[] {
  const out: AuditEntry[] = []
  let n = 0
  for (const o of orders.slice(0, 45)) for (const e of o.timeline.slice(1)) {
    if (e.status === 'nota') continue
    out.push({ id: `a${n++}`, at: e.at, userName: e.by, action: e.status === 'cancelado' ? 'Canceló pedido' : 'Cambió estado', target: `PD-${o.number}`, detail: e.status === 'entregado' ? 'Marcó como entregado' : `Pasó a «${e.status.replace('_', ' ')}»` })
  }
  out.sort((a, b) => +new Date(b.at) - +new Date(a.at))
  return out
}
