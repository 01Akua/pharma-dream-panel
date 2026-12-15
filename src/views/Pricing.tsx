import { useState } from 'react'
import { Check, Lock, Save, Send, Trash2, X } from 'lucide-react'
import { Empty, PageHead } from '../components/kit'
import { dateTime, money } from '../lib/format'
import { can, promoActive } from '../lib/perms'
import type { PriceRequest, Product, Promo } from '../lib/types'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const fmtDay = (s: string) => new Date(s + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })
const REQ_TONE = { pendiente: 't-warn', aprobada: 't-ok', rechazada: 't-bad' } as const
const REQ_LABEL = { pendiente: 'Pendiente de aprobación', aprobada: 'Aprobada', rechazada: 'Rechazada' } as const

export function Pricing() {
  const { user } = useStore()
  if (!user || !can(user.role, 'prices') || !(can(user.role, 'promo.set') || can(user.role, 'price.request'))) return <div className="page"><div className="card"><Empty icon={<Lock />} title="Sin acceso" body="Precios y promoción es para la Dirección y Administración." /></div></div>
  return (
    <div className="page">
      <PageHead title="Precios y promoción" sub={user.role === 'ceo' ? 'Aprueba los cambios de precio que propone Administración y configura la promoción del mes. No hay descuentos libres.' : 'Propón cambios de precio para que la Dirección los apruebe. La promoción del mes la define la Dirección.'} />
      <PromoCard />
      <Requests />
      <PriceTable />
    </div>
  )
}

function PromoCard() {
  const { user, state, setPromo } = useStore(); const { toast, confirm } = useUi()
  const edit = can(user!.role, 'promo.set')
  const cur = state.promo
  const today = new Date(), monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0)
  const [name, setName] = useState(cur?.name ?? 'Promoción del mes'), [pct, setPct] = useState(String(cur?.pct ?? 10))
  const [all, setAll] = useState(cur ? cur.productIds === 'all' : true), [ids, setIds] = useState<string[]>(cur && cur.productIds !== 'all' ? cur.productIds : [])
  const [from, setFrom] = useState(cur?.from ?? ymd(today)), [to, setTo] = useState(cur?.to ?? ymd(monthEnd)), [err, setErr] = useState('')
  const active = promoActive(cur)
  const toggle = (id: string) => setIds(v => (v.includes(id) ? v.filter(x => x !== id) : [...v, id]))
  const save = () => {
    const promo: Promo = { name: name.trim() || 'Promoción del mes', pct: Number(pct), productIds: all ? 'all' : ids, from, to }
    const r = setPromo(promo)
    if (!r.ok) { setErr(r.reason); return }
    setErr(''); toast({ tone: 'ok', title: 'Promoción guardada', body: `${promo.pct} % del ${fmtDay(from)} al ${fmtDay(to)}. Se aplica sola a los pedidos nuevos.` })
  }
  const remove = async () => { if (!(await confirm({ title: '¿Quitar la promoción?', body: 'Los pedidos nuevos dejarán de tener descuento.', confirmLabel: 'Quitar promoción', tone: 'danger' }))) return; const r = setPromo(null); toast(r.ok ? { tone: 'ok', title: 'Promoción retirada' } : { tone: 'error', title: 'No se pudo', body: r.reason }) }

  return (
    <section className="card" aria-labelledby="promo-t">
      <div className="card-head"><div><h2 id="promo-t">Promoción del mes</h2><div className="sub">Se aplica automáticamente a los pedidos nuevos como una línea de descuento.</div></div>
        <span className={`badge right ${active ? 't-ok' : 't-warn'}`}>{cur ? (active ? 'Vigente' : 'Fuera de fechas') : 'Sin promoción'}</span></div>
      <div className="card-pad">
        {!edit ? (
          cur ? <dl className="kv"><dt>Nombre</dt><dd>{cur.name}</dd><dt>Descuento</dt><dd><b>{cur.pct} %</b></dd><dt>Productos</dt><dd>{cur.productIds === 'all' ? 'Todos los productos' : cur.productIds.map(id => state.products.find(p => p.id === id)?.name).filter(Boolean).join(', ')}</dd><dt>Vigencia</dt><dd>{fmtDay(cur.from)} al {fmtDay(cur.to)}</dd></dl>
            : <p className="muted">No hay promoción configurada.</p>
        ) : (<>
          <div className="formgrid">
            <label className="field"><span>Nombre</span><input className="input" value={name} onChange={e => setName(e.target.value)} /></label>
            <label className="field"><span>Porcentaje de descuento</span><input className="input num-input" inputMode="numeric" value={pct} onChange={e => setPct(e.target.value.replace(/\D/g, ''))} aria-label="Porcentaje de descuento" /></label>
            <label className="field"><span>Desde</span><input className="input" type="date" value={from} onChange={e => setFrom(e.target.value)} aria-label="Vigente desde" /></label>
            <label className="field"><span>Hasta</span><input className="input" type="date" value={to} onChange={e => setTo(e.target.value)} aria-label="Vigente hasta" /></label>
            <div className="field full"><span>Productos</span>
              <label style={{ display: 'flex', gap: 10, alignItems: 'center' }}><input type="checkbox" className="cb" checked={all} onChange={e => setAll(e.target.checked)} />Todos los productos</label>
              {!all && <div className="chips" role="group" aria-label="Productos en promoción" style={{ marginTop: 8 }}>{state.products.map(p => <button key={p.id} className="chip" aria-pressed={ids.includes(p.id)} onClick={() => toggle(p.id)}>{p.name}</button>)}</div>}
            </div>
          </div>
          {err && <p className="badge t-bad plain" role="alert" style={{ height: 'auto', padding: '10px 14px', borderRadius: 12, marginTop: 14, whiteSpace: 'normal' }}>{err}</p>}
          <div style={{ display: 'flex', gap: 10, marginTop: 16, flexWrap: 'wrap' }}><button className="btn btn-primary" onClick={save}><Save />Guardar promoción</button>{cur && <button className="btn btn-danger" onClick={remove}><Trash2 />Quitar promoción</button>}</div>
        </>)}
      </div>
    </section>
  )
}

function Requests() {
  const { user, state, approvePriceChange, rejectPriceChange } = useStore(); const { toast, confirm } = useUi()
  const ceo = can(user!.role, 'price.approve')
  const name = (r: PriceRequest) => state.products.find(p => p.id === r.productId)?.name ?? r.productId
  const pending = state.priceRequests.filter(r => r.status === 'pendiente'), done = state.priceRequests.filter(r => r.status !== 'pendiente')
  const approve = (r: PriceRequest) => { const x = approvePriceChange(r.id); toast(x.ok ? { tone: 'ok', title: 'Precio aprobado', body: `${name(r)}: ${money(r.toPrice)}` } : { tone: 'error', title: 'No se pudo aprobar', body: x.reason }) }
  const reject = async (r: PriceRequest) => { if (!(await confirm({ title: '¿Rechazar la solicitud?', body: `${name(r)}: ${money(r.fromPrice)} → ${money(r.toPrice)}`, confirmLabel: 'Rechazar', tone: 'danger' }))) return; const x = rejectPriceChange(r.id); toast(x.ok ? { tone: 'ok', title: 'Solicitud rechazada' } : { tone: 'error', title: 'No se pudo', body: x.reason }) }
  return (
    <section className="card" aria-labelledby="req-t">
      <div className="card-head"><div><h2 id="req-t">Solicitudes de cambio de precio</h2><div className="sub">{pending.length} pendiente{pending.length === 1 ? '' : 's'}{ceo ? ' de tu aprobación' : ' de aprobación de la Dirección'}</div></div></div>
      <div className="list" style={{ marginTop: 10 }}>
        {state.priceRequests.length === 0 ? <Empty title="Sin solicitudes" body="Cuando Administración proponga un precio nuevo aparecerá aquí." /> : [...pending, ...done].slice(0, 12).map(r => (
          <div className="list-row" key={r.id}>
            <div className="grow"><b>{name(r)}</b><small>{money(r.fromPrice)} → <b>{money(r.toPrice)}</b> · {r.requestedBy} · {dateTime(r.at)}{r.note ? ` · «${r.note}»` : ''}{r.decidedBy ? ` · ${r.status === 'aprobada' ? 'aprobó' : 'rechazó'} ${r.decidedBy}` : ''}</small></div>
            {r.status === 'pendiente' && ceo ? <div style={{ display: 'flex', gap: 8 }}><button className="btn btn-sm btn-primary" onClick={() => approve(r)} aria-label={`Aprobar precio de ${name(r)}`}><Check />Aprobar</button><button className="btn btn-sm btn-danger" onClick={() => reject(r)} aria-label={`Rechazar precio de ${name(r)}`}><X />Rechazar</button></div> : <span className={`badge ${REQ_TONE[r.status]}`}>{REQ_LABEL[r.status]}</span>}
          </div>))}
      </div>
    </section>
  )
}

function PriceRow({ p }: { p: Product }) {
  const { user, state, updateProduct, requestPriceChange } = useStore(); const { toast } = useUi()
  const role = user!.role, direct = can(role, 'products.price'), request = can(role, 'price.request'), margins = can(role, 'margins')
  const [val, setVal] = useState(String(p.price)), [note, setNote] = useState('')
  const pend = state.priceRequests.find(r => r.productId === p.id && r.status === 'pendiente')
  const changed = Number(val) > 0 && Number(val) !== p.price
  const mg = p.price ? ((p.price - p.cost) / p.price) * 100 : 0
  const act = () => {
    const r = direct ? updateProduct(p.id, { price: Number(val) }) : requestPriceChange(p.id, Number(val), note)
    if (r.ok) { toast({ tone: 'ok', title: direct ? 'Precio actualizado' : 'Solicitud enviada a la Dirección', body: `${p.name}: ${money(Number(val))}` }); setNote(''); if (!direct) setVal(String(p.price)) }
    else toast({ tone: 'error', title: 'No se pudo', body: r.reason })
  }
  return (
    <tr>
      <td><b style={{ fontWeight: 600 }}>{p.name}</b><div className="faint" style={{ fontSize: 12 }}>{p.sku}</div></td>
      <td className="num">{money(p.price)}</td>
      {margins && <td className="num hide-sm">{mg.toFixed(1).replace('.', ',')} %</td>}
      <td style={{ minWidth: 150 }}><input className="input num-input" inputMode="numeric" value={val} onChange={e => setVal(e.target.value.replace(/\D/g, ''))} aria-label={`Nuevo precio de ${p.name}`} disabled={!!pend} /></td>
      {request && <td className="hide-sm"><input className="input" value={note} onChange={e => setNote(e.target.value)} placeholder="Motivo (opcional)" aria-label={`Motivo del cambio de ${p.name}`} disabled={!!pend} style={{ minWidth: 160 }} /></td>}
      <td>{pend ? <span className="badge t-warn plain">Solicitud pendiente</span> : <button className="btn btn-sm" disabled={!changed} onClick={act} aria-label={`${direct ? 'Cambiar' : 'Solicitar cambio de'} precio de ${p.name}`}>{direct ? <><Save />Cambiar</> : <><Send />Solicitar</>}</button>}</td>
    </tr>
  )
}

function PriceTable() {
  const { user, state } = useStore()
  const margins = can(user!.role, 'margins'), request = can(user!.role, 'price.request')
  return (
    <section className="card" aria-labelledby="pr-t" style={{ overflow: 'hidden' }}>
      <div className="card-head"><div><h2 id="pr-t">Precios de venta</h2><div className="sub">{request ? 'Escribe el precio nuevo y envía la solicitud.' : 'Como Dirección cambias el precio directamente; queda en la auditoría.'}{margins ? ' El margen es bruto sobre el costo cargado por Administración.' : ''}</div></div></div>
      <div className="table-wrap" style={{ display: 'block', marginTop: 12 }}><table className="t" aria-label="Precios de venta">
        <thead><tr><th>Producto</th><th className="num">Precio actual</th>{margins && <th className="num hide-sm">Margen</th>}<th>Precio nuevo</th>{request && <th className="hide-sm">Motivo</th>}<th><span className="sr-only">Acción</span></th></tr></thead>
        <tbody>{state.products.map(p => <PriceRow key={p.id} p={p} />)}</tbody>
      </table></div>
    </section>
  )
}
