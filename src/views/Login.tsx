import { Boxes, ClipboardList, Crown, Moon, ShieldCheck, Sun, TrendingUp } from 'lucide-react'
import { BrandMark } from '../components/Shell'
import { ROLE_LABEL } from '../lib/perms'
import type { Role } from '../lib/types'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'

const ICON: Record<Role, React.ReactNode> = { ceo: <Crown />, ventas: <TrendingUp />, inventario: <Boxes />, admin: <ClipboardList /> }
const BLURB: Record<Role, string> = {
  ceo: 'Visión completa: ventas, equipo, reportes y usuarios.',
  ventas: 'Pedidos nuevos, clientes y reportes de ventas.',
  inventario: 'Stock, alistamiento y despacho. Sin precios.',
  admin: 'Operación completa: pedidos, envíos, inventario, costos y auditoría.',
}

const ORDER: Role[] = ['ceo', 'admin', 'ventas', 'inventario']

export function Login() {
  const { state, login } = useStore()
  const { toggleTheme, theme, toast } = useUi()
  const perfiles = ORDER.map(r => ({ role: r, user: state.users.find(u => u.role === r && u.active) }))
  const first = perfiles.find(p => p.user)?.user
  return (
    <main className="login" data-theme="dark">
      <div className="login-art">
        <div className="login-mark" aria-hidden="true"><BrandMark /></div>
        <div className="copy">
          <div className="eyebrow" style={{ color: '#d6bd7c' }}>Pharma Dream · Panel de pedidos</div>
          <h1 className="display" style={{ marginTop: 12 }}>Un panel, <em>cada perfil</em> con lo suyo.</h1>
          <p>Dirección y administración trabajan hoy; ventas e inventario se activan cuando haya personal. Todos trabajan sobre los mismos pedidos, cada uno con la vista y los permisos de su función.</p>
        </div>
      </div>
      <div className="login-panel">
        <div className="login-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="brand-mark" style={{ background: '#c2a14e' }}><span style={{ color: '#2f3a23', display: 'contents' }}><BrandMark /></span></div>
            <div><div className="display" style={{ fontSize: 20 }}>Pharma Dream</div><div className="faint" style={{ fontSize: 12, color: '#868874' }}>Acceso del equipo</div></div>
            <button className="icon-btn" style={{ marginLeft: 'auto', color: '#b9bba8' }} onClick={e => toggleTheme(e)} aria-label="Cambiar tema">{theme === 'dark' ? <Sun /> : <Moon />}</button>
          </div>
          <h2 className="display">Ingresa al panel</h2>
          <button className="btn btn-lg btn-google" onClick={() => { login(first!.id); toast({ tone: 'info', title: 'Sesión de demostración', body: 'En producción esto usa Firebase Auth con Google.' }) }}>
            <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.5l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" /><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2 1.4-4.7 2.2-8.5 2.2-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" /></svg>
            Continuar con Google
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: '#868874', fontSize: 12 }}><i style={{ flex: 1, height: 1, background: 'rgba(241,236,224,.14)' }} />elige un perfil (demostración)<i style={{ flex: 1, height: 1, background: 'rgba(241,236,224,.14)' }} /></div>
          <div style={{ display: 'grid', gap: 10 }}>
            {perfiles.map(({ role, user: u }) => u
              ? <button key={role} className="persona" onClick={() => login(u.id)}><span className="avatar">{ICON[role]}</span><span style={{ flex: 1 }}><b>{ROLE_LABEL[role]} · {u.name}</b><small>{BLURB[role]}</small></span></button>
              : <button key={role} className="persona" disabled aria-disabled="true" style={{ opacity: .55, cursor: 'not-allowed' }}><span className="avatar">{ICON[role]}</span><span style={{ flex: 1 }}><b>{ROLE_LABEL[role]} · Sin personal asignado</b><small>Se activa cuando el CEO asigne a una persona.</small></span></button>)}
          </div>
          <p style={{ color: '#868874', fontSize: 12, display: 'flex', gap: 8, alignItems: 'flex-start' }}><ShieldCheck size={16} style={{ flex: 'none', marginTop: 1 }} />Prototipo navegable con datos ficticios. No hay conexión a Firebase ni se envían mensajes reales.</p>
        </div>
      </div>
      <div className="grain" aria-hidden="true" />
    </main>
  )
}
