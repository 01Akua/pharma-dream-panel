import { useEffect, useMemo, useRef, useState } from 'react'
import { ClipboardList, CornerDownLeft, Crown, LogOut, Moon, Package, Boxes, Search, Sparkles, Sun, TrendingUp, Truck } from 'lucide-react'
import { can, ROLE_LABEL, visibleOrders } from '../lib/perms'
import { money } from '../lib/format'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { navFor } from './Shell'
import { useDialogA11y } from './kit'

const ROLE_ICON = { ceo: <Crown />, ventas: <TrendingUp />, inventario: <Boxes />, admin: <ClipboardList />, repartidor: <Truck /> } as const
interface Item { id: string; group: string; label: string; hint?: string; icon: React.ReactNode; run: () => void }

export function Palette() {
  const { paletteOpen, setPalette } = useUi()
  if (!paletteOpen) return null
  return <PaletteInner onClose={() => setPalette(false)} />
}

function PaletteInner({ onClose }: { onClose: () => void }) {
  const { user, state, login, logout, simulateOrder } = useStore()
  const { go, openOrder, openProduct, theme, toggleTheme } = useUi()
  const [q, setQ] = useState(''), [i, setI] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  useDialogA11y(ref, onClose)
  const role = user!.role
  const items = useMemo<Item[]>(() => {
    const out: Item[] = navFor(role).map(n => ({ id: `n-${n.label}`, group: 'Ir a', label: n.label, icon: n.icon, run: () => go(n.route) }))
    out.push({ id: 'theme', group: 'Acciones', label: theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro', icon: theme === 'dark' ? <Sun /> : <Moon />, run: () => toggleTheme({ clientX: innerWidth / 2, clientY: innerHeight / 3 }) })
    if (can(role, 'notifications')) out.push({ id: 'sim', group: 'Acciones', label: 'Simular pedido nuevo', hint: 'demo', icon: <Sparkles />, run: () => simulateOrder() })
    for (const u of state.users.filter(x => x.active && x.id !== user!.id)) out.push({ id: `as-${u.id}`, group: 'Cambiar de rol (demo)', label: `Entrar como ${u.name}`, hint: ROLE_LABEL[u.role], icon: ROLE_ICON[u.role], run: () => login(u.id) })
    out.push({ id: 'out', group: 'Acciones', label: 'Cerrar sesión', icon: <LogOut />, run: () => logout() })
    const ql = q.trim().toLowerCase()
    if (ql.length >= 2) {
      const vis = visibleOrders(role, user!.id, state.orders)
      vis.filter(o => `pd-${o.number} ${o.number} ${o.customer.name} ${o.customer.city}`.toLowerCase().includes(ql)).slice(0, 6)
        .forEach(o => out.push({ id: `o-${o.id}`, group: 'Pedidos', label: `PD-${o.number} · ${o.customer.name}`, hint: can(role, 'prices') ? money(o.total) : o.customer.city, icon: <ClipboardList />, run: () => { go('pedidos'); openOrder(o.id) } }))
      if (navFor(role).some(n => n.route === 'productos')) state.products.filter(p => `${p.name} ${p.sku}`.toLowerCase().includes(ql)).slice(0, 4).forEach(p => out.push({ id: `p-${p.id}`, group: 'Productos', label: p.name, hint: `${p.stock} u.`, icon: <Package />, run: () => { go('productos'); openProduct(p.id) } }))
    }
    return ql ? out.filter(x => x.group === 'Pedidos' || x.group === 'Productos' || x.label.toLowerCase().includes(ql)) : out
  }, [q, role, state.orders, state.products, state.users, user, theme, go, openOrder, openProduct, toggleTheme, login, logout, simulateOrder])
  useEffect(() => setI(0), [q])
  const exec = (it: Item | undefined) => { if (!it) return; onClose(); setTimeout(it.run, 30) }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setI(v => Math.min(items.length - 1, v + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setI(v => Math.max(0, v - 1)) }
    else if (e.key === 'Enter') { e.preventDefault(); exec(items[i]) }
  }
  useEffect(() => { document.getElementById(`pal-${i}`)?.scrollIntoView({ block: 'nearest' }) }, [i])
  let last = ''
  return (
    <>
      <div className="scrim" style={{ zIndex: 79 }} onClick={onClose} />
      <div className="palette glass glass-liquid" role="dialog" aria-modal="true" aria-label="Paleta de comandos" ref={ref} onKeyDown={onKey} tabIndex={-1}>
        <div className="pi"><Search /><input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Busca un pedido, producto o comando…" role="combobox" aria-expanded="true" aria-controls="pal-list" aria-activedescendant={`pal-${i}`} /></div>
        <div className="pal-list" id="pal-list" role="listbox">
          {items.length === 0 && <div className="empty" style={{ padding: 32 }}>Sin resultados para «{q}»</div>}
          {items.map((it, idx) => { const head = it.group !== last; last = it.group; return (
            <div key={it.id}>{head && <div className="pal-sec">{it.group}</div>}
              <button id={`pal-${idx}`} role="option" aria-selected={idx === i} className="pal-item" onMouseMove={() => setI(idx)} onClick={() => exec(it)}>{it.icon}<span>{it.label}</span>{it.hint && <small>{it.hint}</small>}</button></div>) })}
        </div>
        <div className="pal-foot"><span><kbd className="kbd" style={{ marginLeft: 0 }}>↑↓</kbd> navegar</span><span><kbd className="kbd" style={{ marginLeft: 0 }}><CornerDownLeft size={10} /></kbd> abrir</span><span><kbd className="kbd" style={{ marginLeft: 0 }}>esc</kbd> cerrar</span></div>
      </div>
    </>
  )
}
