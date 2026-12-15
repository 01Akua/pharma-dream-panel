import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download, ListChecks, Plus, Search, SearchX, Tag, X } from 'lucide-react'
import { NewOrderDrawer } from '../components/NewOrderDrawer'
import { printJob } from '../components/PrintSheet'
import { useExporter } from '../components/exporter'
import { ordersCsv } from '../lib/stats'
import { dateTime, money, relTime } from '../lib/format'
import { allowedNext, can, isDelayed, STATUS_LABEL, STATUS_ORDER, visibleOrders } from '../lib/perms'
import type { Order, Status } from '../lib/types'
import { Empty, PageHead, StatusBadge } from '../components/kit'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'

type SortKey = 'number' | 'customer' | 'total' | 'status' | 'createdAt'
const PER = 12
const PERIODS = [['todos', 'Todo'], ['hoy', 'Hoy'], ['7d', '7 días'], ['30d', '30 días']] as const
const ORDER_RANK = Object.fromEntries(STATUS_ORDER.map((s, i) => [s, i])) as Record<Status, number>

export function Orders() {
  const { user, state, changeStatus } = useStore()
  const { openOrder, toast } = useUi()
  const exporter = useExporter()
  const [creating, setCreating] = useState(false)
  const role = user!.role, prices = can(role, 'prices')
  const base = useMemo(() => visibleOrders(role, user!.id, state.orders), [role, user, state.orders])
  const [q, setQ] = useState(''), [status, setStatus] = useState<Status | 'todos'>('todos'), [period, setPeriod] = useState<(typeof PERIODS)[number][0]>('todos')
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'createdAt', dir: -1 })
  const [page, setPage] = useState(1)
  const [sel, setSel] = useState<Set<string>>(new Set())

  const counts = useMemo(() => { const c: Record<string, number> = { todos: base.length }; for (const o of base) c[o.status] = (c[o.status] ?? 0) + 1; return c }, [base])
  const rows = useMemo(() => {
    const now = Date.now(), ql = q.trim().toLowerCase()
    const since = period === 'hoy' ? new Date().setHours(0, 0, 0, 0) : period === '7d' ? now - 7 * 864e5 : period === '30d' ? now - 30 * 864e5 : 0
    const f = base.filter(o => (status === 'todos' || o.status === status) && +new Date(o.createdAt) >= since
      && (!ql || `pd-${o.number} ${o.number} ${o.customer.name} ${o.customer.city} ${o.guide ?? ''} ${o.paymentRef} ${o.items.flatMap(i => i.lots ?? []).map(l => l.lotCode).join(' ')}`.toLowerCase().includes(ql)))
    const val = (o: Order) => sort.key === 'customer' ? o.customer.name : sort.key === 'number' ? o.number : sort.key === 'total' ? o.total : sort.key === 'status' ? ORDER_RANK[o.status] : +new Date(o.createdAt)
    return f.sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir })
  }, [base, q, status, period, sort])
  const pages = Math.max(1, Math.ceil(rows.length / PER)), cur = Math.min(page, pages)
  const view = rows.slice((cur - 1) * PER, cur * PER)
  const sortBy = (key: SortKey) => setSort(s => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: key === 'customer' ? 1 : -1 }))
  const SortIcon = ({ k }: { k: SortKey }) => (sort.key === k ? (sort.dir === 1 ? <ArrowUp size={13} /> : <ArrowDown size={13} />) : <ArrowUpDown size={13} style={{ opacity: .4 }} />)
  const th = (k: SortKey, label: string, cls?: string) => <th className={cls} aria-sort={sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}><button onClick={() => sortBy(k)}>{label}<SortIcon k={k} /></button></th>
  const allOnPage = view.length > 0 && view.every(o => sel.has(o.id))
  const toggleAll = () => setSel(s => { const n = new Set(s); view.forEach(o => (allOnPage ? n.delete(o.id) : n.add(o.id))); return n })
  const toggle = (id: string) => setSel(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const quickNext = (o: Order) => allowedNext(role, o.status).find(s => s === 'preparacion' || s === 'enviado' || s === 'entregado' || s === 'recibido')

  const exportCSV = (list: Order[], name: string) => {
    const { headers, rows: data } = ordersCsv(list, role, s => STATUS_LABEL[s])   // teléfono y dirección solo para el CEO
    exporter('pedidos', name, headers, data, 'CSV de pedidos exportado')
  }
  const statuses = (['todos', ...(can(role, 'orders.all') ? STATUS_ORDER : ['recibido', 'preparacion', 'enviado', 'entrega_fallida', 'devolucion_solicitada', 'devuelto'])] as (Status | 'todos')[])

  return (
    <div className="page">
      <PageHead title="Pedidos" sub={`${rows.length} de ${base.length} pedidos`}>
        {can(role, 'orders.create') && <button className="btn btn-primary" onClick={() => setCreating(true)}><Plus />Nuevo pedido</button>}
        {can(role, 'reports') && <button className="btn" onClick={() => exportCSV(rows, `pedidos-${new Date().toISOString().slice(0, 10)}.csv`)}><Download />Exportar CSV</button>}
      </PageHead>
      <div className="toolbar">
        <div className="input-wrap" style={{ flex: '1 1 260px', maxWidth: 380 }}><Search /><input className="input" placeholder="Buscar por # de pedido, cliente, ciudad, guía o lote" value={q} onChange={e => { setQ(e.target.value); setPage(1) }} aria-label="Buscar pedidos" /></div>
        <div className="seg" role="group" aria-label="Periodo">{PERIODS.map(([k, l]) => <button key={k} aria-pressed={period === k} onClick={() => { setPeriod(k); setPage(1) }}>{l}</button>)}</div>
      </div>
      <div className="chips" role="group" aria-label="Filtrar por estado">
        {statuses.map(s => <button key={s} className="chip" aria-pressed={status === s} onClick={() => { setStatus(s); setPage(1) }}>{s === 'todos' ? 'Todos' : STATUS_LABEL[s]}<span className="count">{counts[s] ?? 0}</span></button>)}
      </div>
      {sel.size > 0 && (
        <div className="bulkbar" role="region" aria-label="Acciones masivas">
          <b>{sel.size} seleccionados</b>
          <button className="btn btn-sm" onClick={() => printJob({ kind: 'pick', orderIds: [...sel] })}><ListChecks />Lista de alistamiento</button>
          <button className="btn btn-sm" onClick={() => printJob({ kind: 'label', orderIds: [...sel] })}><Tag />Rótulos de envío</button>
          {can(role, 'reports') && <button className="btn btn-sm" onClick={() => exportCSV(state.orders.filter(o => sel.has(o.id)), 'seleccion.csv')}><Download />Exportar selección</button>}
          <button className="btn btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setSel(new Set())}><X />Limpiar</button>
        </div>
      )}
      <div className="card" style={{ overflow: 'hidden' }}>
        {view.length === 0 ? <Empty icon={<SearchX />} title="No hay pedidos con esos filtros" body="Prueba con otro estado, periodo o término de búsqueda." /> : (<>
          <div className="order-cards">
            {view.map(o => (
              <button key={o.id} className="ocard" onClick={e => openOrder(o.id, e.currentTarget)} aria-label={`Abrir pedido PD-${o.number}`}>
                <div className="r1"><b data-vt-title className="display tnum" style={{ fontSize: 18 }}>PD-{o.number}</b><StatusBadge status={o.status} />{prices && <b className="tnum" style={{ marginLeft: 'auto' }}>{money(o.total)}</b>}</div>
                <div><b style={{ fontWeight: 600 }}>{o.customer.name}</b> <span className="muted">· {o.customer.city}</span></div>
                <div className="r2"><span>{relTime(o.createdAt)}</span>{o.carrier && <span>· {o.carrier}</span>}</div>
              </button>))}
          </div>
          <div className="table-wrap">
            <table className="t">
              <thead><tr>
                <th style={{ width: 44 }}><input type="checkbox" className="cb" checked={allOnPage} onChange={toggleAll} aria-label="Seleccionar todos en esta página" /></th>
                {th('number', 'Pedido')}{th('customer', 'Cliente')}<th className="hide-md">Productos</th>{prices && th('total', 'Total', 'num')}{prices && <th className="hide-lg">Pago</th>}{th('status', 'Estado')}{th('createdAt', 'Creado')}<th><span className="sr-only">Acciones</span></th>
              </tr></thead>
              <tbody>
                {view.map(o => { const nx = quickNext(o); return (
                  <tr key={o.id} aria-selected={sel.has(o.id)} onClick={e => openOrder(o.id, e.currentTarget)}>
                    <td onClick={e => e.stopPropagation()}><input type="checkbox" className="cb" checked={sel.has(o.id)} onChange={() => toggle(o.id)} aria-label={`Seleccionar PD-${o.number}`} /></td>
                    <td className="id"><button data-vt-title onClick={e => { e.stopPropagation(); openOrder(o.id, e.currentTarget) }} aria-label={`Abrir pedido PD-${o.number}`}>PD-{o.number}</button></td>
                    <td><b style={{ fontWeight: 600 }}>{o.customer.name}</b><div className="faint" style={{ fontSize: 12 }}>{o.customer.city}</div></td>
                    <td className="muted hide-md"><span className="cell-clip">{o.items.reduce((s, i) => s + i.qty, 0)} · {state.products.find(p => p.id === o.items[0]!.productId)?.name.split(' ').slice(0, 2).join(' ')}{o.items.length > 1 ? ` +${o.items.length - 1}` : ''}</span></td>
                    {prices && <td className="num">{money(o.total)}</td>}{prices && <td className="muted hide-lg">{o.payment}</td>}
                    <td><StatusBadge status={o.status} />{isDelayed(o) && <span className="badge t-warn plain" style={{ marginLeft: 6 }}>Retrasado</span>}</td>
                    <td className="muted" title={dateTime(o.createdAt)}>{relTime(o.createdAt)}</td>
                    <td onClick={e => e.stopPropagation()}><div className="row-actions">{nx && <button className="btn btn-sm" onClick={() => { const r = changeStatus(o.id, nx); toast(r.ok ? { tone: 'ok', title: `PD-${o.number} → ${STATUS_LABEL[nx]}` } : { tone: 'warn', title: 'Abre el pedido para completar', body: r.reason }); if (!r.ok) openOrder(o.id) }}>{nx === 'preparacion' ? 'Preparar' : nx === 'enviado' ? 'Enviar' : nx === 'entregado' ? 'Entregado' : nx === 'recibido' ? 'Conciliar' : STATUS_LABEL[nx]}</button>}</div></td>
                  </tr>) })}
              </tbody>
            </table>
          </div></>
        )}
        <div className="pager"><span>Página {cur} de {pages}</span><span className="sp" /><button className="btn btn-sm" disabled={cur <= 1} onClick={() => setPage(cur - 1)} aria-label="Página anterior"><ChevronLeft />Anterior</button><button className="btn btn-sm" disabled={cur >= pages} onClick={() => setPage(cur + 1)} aria-label="Página siguiente">Siguiente<ChevronRight /></button></div>
      </div>
      {creating && <NewOrderDrawer onClose={() => setCreating(false)} />}
    </div>
  )
}
