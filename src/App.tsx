import { useEffect, useState } from 'react'
import { BottomNav, Sidebar, Topbar, navFor } from './components/Shell'
import { ConfirmDialog, Toasts } from './components/kit'
import { OrderDrawer } from './components/OrderDrawer'
import { Palette } from './components/Palette'
import { can } from './lib/perms'
import { useStore } from './state/store'
import { useUi, type Route } from './state/ui'
import { Board } from './views/Board'
import { Login } from './views/Login'
import { Notifications } from './views/Notifications'
import { Orders } from './views/Orders'
import { Overview } from './views/Overview'
import { ProductDrawer, Products } from './views/Products'
import { Reports } from './views/Reports'
import { Audit, Users } from './views/Admin'

const VIEWS: Record<Route, () => React.JSX.Element> = { resumen: Overview, pedidos: Orders, seguimiento: Board, productos: Products, notificaciones: Notifications, reportes: Reports, auditoria: Audit, usuarios: Users }
const TITLES: Record<Route, string> = { resumen: 'Resumen', pedidos: 'Pedidos', seguimiento: 'Seguimiento', productos: 'Productos', notificaciones: 'Notificaciones', reportes: 'Reportes', auditoria: 'Auditoría', usuarios: 'Usuarios' }

export default function App() {
  const { user } = useStore()
  return (
    <>
      {user ? <Workspace /> : <Login />}
      <Toasts /><ConfirmDialog />
    </>
  )
}

function Workspace() {
  const { user, state, simulateOrder } = useStore()
  const { route, setPalette, go, orderId, productId, paletteOpen, dialog } = useUi()
  const focus = !!orderId || !!productId || paletteOpen || !!dialog
  const [collapsed, setCollapsed] = useState(false)
  const [booting, setBooting] = useState(true)
  const role = user!.role

  useEffect(() => { const t = window.setTimeout(() => setBooting(false), 650); return () => clearTimeout(t) }, [])
  useEffect(() => { document.title = `${TITLES[route]} · Pharma Dream` }, [route])
  // Si el rol no tiene acceso a la ruta actual, vuelve al resumen
  useEffect(() => { if (!navFor(role).some(n => n.route === route)) go('resumen') }, [role, route, go])
  // Atajo global ⌘/Ctrl + K
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(true) } }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [setPalette])
  // Pedidos ficticios en vivo (solo equipo administrativo)
  useEffect(() => {
    if (!state.settings.live || !can(role, 'notifications')) return
    let t = window.setTimeout(function tick() { if (!document.hidden) simulateOrder(); t = window.setTimeout(tick, 40_000) }, 14_000)
    return () => clearTimeout(t)
  }, [state.settings.live, role, simulateOrder])

  const View = VIEWS[navFor(role).some(n => n.route === route) ? route : 'resumen']
  return (
    <div className={`app ${collapsed ? 'collapsed' : ''} ${focus ? 'is-focus' : ''}`}>
      <a href="#contenido" className="sr-only">Saltar al contenido</a>
      <Sidebar collapsed={collapsed} setCollapsed={setCollapsed} />
      <div className="main">
        <Topbar />
        <div id="contenido" tabIndex={-1} style={{ outline: 'none' }}>
          {booting ? <div className="page" aria-busy="true"><div className="skeleton" style={{ height: 52, width: 320 }} /><div className="grid g-4">{[0, 1, 2, 3].map(i => <div key={i} className="skeleton" style={{ height: 118, borderRadius: 18 }} />)}</div><div className="skeleton" style={{ height: 320, borderRadius: 18 }} /></div> : <View key={route} />}
        </div>
      </div>
      <BottomNav />
      <OrderDrawer /><ProductDrawer /><Palette />
    </div>
  )
}
