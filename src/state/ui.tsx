import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type MouseEvent as RMouseEvent, type ReactNode } from 'react'
import { bus, type BusEvent } from './store'

export type Route = 'resumen' | 'pedidos' | 'seguimiento' | 'productos' | 'clientes' | 'precios' | 'costos' | 'notificaciones' | 'reportes' | 'auditoria' | 'usuarios'
export const ROUTES: Route[] = ['resumen', 'pedidos', 'seguimiento', 'productos', 'clientes', 'precios', 'costos', 'notificaciones', 'reportes', 'auditoria', 'usuarios']
export const TITLES: Record<Route, string> = { resumen: 'Resumen', pedidos: 'Pedidos', seguimiento: 'Seguimiento', productos: 'Inventario', clientes: 'Clientes', precios: 'Precios y promoción', costos: 'Costos', notificaciones: 'Notificaciones', reportes: 'Reportes', auditoria: 'Auditoría', usuarios: 'Usuarios' }
type Theme = 'light' | 'dark'
export interface Toast extends BusEvent { id: number }
export interface ConfirmOpts { title: string; body?: string; confirmLabel?: string; tone?: 'danger' | 'default' }

interface Ui {
  theme: Theme; toggleTheme: (e?: RMouseEvent | MouseEvent | { clientX: number; clientY: number }) => void
  route: Route; go: (r: Route) => void
  orderId: string | null; openOrder: (id: string | null, from?: Element | null) => void
  productId: string | null; openProduct: (id: string | null) => void
  paletteOpen: boolean; setPalette: (b: boolean) => void
  toasts: Toast[]; dismiss: (id: number) => void; toast: (t: BusEvent) => void
  confirm: (o: ConfirmOpts) => Promise<boolean>
  dialog: (ConfirmOpts & { resolve: (v: boolean) => void }) | null
  reduceMotion: boolean
}
const Ctx = createContext<Ui | null>(null)
export const useUi = () => { const v = useContext(Ctx); if (!v) throw new Error('UiProvider ausente'); return v }

const readRoute = (): Route => { const h = location.hash.replace(/^#\/?/, '').split('?')[0] as Route; return ROUTES.includes(h) ? h : 'resumen' }
const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/* Transiciones de vista (View Transitions API). 'route' = crossfade entre secciones; 'shared' = el título viaja de la fila al cajón.
   El tipo se marca en <html data-vt> para que el CSS elija la animación; el cambio de tema usa su propio revelado circular. */
type VTDoc = Document & { startViewTransition?: (cb: () => void | Promise<void>) => { finished: Promise<void> } }
// Espera 2 fotogramas (React ya confirmó el DOM) pero nunca más de 120 ms: en pestañas en segundo plano no hay fotogramas.
const raf2 = () => new Promise<void>(r => { let done = false; const fin = () => { if (!done) { done = true; r() } }; requestAnimationFrame(() => requestAnimationFrame(fin)); setTimeout(fin, 120) })
function withTransition(kind: 'route' | 'shared', update: () => void) {
  const d = document as VTDoc
  if (!d.startViewTransition || reduceMotion) { update(); return }
  document.documentElement.dataset.vt = kind
  const t = d.startViewTransition(async () => { update(); await raf2() })   // esperar a que React confirme el DOM nuevo
  t.finished.catch(() => undefined).finally(() => { delete document.documentElement.dataset.vt })
}

export function UiProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'))
  const [route, setRoute] = useState<Route>(readRoute)
  const [orderId, setOrderId] = useState<string | null>(null)
  const [productId, setProductId] = useState<string | null>(null)
  const [paletteOpen, setPalette] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [dialog, setDialog] = useState<Ui['dialog']>(null)
  const seq = useRef(0)

  useEffect(() => { const f = () => setRoute(readRoute()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  const go = useCallback((r: Route) => {
    if (r === route) return
    withTransition('route', () => { if (location.hash !== `#/${r}`) location.hash = `#/${r}`; setRoute(r); setOrderId(null); setProductId(null) })
  }, [route])
  const openOrder = useCallback((id: string | null, from?: Element | null) => {
    if (!id) { setOrderId(null); return }
    const row = from && ((from as HTMLElement).closest?.('tr,.kcard,.ocard,.list-row') ?? from)
    const el = row?.querySelector?.<HTMLElement>('[data-vt-title]')
    if (!el) { setOrderId(id); return }
    el.style.setProperty('view-transition-name', 'shared-title')       // origen del elemento compartido
    withTransition('shared', () => { el.style.removeProperty('view-transition-name'); setOrderId(id) })   // en el estado nuevo lo lleva el título del cajón
  }, [])

  const dismiss = useCallback((id: number) => setToasts(t => t.filter(x => x.id !== id)), [])
  const toast = useCallback((t: BusEvent) => {
    const id = ++seq.current
    setToasts(list => [...list.slice(-3), { ...t, id }])
    window.setTimeout(() => dismiss(id), t.tone === 'error' ? 7000 : 5000)
  }, [dismiss])
  useEffect(() => bus.on(toast), [toast])

  const applyTheme = useCallback((next: Theme) => {
    document.documentElement.dataset.theme = next
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#1b2315' : '#f7f2e9')
    try { localStorage.setItem('pd-theme', next) } catch { /* sin almacenamiento */ }
    setTheme(next)
  }, [])
  const toggleTheme = useCallback<Ui['toggleTheme']>(e => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    type VT = Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } }
    const d = document as VT
    if (!d.startViewTransition || reduceMotion) { applyTheme(next); return }
    const x = e && 'clientX' in e && e.clientX ? e.clientX : innerWidth - 60, y = e && 'clientY' in e && e.clientY ? e.clientY : 40
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    const vt = d.startViewTransition(() => applyTheme(next))
    vt.ready.then(() => document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 850, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' },
    )).catch(() => undefined)
  }, [theme, applyTheme])

  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>(resolve => setDialog({ ...o, resolve: v => { setDialog(null); resolve(v) } })), [])

  const value = useMemo<Ui>(() => ({
    theme, toggleTheme, route, go, orderId, openOrder, productId, openProduct: setProductId,
    paletteOpen, setPalette, toasts, dismiss, toast, confirm, dialog, reduceMotion,
  }), [theme, toggleTheme, route, go, orderId, openOrder, productId, paletteOpen, toasts, dismiss, toast, confirm, dialog])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
