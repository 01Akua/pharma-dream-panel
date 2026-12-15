import { useMemo, useState } from 'react'
import { Plus, Save, Trash2 } from 'lucide-react'
import { money } from '../lib/format'
import { expiryStatus, PAYMENT_METHODS, promoActive, promoDiscount, shippingFor } from '../lib/perms'
import type { PaymentMethod, SaleChannel } from '../lib/types'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { Drawer } from './kit'

interface Line { productId: string; qty: string }

/** Pedido manual (WhatsApp o web): el descuento solo puede venir de la promoción vigente. */
export function NewOrderDrawer({ onClose }: { onClose: () => void }) {
  const { state, createManualOrder } = useStore()
  const { toast, openOrder } = useUi()
  const [c, setC] = useState({ name: '', phone: '', email: '', city: '', address: '' })
  const [lines, setLines] = useState<Line[]>([{ productId: state.products[0]!.id, qty: '1' }])
  const [payment, setPayment] = useState<PaymentMethod>('Transferencia')
  const [ref, setRef] = useState('')
  const [channel, setChannel] = useState<SaleChannel>('whatsapp')
  const [paid, setPaid] = useState(false)
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')

  const avail = useMemo(() => Object.fromEntries(state.products.map(p => [p.id, state.lots.filter(l => l.productId === p.id && expiryStatus(l).state !== 'vencido').reduce((s, l) => s + l.qtyLeft, 0)])), [state.products, state.lots])
  const items = lines.map(l => { const p = state.products.find(x => x.id === l.productId)!; return { productId: p.id, qty: Math.max(0, Math.floor(Number(l.qty) || 0)), price: p.price } }).filter(i => i.qty > 0)
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0)
  const discount = promoDiscount(items, state.promo)
  const shipping = items.length ? shippingFor(subtotal) : 0
  const total = subtotal - discount + shipping
  const upd = (i: number, patch: Partial<Line>) => setLines(ls => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)))
  const set = (k: keyof typeof c) => (e: React.ChangeEvent<HTMLInputElement>) => setC(v => ({ ...v, [k]: e.target.value }))

  const submit = () => {
    const r = createManualOrder({ customer: c, items: items.map(i => ({ productId: i.productId, qty: i.qty })), payment, paymentRef: ref, channel, paid, notes })
    if (!r.ok) { setError(r.reason); return }
    toast({ tone: 'ok', title: `Pedido PD-${r.order.number} creado`, body: paid ? 'Quedó «Recibido»: pago registrado.' : 'Quedó «Pendiente de pago».' })
    onClose(); openOrder(r.order.id)
  }

  return (
    <Drawer onClose={onClose} eyebrow="Pedido manual" title="Nuevo pedido"
      footer={<><button className="btn btn-primary btn-lg" style={{ flex: 1 }} onClick={submit}><Save />Crear pedido · {money(total)}</button></>}>
      <section>
        <div className="sec-title">Cliente</div>
        <div className="formgrid">
          <label className="field full"><span>Nombre completo</span><input className="input" value={c.name} onChange={set('name')} autoComplete="off" /></label>
          <label className="field"><span>Teléfono</span><input className="input" inputMode="tel" value={c.phone} onChange={set('phone')} placeholder="+57 300 000 0000" /></label>
          <label className="field"><span>Correo electrónico</span><input className="input" type="email" value={c.email} onChange={set('email')} /></label>
          <label className="field"><span>Ciudad</span><input className="input" value={c.city} onChange={set('city')} /></label>
          <label className="field"><span>Dirección de entrega</span><input className="input" value={c.address} onChange={set('address')} /></label>
        </div>
      </section>

      <section>
        <div className="sec-title">Productos</div>
        <div style={{ display: 'grid', gap: 12 }}>
          {lines.map((l, i) => (
            <div className="line-row" key={i}>
              <label className="field"><span>{i === 0 ? 'Producto (unidades disponibles)' : ' '}</span>
                <select className="select" value={l.productId} onChange={e => upd(i, { productId: e.target.value })} aria-label={`Producto ${i + 1}`}>
                  {state.products.map(p => <option key={p.id} value={p.id} disabled={avail[p.id] === 0}>{p.name} · {avail[p.id]} u. · {money(p.price)}</option>)}
                </select></label>
              <label className="field"><span>{i === 0 ? 'Cantidad' : ' '}</span><input className="input num-input" inputMode="numeric" value={l.qty} onChange={e => upd(i, { qty: e.target.value.replace(/\D/g, '') })} aria-label={`Cantidad ${i + 1}`} /></label>
              <button className="icon-btn bordered" onClick={() => setLines(ls => ls.filter((_, k) => k !== i))} disabled={lines.length === 1} aria-label={`Quitar línea ${i + 1}`}><Trash2 /></button>
            </div>))}
          <div><button className="btn btn-sm" onClick={() => setLines(ls => [...ls, { productId: state.products[0]!.id, qty: '1' }])}><Plus />Agregar producto</button></div>
        </div>
      </section>

      <section>
        <div className="sec-title">Canal y pago</div>
        <div className="formgrid">
          <div className="field full"><span>Canal de venta</span>
            <div className="seg" role="group" aria-label="Canal" style={{ justifySelf: 'start' }}><button aria-pressed={channel === 'whatsapp'} onClick={() => setChannel('whatsapp')}>WhatsApp</button><button aria-pressed={channel === 'web'} onClick={() => setChannel('web')}>Web</button></div></div>
          <label className="field"><span>Medio de pago</span><select className="select" value={payment} onChange={e => setPayment(e.target.value as PaymentMethod)}>{PAYMENT_METHODS.map(m => <option key={m}>{m}</option>)}</select></label>
          <label className="field"><span>Referencia del pago</span><input className="input" value={ref} onChange={e => setRef(e.target.value)} placeholder="Ej. TRF-1048823" /></label>
          <label className="full" style={{ display: 'flex', gap: 10, alignItems: 'center' }}><input type="checkbox" className="cb" checked={paid} onChange={e => setPaid(e.target.checked)} />El pago ya fue recibido (el pedido queda «Recibido»; si no, «Pendiente de pago»)</label>
          <label className="field full"><span>Notas internas (opcional)</span><textarea className="input" value={notes} onChange={e => setNotes(e.target.value)} /></label>
        </div>
      </section>

      <section>
        <div className="sec-title">Resumen</div>
        <div className="summary-box" aria-live="polite">
          <div><span className="muted">Subtotal</span><span className="tnum">{money(subtotal)}</span></div>
          {promoActive(state.promo) ? <div><span className="muted">Promoción «{state.promo.name}» · {state.promo.pct} %</span><span className="tnum">{discount > 0 ? `−${money(discount)}` : 'No aplica a estos productos'}</span></div> : <div><span className="muted">Promoción</span><span>Sin promoción vigente</span></div>}
          <div><span className="muted">Envío</span><span className="tnum">{shipping ? money(shipping) : 'Gratis'}</span></div>
          <div className="total"><span>Total (IVA incluido)</span><span className="tnum">{money(total)}</span></div>
        </div>
        <p className="hint" style={{ marginTop: 10 }}>No hay descuentos libres: solo se aplica la promoción del mes configurada por la Dirección.</p>
        {error && <p className="badge t-bad plain" role="alert" style={{ height: 'auto', padding: '10px 14px', borderRadius: 12, marginTop: 12, whiteSpace: 'normal' }}>{error}</p>}
      </section>
    </Drawer>
  )
}
