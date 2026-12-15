import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { dateTime } from '../lib/format'
import { customerPrivacy } from '../lib/perms'
import type { Order, Product, Role } from '../lib/types'
import { useStore } from '../state/store'

/** Trabajos de impresión: la hoja vive en el DOM (oculta en pantalla) y el CSS @media print oculta el resto de la app. */
export type PrintJob =
  | { kind: 'pick'; orderIds: string[] }
  | { kind: 'label'; orderIds: string[] }
  | { kind: 'monthly'; doc: MonthlyDoc }

export interface MonthlyDoc {
  title: string; generatedBy: string
  kpis: [string, string][]
  tables: { title: string; headers: string[]; rows: (string | number)[][] }[]
}

let job: PrintJob | null = null
const subs = new Set<() => void>()
const notify = () => subs.forEach(f => f())
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }

/** Prepara la hoja y abre el diálogo de impresión del navegador. */
export function printJob(j: PrintJob) {
  job = j; notify()
  window.setTimeout(() => { try { window.print() } catch { /* sin impresión disponible */ } }, 80)
}

export function PrintRoot() {
  const j = useSyncExternalStore(subscribe, () => job)
  const { state, user } = useStore()
  useEffect(() => { const clear = () => { job = null; notify() }; addEventListener('afterprint', clear); return () => removeEventListener('afterprint', clear) }, [])
  return (
    <div className="print-sheet" id="print-root" aria-hidden="true" data-kind={j?.kind ?? ''}>
      {j?.kind === 'pick' && <PickList orders={state.orders.filter(o => j.orderIds.includes(o.id))} products={state.products} />}
      {j?.kind === 'label' && <Labels orders={state.orders.filter(o => j.orderIds.includes(o.id))} role={user?.role ?? 'inventario'} />}
      {j?.kind === 'monthly' && <Monthly doc={j.doc} />}
    </div>
  )
}

const Head = ({ title, sub }: { title: string; sub?: ReactNode }) => (
  <header className="ps-head"><div><b>Pharma Dream</b><span>{title}</span></div>{sub && <small>{sub}</small>}</header>
)

function PickList({ orders, products }: { orders: Order[]; products: Product[] }) {
  const sorted = [...orders].sort((a, b) => a.number - b.number)
  return (
    <div>
      <Head title="Lista de alistamiento" sub={`Impresa ${dateTime(new Date().toISOString())} · ${sorted.length} pedido${sorted.length === 1 ? '' : 's'}`} />
      {sorted.map(o => (
        <section key={o.id} className="ps-block">
          <h2>Pedido PD-{o.number} <small>{o.customer.name} · {o.customer.city}</small></h2>
          <table>
            <thead><tr><th>Producto</th><th>SKU</th><th className="r">Cantidad</th><th>Lote</th><th>Pedido</th></tr></thead>
            <tbody>
              {o.items.map(it => { const p = products.find(x => x.id === it.productId); return (
                <tr key={it.productId}>
                  <td>{p?.name ?? 'Producto'}</td><td>{p?.sku}</td><td className="r">{it.qty}</td>
                  <td>{it.lots?.length ? it.lots.map(l => `${l.lotCode} (${l.qty})`).join(', ') : 'Se asigna al preparar (vence primero)'}</td>
                  <td>PD-{o.number}</td>
                </tr>) })}
            </tbody>
          </table>
          <p className="ps-check">Alistado por: ______________________ &nbsp; Revisado por: ______________________</p>
        </section>
      ))}
    </div>
  )
}

function Labels({ orders, role }: { orders: Order[]; role: Role }) {
  const priv = customerPrivacy(role)
  return (
    <div className="ps-labels">
      {[...orders].sort((a, b) => a.number - b.number).map(o => (
        <article key={o.id} className="ps-label">
          <div className="ps-label-top"><b>Pharma Dream</b><span>PD-{o.number}</span></div>
          <dl>
            <dt>Destinatario</dt><dd className="big">{o.customer.name}</dd>
            {priv.printLabel && <><dt>Dirección</dt><dd>{o.customer.address}</dd></>}
            <dt>Ciudad</dt><dd>{o.customer.city}</dd>
            {priv.printLabel && <><dt>Teléfono</dt><dd>{o.customer.phone}</dd></>}
            <dt>Pedido</dt><dd>PD-{o.number} · {o.items.reduce((s, i) => s + i.qty, 0)} unidades</dd>
            {o.carrier && <><dt>Transportadora</dt><dd>{o.carrier}{o.guide ? ` · guía ${o.guide}` : ''}</dd></>}
          </dl>
        </article>
      ))}
    </div>
  )
}

function Monthly({ doc }: { doc: MonthlyDoc }) {
  return (
    <div>
      <Head title={doc.title} sub={`Generado ${dateTime(new Date().toISOString())} por ${doc.generatedBy}`} />
      <div className="ps-kpis">{doc.kpis.map(([k, v]) => <div key={k}><small>{k}</small><b>{v}</b></div>)}</div>
      {doc.tables.map(t => (
        <section key={t.title} className="ps-block">
          <h2>{t.title}</h2>
          <table>
            <thead><tr>{t.headers.map((h, i) => <th key={h} className={i > 0 ? 'r' : ''}>{h}</th>)}</tr></thead>
            <tbody>{t.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={j > 0 ? 'r' : ''}>{c}</td>)}</tr>)}</tbody>
          </table>
        </section>
      ))}
    </div>
  )
}
