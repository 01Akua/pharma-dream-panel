export type Role = 'ceo' | 'ventas' | 'inventario' | 'admin' | 'repartidor'
export type Status = 'recibido' | 'preparacion' | 'enviado' | 'entregado' | 'cancelado'
export type Channel = 'telegram' | 'gmail' | 'cliente'
export type NotifKind = 'nuevo' | 'estado' | 'stock' | 'resumen'
export type NotifState = 'ok' | 'fallo' | 'reintento'

export interface User { id: string; name: string; email: string; role: Role; active: boolean; lastSeen: string }
export interface Product { id: string; name: string; sku: string; category: string; price: number; stock: number; minStock: number; hue: string; sold30: number }
export interface OrderItem { productId: string; qty: number; price: number }
export interface TimelineEvent { at: string; status: Status | 'nota'; by: string; note?: string }
export interface Customer { name: string; email: string; phone: string; city: string; address: string }
export interface Order {
  id: string; number: number; createdAt: string; customer: Customer; items: OrderItem[]; total: number
  payment: 'Tarjeta' | 'PSE' | 'Nequi'; status: Status; carrier?: string; guide?: string
  assignedTo?: string; notes: string; timeline: TimelineEvent[]
}
export interface Notif { id: string; at: string; channel: Channel; kind: NotifKind; orderId?: string; state: NotifState; attempts: number; detail: string }
export interface AuditEntry { id: string; at: string; userName: string; action: string; target: string; detail: string }
export interface Settings { telegram: boolean; gmailAdmin: boolean; emailCliente: boolean; stockAlerts: boolean; dailySummary: boolean; live: boolean }
