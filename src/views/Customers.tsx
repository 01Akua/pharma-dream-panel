import { useMemo, useState } from 'react'
import { ChevronDown, Download, Lock, MessageCircle, Search, SearchX } from 'lucide-react'
import { Avatar, Empty, PageHead } from '../components/kit'
import { useExporter } from '../components/exporter'
import { dateShort, money, relTime } from '../lib/format'
import { can } from '../lib/perms'
import { customersCsv, customersFromOrders, repurchaseDue, repurchaseRate30 } from '../lib/stats'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'

export function Customers() {
  const { user, state } = useStore(); const { openOrder } = useUi()
  const exporter = useExporter()
  const [q, setQ] = useState(''), [open, setOpen] = useState<string | null>(null), [onlyDue, setOnlyDue] = useState(false)
  const list = useMemo(() => customersFromOrders(state.orders), [state.orders])
  const due = useMemo(() => repurchaseDue(list), [list])
  const dueKeys = useMemo(() => new Set(due.map(d => d.key)), [due])
  if (!user || !can(user.role, 'customers.view')) return <div className="page"><div className="card"><Empty icon={<Lock />} title="Sin acceso" body="Los clientes los ven la Dirección, Administración y Ventas." /></div></div>
  const rows = list.filter(c => (!onlyDue || dueKeys.has(c.key)) && (!q.trim() || `${c.name} ${c.email} ${c.city} ${c.phone}`.toLowerCase().includes(q.trim().toLowerCase())))
  const rate = repurchaseRate30(list)
  const wa = (phone: string, name: string) => `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(`Hola ${name.split(' ')[0]}, ¡gracias por tu compra en Pharma Dream! Ya pasó un mes: ¿quieres reponer tus productos?`)}`
  const doExport = () => { const { headers, rows: data } = customersCsv(list); exporter('clientes', `clientes-${new Date().toISOString().slice(0, 10)}.csv`, headers, data, 'Base de clientes exportada') }

  return (
    <div className="page">
      <PageHead title="Clientes" sub={<><b>{list.length}</b> clientes · <b>{due.length}</b> para recordar recompra · recompra en 30 días: <b>{rate.toFixed(0)} %</b></>}>
        {can(user.role, 'customers.export') && <button className="btn" onClick={doExport}><Download />Exportar clientes</button>}
      </PageHead>
      <section className="card" aria-labelledby="rc-t">
        <div className="card-head"><div><h2 id="rc-t">Recordatorio de recompra</h2><div className="sub">Compraron hace 30 días o más y no han vuelto. Escríbeles por WhatsApp.</div></div></div>
        <div className="list" style={{ marginTop: 10 }}>
          {due.length === 0 ? <Empty title="Sin recordatorios por ahora" /> : due.slice(0, 6).map(c => (
            <div className="list-row" key={c.key}><Avatar name={c.name} /><div className="grow"><b>{c.name}</b><small>{c.city} · última compra hace {c.daysSince} días · {c.orders} compra{c.orders === 1 ? '' : 's'}</small></div>
              <a className="btn btn-sm" href={wa(c.phone, c.name)} target="_blank" rel="noreferrer"><MessageCircle />Recordar</a></div>))}
        </div>
      </section>
      <div className="toolbar">
        <div className="input-wrap" style={{ flex: '1 1 260px', maxWidth: 380 }}><Search /><input className="input" placeholder="Buscar por nombre, correo, ciudad o teléfono" value={q} onChange={e => setQ(e.target.value)} aria-label="Buscar clientes" /></div>
        <div className="chips"><button className="chip" aria-pressed={onlyDue} onClick={() => setOnlyDue(v => !v)}>Para recompra<span className="count">{due.length}</span></button></div>
      </div>
      <div className="card" style={{ overflow: 'hidden' }}>
        {rows.length === 0 ? <Empty icon={<SearchX />} title="Sin clientes con esos filtros" /> : rows.slice(0, 40).map(c => (
          <div key={c.key}>
            <button className="list-row" aria-expanded={open === c.key} onClick={() => setOpen(open === c.key ? null : c.key)}>
              <Avatar name={c.name} /><div className="grow"><b>{c.name}</b><small>{c.city} · {c.email}</small></div>
              <div style={{ textAlign: 'right' }}><b className="tnum">{money(c.total)}</b><small>{c.orders} compra{c.orders === 1 ? '' : 's'} · última {relTime(c.lastPurchase)}</small></div>
              {dueKeys.has(c.key) && <span className="badge t-warn plain">Recompra</span>}<ChevronDown size={16} style={{ transform: open === c.key ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }} />
            </button>
            {open === c.key && <div className="cust-hist" aria-label={`Historial de ${c.name}`}>
              <div><span className="muted">Teléfono</span><span className="tnum">{c.phone}</span></div>
              {c.history.map(h => <div key={h.id}><button onClick={e => openOrder(h.id, e.currentTarget)} style={{ fontWeight: 600, textDecoration: 'underline' }}>PD-{h.number}</button><span className="muted">{dateShort(h.at)}</span><span className="tnum">{money(h.total)}</span></div>)}
            </div>}
          </div>))}
      </div>
    </div>
  )
}
