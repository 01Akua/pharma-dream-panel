import type { Order, Role, Status } from './types'

export type Cap = 'prices' | 'orders.cancel' | 'orders.edit' | 'products.edit' | 'products.price' | 'reports' | 'audit' | 'users' | 'notifications' | 'orders.all'

/* Matriz de permisos por rol (docs/diseno.md §4). En producción se replica en reglas de Firestore. */
const CAPS: Record<Role, Cap[]> = {
  ceo: ['prices', 'orders.cancel', 'orders.edit', 'products.edit', 'products.price', 'reports', 'audit', 'users', 'notifications', 'orders.all'],
  ventas: ['prices', 'orders.cancel', 'orders.edit', 'reports', 'notifications', 'orders.all'],
  inventario: ['orders.edit', 'products.edit'],
  admin: ['prices', 'orders.cancel', 'orders.edit', 'products.edit', 'products.price', 'reports', 'audit', 'notifications', 'orders.all'],
  repartidor: [],
}
export const can = (role: Role, cap: Cap) => CAPS[role].includes(cap)

export const ROLES: Role[] = ['ceo', 'ventas', 'inventario', 'admin', 'repartidor']
export const ROLE_LABEL: Record<Role, string> = { ceo: 'CEO', ventas: 'Ventas', inventario: 'Inventario', admin: 'Administración', repartidor: 'Reparto' }
export const STATUS_LABEL: Record<Status, string> = { recibido: 'Recibido', preparacion: 'En preparación', enviado: 'Enviado', entregado: 'Entregado', cancelado: 'Cancelado' }
export const FLOW: Status[] = ['recibido', 'preparacion', 'enviado', 'entregado']

const NEXT: Record<Status, Status[]> = {
  recibido: ['preparacion', 'cancelado'],
  preparacion: ['enviado', 'cancelado'],
  enviado: ['entregado', 'cancelado'],
  entregado: [],
  cancelado: [],
}

/** Transiciones permitidas para un rol (el modelo de estados es el de docs/diseno.md §5.1). */
export function allowedNext(role: Role, from: Status): Status[] {
  const base = NEXT[from]
  switch (role) {
    case 'ceo': return base
    case 'admin': return base.filter(s => !(from === 'enviado' && s === 'cancelado'))
    case 'ventas': return from === 'recibido' ? base : []                       // confirma o cancela lo recién recibido
    case 'inventario': return base.filter(s => s !== 'cancelado' && from !== 'enviado') // alista y despacha
    case 'repartidor': return base.filter(s => (from === 'preparacion' && s === 'enviado') || (from === 'enviado' && s === 'entregado'))
  }
}
export const canTransition = (role: Role, from: Status, to: Status) => allowedNext(role, from).includes(to)

/** Qué pedidos ve cada rol. Ventas/Administración/CEO: todos. Inventario: lo que está por alistar o despachar. Reparto: lo que sale a ruta o ya entregó. */
export function visibleOrders(role: Role, userId: string, orders: Order[]): Order[] {
  if (can(role, 'orders.all')) return orders
  if (role === 'inventario') return orders.filter(o => o.status === 'recibido' || o.status === 'preparacion' || o.status === 'enviado')
  return orders.filter(o => o.status === 'preparacion' || o.status === 'enviado' || (o.status === 'entregado' && o.assignedTo === userId))
}
