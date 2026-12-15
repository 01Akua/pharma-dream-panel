export type Role = 'ceo' | 'ventas' | 'inventario' | 'admin'
export type Status =
  | 'pendiente_pago' | 'recibido' | 'preparacion' | 'enviado' | 'entregado'
  | 'entrega_fallida' | 'devolucion_solicitada' | 'devuelto' | 'cambio' | 'cancelado'
/** Canal de notificación (Telegram, Gmail, correo al cliente, panel). */
export type Channel = 'telegram' | 'gmail' | 'cliente' | 'panel'
/** Canal de venta del pedido. */
export type SaleChannel = 'web' | 'whatsapp'
export type PaymentMethod = 'Bold' | 'PSE' | 'Nequi' | 'Tarjeta' | 'Transferencia'
export type Carrier = 'Servientrega' | 'Interrapidísimo' | 'Coordinadora'
export type AdjustReason = 'daño' | 'vencido' | 'muestra' | 'error de conteo'
export type NotifKind = 'nuevo' | 'estado' | 'stock' | 'resumen' | 'vencimiento' | 'retraso' | 'cancelacion' | 'transportadora' | 'rastreo' | 'aprobacion'
export type NotifState = 'ok' | 'fallo' | 'reintento' | 'diferida'

/** `vacant`: perfil sin personal asignado; `pending`: la cuenta de correo del cargo aún está «por crear». */
export interface User { id: string; name: string; email: string; role: Role; active: boolean; lastSeen: string; vacant?: boolean; pending?: boolean }
/** `cost` solo lo carga y ve Administración; `minStock` es un valor único (50) para todos los productos; `stock` = suma de `qtyLeft` de sus lotes. */
export interface Product { id: string; name: string; sku: string; category: string; price: number; cost: number; stock: number; minStock: number; hue: string; sold30: number }
export interface LotUse { lotCode: string; qty: number }
export interface OrderItem { productId: string; qty: number; price: number; lots?: LotUse[] }
export interface TimelineEvent { at: string; status: Status | 'nota'; by: string; note?: string }
export interface Customer { name: string; email: string; phone: string; city: string; address: string }
export interface ReturnInfo { kind: 'devolucion' | 'cambio'; reason: string; goodCondition: boolean; restocked?: boolean }
export interface Order {
  id: string; number: number; createdAt: string; customer: Customer; items: OrderItem[]
  channel: SaleChannel
  /** Total cobrado = subtotal − discount + shippingCost. */
  total: number
  /** Descuento en COP por la promoción vigente (0 si no hubo). */
  discount: number; promoPct?: number
  /** Cobro de envío al cliente en COP (el costo real por transportadora está en `Params.carrierCosts`). */
  shippingCost: number
  payment: PaymentMethod; paymentRef: string
  status: Status; carrier?: Carrier; guide?: string; trackingUrl?: string
  returnInfo?: ReturnInfo; failedReason?: string; deliveryProof?: string
  notes: string; timeline: TimelineEvent[]
}
export interface Lot { id: string; productId: string; code: string; supplier: string; expiry: string; qtyIn: number; qtyLeft: number; receivedAt: string; warehouse: string }
export interface Promo { name: string; pct: number; productIds: string[] | 'all'; from: string; to: string }
export interface PriceRequest { id: string; productId: string; fromPrice: number; toPrice: number; requestedBy: string; at: string; status: 'pendiente' | 'aprobada' | 'rechazada'; decidedBy?: string; decidedAt?: string; note?: string }
export interface StockAdjustment { id: string; productId: string; lotCode?: string; delta: number; reason: AdjustReason; by: string; at: string; note?: string }
/** Parámetros de costo editables por Administración (valores de ejemplo en el prototipo). */
export interface Params { commissions: Record<PaymentMethod, number>; carrierCosts: Record<Carrier, number> }
export interface Notif { id: string; at: string; channel: Channel; kind: NotifKind; orderId?: string; state: NotifState; attempts: number; detail: string; to: Role[]; key?: string }
export interface AuditEntry { id: string; at: string; userName: string; action: string; target: string; detail: string }
export interface Settings { telegram: boolean; gmailAdmin: boolean; emailCliente: boolean; stockAlerts: boolean; dailySummary: boolean; live: boolean; cod: boolean; goals: boolean }
