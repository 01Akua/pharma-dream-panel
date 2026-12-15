import { useState } from 'react'
import { Lock, Save } from 'lucide-react'
import { Empty, PageHead } from '../components/kit'
import { money } from '../lib/format'
import { can, CARRIERS_LIST, PAYMENT_METHODS } from '../lib/perms'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'

const digits = (v: string) => v.replace(/[^\d.,]/g, '').replace(',', '.')

/** Costos: solo Administración los carga y los ve. El CEO solo ve márgenes en %. */
export function Costs() {
  const { user, state, updateCosts } = useStore(); const { toast } = useUi()
  const [costs, setCosts] = useState<Record<string, string>>(() => Object.fromEntries(state.products.map(p => [p.id, String(p.cost)])))
  const [comm, setComm] = useState<Record<string, string>>(() => Object.fromEntries(PAYMENT_METHODS.map(m => [m, String(state.params.commissions[m])])))
  const [ship, setShip] = useState<Record<string, string>>(() => Object.fromEntries(CARRIERS_LIST.map(c => [c, String(state.params.carrierCosts[c])])))
  if (!can(user!.role, 'costs')) return <div className="page"><div className="card"><Empty icon={<Lock />} title="Sin acceso" body="Los costos los carga y ve solo Administración. La Dirección consulta los márgenes en porcentaje." /></div></div>
  const dirty = state.products.some(p => Number(costs[p.id]) !== p.cost) || PAYMENT_METHODS.some(m => Number(comm[m]) !== state.params.commissions[m]) || CARRIERS_LIST.some(c => Number(ship[c]) !== state.params.carrierCosts[c])
  const save = () => {
    const r = updateCosts({
      productCosts: Object.fromEntries(state.products.filter(p => Number(costs[p.id]) !== p.cost).map(p => [p.id, Number(costs[p.id])])),
      commissions: Object.fromEntries(PAYMENT_METHODS.map(m => [m, Number(comm[m])])),
      carrierCosts: Object.fromEntries(CARRIERS_LIST.map(c => [c, Number(ship[c])])),
    })
    toast(r.ok ? { tone: 'ok', title: 'Costos guardados', body: 'Quedó registrado en la auditoría.' } : { tone: 'error', title: 'No se pudo guardar', body: r.reason })
  }
  return (
    <div className="page">
      <PageHead title="Costos" sub="Costo de cada producto, comisión por medio de pago y costo de envío por transportadora. Solo Administración ve esta pantalla; la Dirección ve únicamente el margen en porcentaje. Los valores del prototipo son de ejemplo.">
        <button className="btn btn-primary" disabled={!dirty} onClick={save}><Save />Guardar costos</button>
      </PageHead>
      <section className="card" style={{ overflow: 'hidden' }}>
        <div className="card-head"><h2>Costo por producto</h2></div>
        <div className="table-wrap" style={{ display: 'block', marginTop: 12 }}><table className="t" aria-label="Costo por producto">
          <thead><tr><th>Producto</th><th className="num hide-sm">Precio</th><th>Costo unitario (COP)</th><th className="num">Margen</th></tr></thead>
          <tbody>{state.products.map(p => { const c = Number(costs[p.id]) || 0, m = p.price ? ((p.price - c) / p.price) * 100 : 0; return (
            <tr key={p.id}><td><b style={{ fontWeight: 600 }}>{p.name}</b><div className="faint" style={{ fontSize: 12 }}>{p.sku}</div></td><td className="num hide-sm">{money(p.price)}</td>
              <td style={{ minWidth: 160 }}><input className="input num-input" inputMode="numeric" value={costs[p.id]} onChange={e => setCosts(v => ({ ...v, [p.id]: digits(e.target.value) }))} aria-label={`Costo de ${p.name}`} /></td>
              <td className="num">{m.toFixed(1).replace('.', ',')} %</td></tr>) })}</tbody></table></div>
      </section>
      <div className="grid g-2">
        <section className="card"><div className="card-head"><div><h2>Comisión por medio de pago</h2><div className="sub">Porcentaje sobre el total del pedido</div></div></div>
          <div className="card-pad formgrid">{PAYMENT_METHODS.map(m => <label className="field" key={m}><span>{m} (%)</span><input className="input num-input" inputMode="decimal" value={comm[m]} onChange={e => setComm(v => ({ ...v, [m]: digits(e.target.value) }))} aria-label={`Comisión ${m}`} /></label>)}</div></section>
        <section className="card"><div className="card-head"><div><h2>Costo de envío por transportadora</h2><div className="sub">Lo que cuesta cada envío a la empresa (COP)</div></div></div>
          <div className="card-pad formgrid">{CARRIERS_LIST.map(c => <label className="field" key={c}><span>{c}</span><input className="input num-input" inputMode="numeric" value={ship[c]} onChange={e => setShip(v => ({ ...v, [c]: digits(e.target.value) }))} aria-label={`Costo de envío ${c}`} /></label>)}</div></section>
      </div>
    </div>
  )
}
