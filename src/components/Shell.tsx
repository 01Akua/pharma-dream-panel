import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Bell, BarChart3, ClipboardList, Columns3, LayoutDashboard, LogOut, Moon, PanelLeftClose, PanelLeftOpen, Search, ShieldCheck, Sun, Users, Mail, Send, Boxes, Tag, Calculator, UserRound, Ellipsis } from 'lucide-react'
import { can, ROLE_LABEL } from '../lib/perms'
import { relTime } from '../lib/format'
import type { Role } from '../lib/types'
import { useStore } from '../state/store'
import { useUi, TITLES, type Route } from '../state/ui'
import { Avatar } from './kit'

export const BrandMark = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2.5c-3.6 4.8-6.6 8.3-6.6 12.6a6.6 6.6 0 0 0 13.2 0C18.6 10.8 15.6 7.3 12 2.5z" fill="currentColor" /><path d="M12 8v11M12 13.2c-2-.3-3.3-1.5-3.9-3.2M12 15.8c2-.3 3.3-1.5 3.9-3.2" stroke="var(--primary)" strokeWidth="1.2" strokeLinecap="round" /></svg>
)

interface NavDef { route: Route; label: string; icon: ReactNode; roles: Role[]; short?: string }
export const NAV: NavDef[] = [
  { route: 'resumen', label: 'Resumen', icon: <LayoutDashboard />, roles: ['ceo', 'admin', 'ventas', 'inventario'] },
  { route: 'pedidos', label: 'Pedidos', icon: <ClipboardList />, roles: ['ceo', 'admin', 'ventas', 'inventario'] },
  { route: 'seguimiento', label: 'Seguimiento', icon: <Columns3 />, roles: ['ceo', 'admin', 'ventas', 'inventario'], short: 'Tablero' },
  { route: 'productos', label: 'Inventario', icon: <Boxes />, roles: ['ceo', 'admin', 'ventas', 'inventario'] },
  { route: 'clientes', label: 'Clientes', icon: <UserRound />, roles: ['ceo', 'admin', 'ventas'] },
  { route: 'precios', label: 'Precios y promoción', icon: <Tag />, roles: ['ceo', 'admin'], short: 'Precios' },
  { route: 'costos', label: 'Costos', icon: <Calculator />, roles: ['admin'] },
  { route: 'notificaciones', label: 'Notificaciones', icon: <Bell />, roles: ['ceo', 'admin', 'ventas'], short: 'Avisos' },
  { route: 'reportes', label: 'Reportes', icon: <BarChart3 />, roles: ['ceo', 'admin', 'ventas'] },
  { route: 'auditoria', label: 'Auditoría', icon: <ShieldCheck />, roles: ['ceo', 'admin'] },
  { route: 'usuarios', label: 'Usuarios', icon: <Users />, roles: ['ceo'] },
]
export const navFor = (role: Role) => NAV.filter(n => n.roles.includes(role))

export function Sidebar({ collapsed, setCollapsed }: { collapsed: boolean; setCollapsed: (b: boolean) => void }) {
  const { user, state, logout } = useStore()
  const { route, go } = useUi()
  const items = navFor(user!.role)
  const active = state.orders.filter(o => o.status === 'recibido').length
  const listRef = useRef<HTMLElement>(null)
  const { reduceMotion } = useUi()
  // Magnificación tipo dock: el ícono crece según la cercanía del cursor (solo con ratón y sin reduced-motion)
  useEffect(() => {
    const nav = listRef.current
    if (!nav || reduceMotion || !matchMedia('(hover: hover)').matches) return
    const items = () => [...nav.querySelectorAll<HTMLElement>('.nav-item')]
    const move = (e: PointerEvent) => { for (const el of items()) { const r = el.getBoundingClientRect(); const d = Math.abs(e.clientY - (r.top + r.height / 2)); el.style.setProperty('--k', (1 + 0.55 * Math.pow(Math.max(0, 1 - d / 104), 2)).toFixed(3)) } }
    const leave = () => items().forEach(el => el.style.removeProperty('--k'))
    nav.addEventListener('pointermove', move); nav.addEventListener('pointerleave', leave)
    return () => { nav.removeEventListener('pointermove', move); nav.removeEventListener('pointerleave', leave) }
  }, [reduceMotion])
  // Mide el ítem activo y mueve el indicador (barra + resplandor) con un resorte
  useLayoutEffect(() => {
    const nav = listRef.current; if (!nav) return
    const place = () => { const el = nav.querySelector<HTMLElement>('[aria-current="page"]'); if (!el) return; nav.style.setProperty('--ind-y', `${el.offsetTop}px`); nav.style.setProperty('--ind-h', `${el.offsetHeight}px`); nav.dataset.ready = '1' }
    place(); const ro = new ResizeObserver(place); ro.observe(nav); return () => ro.disconnect()
  }, [route, collapsed, items.length])
  return (
    <aside className="sidebar" aria-label="Navegación principal">
      <div className="brand"><div className="brand-mark"><BrandMark /></div><div><div className="brand-name">Pharma Dream</div><div className="brand-sub">Panel de pedidos</div></div></div>
      <div className="nav-sec">Operación</div>
      <nav className="nav-list" ref={listRef}>
        {items.map(n => (
          <button key={n.label} className="nav-item" aria-current={route === n.route ? 'page' : undefined} onClick={() => go(n.route)} title={collapsed ? n.label : undefined}>
            {n.icon}<span className="nav-label">{n.label}</span>
            {n.route === 'pedidos' && active > 0 && can(user!.role, 'orders.all') && <span className="nav-badge" aria-label={`${active} pedidos nuevos`}>{active}</span>}
          </button>
        ))}
      </nav>
      <div className="sidebar-foot">
        <button className="nav-item" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expandir menú' : 'Contraer menú'}>{collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}<span className="nav-label">Contraer menú</span></button>
        <div className="user-card"><Avatar name={user!.name} /><div className="user-meta"><b>{user!.name}</b><span>{ROLE_LABEL[user!.role]}</span></div>
          <button className="icon-btn" style={{ marginLeft: 'auto' }} onClick={logout} aria-label="Cerrar sesión" title="Cerrar sesión"><LogOut /></button></div>
      </div>
    </aside>
  )
}

export function BottomNav() {
  const { user } = useStore(); const { route, go } = useUi()
  const all = navFor(user!.role)
  const split = all.length > 5
  const items = split ? all.slice(0, 4) : all, rest = split ? all.slice(4) : []
  const [more, setMore] = useState(false)
  const ref = useRef<HTMLElement>(null)
  const inRest = rest.some(n => n.route === route)
  useLayoutEffect(() => {
    const nav = ref.current; if (!nav) return
    const place = () => { const el = nav.querySelector<HTMLElement>('[aria-current="page"]'); if (!el) { nav.style.setProperty('--ind-w', '0px'); return } nav.style.setProperty('--ind-x', `${el.offsetLeft}px`); nav.style.setProperty('--ind-w', `${el.offsetWidth}px`); nav.dataset.ready = '1' }
    place(); const ro = new ResizeObserver(place); ro.observe(nav); return () => ro.disconnect()
  }, [route, items.length])
  return (
    <>
      {more && <>
        <div className="scrim" style={{ zIndex: 39 }} onClick={() => setMore(false)} />
        <div className="more-sheet glass glass-liquid" role="menu" aria-label="Más secciones">
          {rest.map(n => <button key={n.label} role="menuitem" aria-current={route === n.route ? 'page' : undefined} onClick={() => { setMore(false); go(n.route) }}>{n.icon}<span>{n.label}</span></button>)}
        </div>
      </>}
      <nav className="bottom-nav glass glass-liquid" aria-label="Navegación" ref={ref}>
        {items.map(n => <button key={n.label} aria-current={route === n.route ? 'page' : undefined} onClick={() => { setMore(false); go(n.route) }}>{n.icon}<span>{n.short ?? n.label}</span></button>)}
        {split && <button aria-expanded={more} aria-current={inRest ? 'page' : undefined} onClick={() => setMore(m => !m)}><Ellipsis /><span>Más</span></button>}
      </nav>
    </>
  )
}

export function Topbar() {
  const { user, state, markSeen } = useStore()
  const { route, theme, toggleTheme, setPalette, go } = useUi()
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const canNotif = can(user!.role, 'notifications')
  const mine = useMemo(() => state.notifs.filter(n => n.to.includes(user!.role)), [state.notifs, user])
  const unread = useMemo(() => mine.filter(n => +new Date(n.at) > state.seenAt).length, [mine, state.seenAt])
  useEffect(() => {
    if (!open) return
    const off = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', off); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc) }
  }, [open])
  const title = TITLES[route]
  return (
    <header className="topbar glass-liquid">
      <div className="crumb" key={title} aria-live="polite">{title}</div>
      <div className="topbar-spacer" />
      {state.settings.live && canNotif && <span className="live-pill" title="Recibiendo pedidos en tiempo real"><i />En vivo</span>}
      <button className="search-btn" onClick={() => setPalette(true)} aria-label="Buscar o ejecutar un comando"><Search size={16} /><span>Buscar o ir a…</span><kbd className="kbd">⌘K</kbd></button>
      <button className="icon-btn bordered" onClick={e => toggleTheme(e)} aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'} title="Cambiar tema">{theme === 'dark' ? <Sun /> : <Moon />}</button>
      {canNotif && (
        <div ref={wrap} style={{ position: 'relative' }}>
          <button className="icon-btn bordered" aria-label={`Notificaciones${unread ? `, ${unread} nuevas` : ''}`} aria-expanded={open} onClick={() => { setOpen(o => !o); if (!open) setTimeout(markSeen, 600) }}>
            <Bell />{unread > 0 && <span className="dot-badge">{unread > 9 ? '9+' : unread}</span>}
          </button>
          {open && (
            <div className="popover glass glass-liquid" role="dialog" aria-label="Últimas notificaciones">
              <div className="card-head" style={{ paddingBottom: 10 }}><h2 style={{ fontSize: 17 }}>Notificaciones</h2><button className="btn btn-sm btn-ghost right" onClick={() => { setOpen(false); go('notificaciones') }}>Ver todas</button></div>
              <div className="list" style={{ maxHeight: 360, overflow: 'auto' }}>
                {mine.slice(0, 6).map(n => (
                  <div key={n.id} className="list-row" style={{ padding: '11px 18px' }}>
                    <span className={`chan ${n.channel}`}>{n.channel === 'telegram' ? <Send /> : <Mail />}</span>
                    <div className="grow"><div className="ellipsis" style={{ fontSize: 13 }}>{n.detail}</div><small>{relTime(n.at)}{n.state === 'fallo' ? ' · falló' : ''}</small></div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </header>
  )
}
