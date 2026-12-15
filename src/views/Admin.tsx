import { useMemo, useState } from 'react'
import { Check, Lock, Plus, RotateCcw, Search, UserPlus } from 'lucide-react'
import { Avatar, Empty, PageHead } from '../components/kit'
import { dateTime, relTime } from '../lib/format'
import { can, ROLE_LABEL } from '../lib/perms'
import type { Role } from '../lib/types'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'

/* ---------- Auditoría ---------- */
export function Audit() {
  const { user, state } = useStore()
  const [q, setQ] = useState(''), [who, setWho] = useState('todos'), [n, setN] = useState(30)
  const people = useMemo(() => ['todos', ...new Set(state.audit.map(a => a.userName))], [state.audit])
  if (!can(user!.role, 'audit')) return <div className="page"><div className="card"><Empty icon={<Lock />} title="Sin acceso" /></div></div>
  const ql = q.trim().toLowerCase()
  const rows = state.audit.filter(a => (who === 'todos' || a.userName === who) && (!ql || `${a.action} ${a.target} ${a.detail} ${a.userName}`.toLowerCase().includes(ql)))
  return (
    <div className="page">
      <PageHead title="Auditoría" sub={`Quién cambió qué y cuándo · ${state.audit.length} registros${user!.role === 'admin' ? ' · solo lectura' : ''}`} />
      <div className="toolbar">
        <div className="input-wrap" style={{ flex: '1 1 240px', maxWidth: 360 }}><Search /><input className="input" placeholder="Buscar acción, pedido o persona" value={q} onChange={e => setQ(e.target.value)} aria-label="Buscar en la auditoría" /></div>
        <select className="select" style={{ width: 200 }} value={who} onChange={e => setWho(e.target.value)} aria-label="Filtrar por persona">{people.map(p => <option key={p} value={p}>{p === 'todos' ? 'Todas las personas' : p}</option>)}</select>
      </div>
      <div className="card" style={{ overflow: 'hidden' }}>
        {rows.length === 0 ? <Empty title="Sin registros" /> : (
          <div className="table-wrap"><table className="t"><thead><tr><th>Cuándo</th><th>Quién</th><th>Acción</th><th>Sobre</th><th>Detalle</th></tr></thead>
            <tbody>{rows.slice(0, n).map(a => (
              <tr key={a.id} style={{ cursor: 'default' }}>
                <td className="muted" title={dateTime(a.at)}>{relTime(a.at)}</td>
                <td><div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><Avatar small name={a.userName} />{a.userName}</div></td>
                <td><span className="badge plain" style={{ ['--c' as string]: a.action.includes('Cancel') || a.action.includes('Desactiv') ? 'var(--bad)' : 'var(--olive)' }}>{a.action}</span></td>
                <td className="tnum" style={{ fontWeight: 600 }}>{a.target}</td><td className="muted">{a.detail}</td>
              </tr>))}</tbody></table></div>)}
        {rows.length > n && <div className="pager"><span className="sp" /><button className="btn btn-sm" onClick={() => setN(n + 30)}>Mostrar más</button></div>}
      </div>
    </div>
  )
}

/* ---------- Usuarios y roles ---------- */
// Columnas: CEO · Ventas · Inventario · Administración
const MATRIX: [string, boolean, boolean, boolean, boolean][] = [
  ['Ver todos los pedidos', true, true, false, true], ['Crear pedido a mano', true, true, false, true], ['Confirmar y cancelar pedidos nuevos', true, true, false, true],
  ['Elegir transportadora y registrar guía', true, false, true, true], ['Marcar entregas, fallidas, devoluciones y cambios', true, false, false, true], ['Cancelar un pedido ya enviado', true, false, false, false],
  ['Recibir mercancía e importar inventario', true, false, true, true], ['Ajustar stock (merma con motivo)', true, false, false, true], ['Cambiar stock mínimo', true, false, false, true],
  ['Proponer cambio de precio', false, false, false, true], ['Aprobar precios y cambiar precio directo', true, false, false, false], ['Configurar la promoción del mes', true, false, false, false],
  ['Cargar y ver costos', false, false, false, true], ['Ver margen bruto', true, false, false, true], ['Reportes y Siigo', true, true, false, true],
  ['Exportar base de clientes', true, false, false, false], ['Ver auditoría', true, false, false, true], ['Gestionar usuarios y roles', true, false, false, false],
]

export function Users() {
  const { user, state, setUserRole, toggleUser, inviteUser, resetDemo } = useStore()
  const { toast, confirm } = useUi()
  const [email, setEmail] = useState(''), [role, setRole] = useState<Role>('ventas')
  if (!can(user!.role, 'users')) return <div className="page"><div className="card"><Empty icon={<Lock />} title="Solo para el CEO" body="La gestión de usuarios y roles está limitada al CEO." /></div></div>
  const invite = () => { const r = inviteUser(email.trim(), role); if (r.ok) { toast({ tone: 'ok', title: 'Invitación registrada', body: `${email} podrá entrar con su cuenta de Google.` }); setEmail('') } else toast({ tone: 'error', title: 'No se pudo invitar', body: r.reason }) }
  const flip = async (id: string, active: boolean, name: string) => {
    if (active && !(await confirm({ title: `¿Desactivar a ${name}?`, body: 'Perderá el acceso de inmediato. Podrás reactivarlo cuando quieras.', confirmLabel: 'Desactivar', tone: 'danger' }))) return
    const r = toggleUser(id); if (!r.ok) toast({ tone: 'error', title: 'No se pudo', body: r.reason })
  }
  return (
    <div className="page">
      <PageHead title="Usuarios y roles" sub="Solo entran las cuentas de Google autorizadas aquí.">
        <button className="btn btn-danger" onClick={async () => { if (await confirm({ title: '¿Restablecer los datos de demostración?', body: 'Se regenerarán pedidos, productos, notificaciones y auditoría ficticios. No afecta nada real.', confirmLabel: 'Restablecer', tone: 'danger' })) resetDemo() }}><RotateCcw />Restablecer demo</button>
      </PageHead>
      <div className="grid g-21">
        <section className="card" style={{ overflow: 'hidden' }}>
          <div className="card-head"><h2>Equipo</h2><span className="sub right">{state.users.filter(u => u.active).length} activos</span></div>
          <div className="list" style={{ marginTop: 12 }}>
            {state.users.map(u => (
              <div className="list-row" key={u.id} style={{ opacity: u.active ? 1 : .6, flexWrap: 'wrap' }}>
                <Avatar name={u.vacant ? 'Sin personal' : u.name} /><div className="grow"><b>{u.vacant ? `${ROLE_LABEL[u.role]} · Sin personal asignado` : u.name}{u.id === user!.id && <span className="badge t-info plain" style={{ marginLeft: 8, height: 20 }}>Tú</span>}</b><small>{u.email}{u.pending ? ' (por crear)' : ''} · {u.vacant ? 'perfil vacante' : u.active ? `visto ${relTime(u.lastSeen)}` : 'desactivado'}</small></div>
                <select className="select" style={{ width: 168 }} value={u.role} disabled={u.id === user!.id || !!u.vacant} aria-label={`Rol de ${u.name}`} onChange={e => { const r = setUserRole(u.id, e.target.value as Role); toast(r.ok ? { tone: 'ok', title: 'Rol actualizado' } : { tone: 'error', title: 'No se pudo', body: r.reason }) }}>
                  {(Object.keys(ROLE_LABEL) as Role[]).map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select>
                <button className="btn btn-sm" disabled={u.id === user!.id || !!u.vacant} onClick={() => flip(u.id, u.active, u.name)}>{u.active ? 'Desactivar' : 'Activar'}</button>
              </div>))}
          </div>
          <div style={{ padding: 20, borderTop: '1px solid var(--line)', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <label className="field" style={{ flex: '1 1 220px' }}><span>Invitar con correo de Google</span><input className="input" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="nombre@gmail.com" onKeyDown={e => e.key === 'Enter' && invite()} /></label>
            <label className="field" style={{ width: 168 }}><span>Rol</span><select className="select" value={role} onChange={e => setRole(e.target.value as Role)}>{(Object.keys(ROLE_LABEL) as Role[]).map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></label>
            <button className="btn btn-primary" onClick={invite}><UserPlus />Invitar</button>
          </div>
        </section>
        <section className="card" style={{ overflow: 'hidden', alignSelf: 'start' }}>
          <div className="card-head"><h2>Permisos por rol</h2></div>
          <div className="table-wrap" style={{ marginTop: 10 }}><table className="t" style={{ minWidth: 0 }}><thead><tr><th>Acción</th><th>CEO</th><th>Vent.</th><th>Inv.</th><th>Adm.</th></tr></thead>
            <tbody>{MATRIX.map(([a, ...v]) => <tr key={a} style={{ cursor: 'default' }}><td>{a}</td>{v.map((x, i) => <td key={i}>{x ? <Check size={16} style={{ color: 'var(--ok)' }} /> : <span className="faint">—</span>}</td>)}</tr>)}</tbody></table></div>
          <p className="faint" style={{ padding: '4px 20px 18px', fontSize: 12.5 }}><Plus size={12} style={{ verticalAlign: -2 }} /> En producción estas reglas se aplican en Firestore, no solo en la interfaz.</p>
        </section>
      </div>
    </div>
  )
}
