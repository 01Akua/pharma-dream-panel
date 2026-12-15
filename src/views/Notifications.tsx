import { useMemo, useState } from 'react'
import { LayoutDashboard, Mail, RefreshCw, Send, UserRound } from 'lucide-react'
import { Empty, PageHead, StatusBadge, Switch } from '../components/kit'
import { dateTime, money, relTime } from '../lib/format'
import { allowedNext, STATUS_LABEL } from '../lib/perms'
import type { Channel, Notif, Order, Settings, Status } from '../lib/types'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'

const CH: Record<Channel, { label: string; icon: React.ReactNode }> = { telegram: { label: 'Telegram', icon: <Send /> }, gmail: { label: 'Gmail · administrador', icon: <Mail /> }, cliente: { label: 'Correo al cliente', icon: <UserRound /> }, panel: { label: 'Panel', icon: <LayoutDashboard /> } }
const KIND = { nuevo: 'Pedido nuevo', estado: 'Cambio de estado', stock: 'Stock bajo', resumen: 'Resumen diario', vencimiento: 'Vencimiento', retraso: 'Pedido retrasado', cancelacion: 'Cancelación', transportadora: 'Novedad de transportadora', rastreo: 'Rastreo al cliente', aprobacion: 'Aprobación' } as const

export function Notifications() {
  const [tab, setTab] = useState<'registro' | 'telegram' | 'ajustes'>('registro')
  return (
    <div className="page">
      <PageHead title="Notificaciones" sub="Telegram avisa al instante; Gmail deja el registro formal. Si un canal falla, el otro sigue funcionando.">
        <div className="seg" role="tablist" aria-label="Secciones">
          {([['registro', 'Registro'], ['telegram', 'Simulador'], ['ajustes', 'Ajustes']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
        </div>
      </PageHead>
      {tab === 'registro' && <Log />}{tab === 'telegram' && <Simulator />}{tab === 'ajustes' && <Prefs />}
    </div>
  )
}

function Log() {
  const { user, state, retryNotif } = useStore()
  const mine = useMemo(() => state.notifs.filter(n => n.to.includes(user!.role)), [state.notifs, user])
  const [ch, setCh] = useState<Channel | 'todos'>('todos'), [onlyFail, setOnlyFail] = useState(false), [n, setN] = useState(25)
  const failed = mine.filter(x => x.state === 'fallo').length
  const rows = mine.filter(x => (ch === 'todos' || x.channel === ch) && (!onlyFail || x.state === 'fallo'))
  const sent24 = mine.filter(x => Date.now() - +new Date(x.at) < 864e5).length
  return (
    <>
      <div className="grid g-3">
        <div className="card kpi"><div className="label">Enviadas · 24 h</div><div className="value tnum">{sent24}</div></div>
        <div className="card kpi"><div className="label">Fallidas pendientes</div><div className="value tnum" style={{ color: failed ? 'var(--bad)' : undefined }}>{failed}</div></div>
        <div className="card kpi"><div className="label">Reintento automático</div><div className="value" style={{ fontSize: 20 }}>3 intentos · 1 / 5 / 15 min</div></div>
      </div>
      <div className="chips">
        {(['todos', 'telegram', 'gmail', 'cliente', 'panel'] as const).map(c => <button key={c} className="chip" aria-pressed={ch === c} onClick={() => setCh(c)}>{c === 'todos' ? 'Todos los canales' : CH[c].label}</button>)}
        <button className="chip" aria-pressed={onlyFail} onClick={() => setOnlyFail(v => !v)}>Solo fallidas<span className="count">{failed}</span></button>
      </div>
      <div className="card" style={{ overflow: 'hidden' }}>
        {rows.length === 0 ? <Empty title="Sin notificaciones" body="Ajusta los filtros." /> : rows.slice(0, n).map((x: Notif) => (
          <div className="list-row" key={x.id}>
            <span className={`chan ${x.channel}`}>{CH[x.channel].icon}</span>
            <div className="grow"><b className="ellipsis" style={{ display: 'block', fontWeight: 600 }}>{x.detail}</b><small>{CH[x.channel].label} · {KIND[x.kind]} · {relTime(x.at)}{x.attempts > 1 ? ` · ${x.attempts} intentos` : ''}</small></div>
            <span className={`badge ${x.state === 'ok' ? 't-ok' : x.state === 'fallo' ? 't-bad' : 't-warn'}`}>{x.state === 'ok' ? 'Enviada' : x.state === 'fallo' ? 'Falló' : x.state === 'diferida' ? 'Aplazada' : 'Reintentando…'}</span>
            {x.state === 'fallo' && <button className="btn btn-sm" onClick={() => retryNotif(x.id)}><RefreshCw />Reintentar</button>}
            {x.state === 'reintento' && <RefreshCw size={16} style={{ animation: 'spin 1s linear infinite' }} />}
          </div>))}
        {rows.length > n && <div className="pager"><span className="sp" /><button className="btn btn-sm" onClick={() => setN(n + 25)}>Mostrar más</button></div>}
      </div>
    </>
  )
}

function tgText(o: Order) {
  const units = o.items.reduce((s, i) => s + i.qty, 0)
  return { title: `Nuevo pedido PD-${o.number}`, lines: [`👤 ${o.customer.name} · ${o.customer.city}`, `🧴 ${units} ${units === 1 ? 'producto' : 'productos'} · ${money(o.total)}`, `💳 ${o.payment} · ${o.paymentRef}`] }
}

function Simulator() {
  const { user, state, changeStatus } = useStore()
  const { toast, openOrder } = useUi()
  const role = user!.role
  const recent = useMemo(() => state.orders.filter(o => o.status !== 'cancelado' && o.status !== 'entregado').slice(0, 4).reverse(), [state.orders])
  const [log, setLog] = useState<{ id: number; text: string }[]>([])
  const [sel, setSel] = useState<string | null>(null)
  const order = state.orders.find(o => o.id === (sel ?? recent[recent.length - 1]?.id)) ?? recent[recent.length - 1]
  const press = (o: Order, to: Status) => {
    const r = changeStatus(o.id, to)
    setLog(l => [...l, { id: Date.now(), text: r.ok ? `✅ PD-${o.number} → ${STATUS_LABEL[to]} (por ${user!.name.split(' ')[0]})` : `⚠️ ${r.reason}` }])
    if (!r.ok) toast({ tone: 'warn', title: 'El bot no pudo hacerlo', body: r.reason })
  }
  const mailFor = (o: Order) => {
    const s = o.status
    return { subject: s === 'recibido' ? `Recibimos tu pedido PD-${o.number}` : s === 'preparacion' ? `Estamos preparando tu pedido PD-${o.number}` : s === 'enviado' ? `Tu pedido PD-${o.number} va en camino` : `Tu pedido PD-${o.number}`, body: s === 'enviado' ? `Lo despachamos con ${o.carrier ?? 'nuestro aliado'}${o.guide ? `, guía ${o.guide}` : ''}.` : s === 'preparacion' ? 'Nuestro equipo está empacando tus productos con cuidado.' : 'Gracias por elegir Pharma Dream. Te avisaremos en cada paso.' }
  }
  const mail = order ? mailFor(order) : null
  return (
    <div className="grid g-2" style={{ alignItems: 'start' }}>
      <section>
        <div className="sec-title">Telegram del equipo (simulación)</div>
        <div className="phone">
          <div className="phone-top"><span className="avatar">PD</span><div><b>Pharma Dream · Pedidos</b><div style={{ fontSize: 11, color: '#6c7f90' }}>bot · 3 miembros</div></div></div>
          <div className="chat" aria-live="polite">
            {recent.length === 0 && <div className="msg">Sin pedidos activos. Usa «Simular pedido nuevo» en el Resumen.</div>}
            {recent.map(o => { const t = tgText(o), next = (['preparacion', 'enviado', 'entregado'] as Status[]).filter(s => allowedNext(role, o.status).includes(s)); return (
              <div className="msg" key={o.id} onClick={() => setSel(o.id)} style={{ cursor: 'pointer', outline: order?.id === o.id ? '1px solid #3d8cc8' : 'none' }}>
                <b>🆕 {t.title}</b><br />{t.lines.map(l => <div key={l}>{l}</div>)}<div style={{ marginTop: 4 }}>Estado: <b>{STATUS_LABEL[o.status]}</b></div>
                <div className="inline-kb">
                  {(['preparacion', 'enviado'] as Status[]).map(s => <button key={s} disabled={!next.includes(s)} onClick={e => { e.stopPropagation(); press(o, s) }}>{s === 'preparacion' ? '📦 En preparación' : '🚚 Enviado'}</button>)}
                  <button disabled={!next.includes('entregado')} onClick={e => { e.stopPropagation(); press(o, 'entregado') }}>✅ Entregado</button>
                  <button onClick={e => { e.stopPropagation(); openOrder(o.id) }}>🔎 Ver en el panel</button>
                </div><small>{relTime(o.createdAt)}</small>
              </div>) })}
            {log.map(m => <div className="msg" key={m.id} style={{ background: '#1f3347' }}>{m.text}<small>ahora</small></div>)}
          </div>
        </div>
        <p className="faint" style={{ fontSize: 12.5, marginTop: 12, textAlign: 'center' }}>Los botones cambian el estado de verdad (con las mismas reglas por rol). Pasar a preparación exige transportadora y marcar «Enviado» exige guía (hazlo desde el pedido).</p>
      </section>
      <section>
        <div className="sec-title">Correo al cliente {order && <>· <span className="display" style={{ textTransform: 'none', letterSpacing: 0, fontSize: 14 }}>PD-{order.number}</span></>}</div>
        {order && mail ? (
          <div className="mail">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span className="avatar" style={{ background: '#2f3a23', color: '#c2a14e', border: 0 }}>PD</span><div><b>Pharma Dream</b><div style={{ color: '#5b5d4f', fontSize: 12 }}>para {order.customer.email}</div></div><span style={{ marginLeft: 'auto' }}><StatusBadge status={order.status} /></span></div>
            <h3>{mail.subject}</h3>
            <p>Hola {order.customer.name.split(' ')[0]},</p><p>{mail.body}</p>
            <p style={{ color: '#5b5d4f' }}>{order.items.length} {order.items.length === 1 ? 'producto' : 'productos'} · {money(order.total)} · {dateTime(order.createdAt)}</p>
            <a className="btn-mail" href="#/notificaciones" onClick={e => e.preventDefault()}>Ver mi pedido</a>
          </div>) : <Empty title="Selecciona un pedido" />}
      </section>
    </div>
  )
}

function Prefs() {
  const { state, setSettings } = useStore()
  const rows: [keyof Settings, string, string][] = [
    ['telegram', 'Telegram del equipo', 'Aviso inmediato de cada compra, con botones para cambiar el estado.'],
    ['gmailAdmin', 'Gmail al administrador', 'Registro formal, archivado y buscable de cada pedido.'],
    ['emailCliente', 'Correo automático al cliente', 'Confirmación, envío con guía y entrega.'],
    ['stockAlerts', 'Alertas de inventario bajo', 'Telegram y correo cuando un producto baja de su mínimo.'],
    ['dailySummary', 'Resumen diario al CEO', 'Ventas, pedidos pendientes y stock crítico por Telegram a las 7:00 p. m.'],
    ['live', 'Simulación de pedidos en vivo (demo)', 'Llega un pedido ficticio cada ~40 s para ver el flujo completo.'],
    ['cod', 'Contraentrega (fase 2)', 'Apagado: por ahora todos los pedidos se pagan antes del envío.'],
    ['goals', 'Metas de venta (para más adelante)', 'Apagado: se activará cuando el cliente defina las metas.'],
  ]
  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      <div className="setrow"><div className="grow"><b>Reglas de aviso</b><small>CEO (Telegram): resumen diario 7:00 p. m., cancelaciones, stock bajo, productos por vencer y pedidos retrasados; sin avisos de pedidos nuevos. Administración (panel y Telegram, 8:00 a. m.–7:00 p. m.): pedidos nuevos, stock bajo y novedades de la transportadora. Ventas e Inventario: solo en el panel, cuando haya personal.</small></div></div>
      {rows.map(([k, t, d]) => <div className="setrow" key={k}><div className="grow"><b>{t}</b><small>{d}</small></div><Switch checked={state.settings[k]} onChange={v => setSettings({ [k]: v })} label={t} /></div>)}
    </div>
  )
}
