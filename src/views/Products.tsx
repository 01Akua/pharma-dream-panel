import { useMemo, useState } from 'react'
import { AlertTriangle, Check, Download, LayoutGrid, Minus, Plus, Rows3, Save, Search, SearchX } from 'lucide-react'
import { BrandMark } from '../components/Shell'
import { Drawer, Empty, PageHead } from '../components/kit'
import { downloadCSV } from '../lib/csv'
import { dateTime, money, num } from '../lib/format'
import { can } from '../lib/perms'
import type { Product } from '../lib/types'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'

const level = (p: Product) => (p.stock < p.minStock ? 'low' : p.stock < p.minStock * 1.6 ? 'mid' : 'ok')
const pct = (p: Product) => Math.min(100, Math.round((p.stock / (p.minStock * 3)) * 100))

function Stepper({ p, canEdit }: { p: Product; canEdit: boolean }) {
  const { updateProduct } = useStore(); const { toast } = useUi()
  const set = (n: number) => { const r = updateProduct(p.id, { stock: Math.max(0, n) }); if (!r.ok) toast({ tone: 'error', title: 'No se pudo actualizar', body: r.reason }) }
  return (
    <div className="stepnum" onClick={e => e.stopPropagation()}>
      <button disabled={!canEdit} onClick={() => set(p.stock - 1)} aria-label={`Restar una unidad de ${p.name}`}><Minus size={14} /></button>
      <input className="tnum" inputMode="numeric" value={p.stock} disabled={!canEdit} aria-label={`Stock de ${p.name}`} onChange={e => set(parseInt(e.target.value.replace(/\D/g, '') || '0', 10))} />
      <button disabled={!canEdit} onClick={() => set(p.stock + 1)} aria-label={`Sumar una unidad de ${p.name}`}><Plus size={14} /></button>
    </div>
  )
}

export function Products() {
  const { user, state } = useStore()
  const { openProduct, toast } = useUi()
  const canEdit = can(user!.role, 'products.edit'), prices = can(user!.role, 'prices')
  const [q, setQ] = useState(''), [cat, setCat] = useState('Todas'), [view, setView] = useState<'grid' | 'table'>('grid'), [onlyLow, setOnlyLow] = useState(false)
  const cats = useMemo(() => ['Todas', ...new Set(state.products.map(p => p.category))], [state.products])
  const rows = state.products.filter(p => (cat === 'Todas' || p.category === cat) && (!onlyLow || p.stock < p.minStock) && (!q.trim() || `${p.name} ${p.sku}`.toLowerCase().includes(q.trim().toLowerCase())))
  const low = state.products.filter(p => p.stock < p.minStock).length
  const value = state.products.reduce((s, p) => s + p.stock * p.price, 0)

  return (
    <div className="page">
      <PageHead title="Productos e inventario" sub={<><b>{state.products.length}</b> productos · <b>{num(state.products.reduce((s, p) => s + p.stock, 0))}</b> unidades {prices && <> · valor en inventario <b>{money(value)}</b></>}</>}>
        <button className="btn" onClick={() => { downloadCSV('inventario.csv', ['SKU', 'Producto', 'Categoría', ...(prices ? ['Precio COP'] : []), 'Stock', 'Mínimo', 'Vendidas 30 d'], state.products.map(p => [p.sku, p.name, p.category, ...(prices ? [p.price] : []), p.stock, p.minStock, p.sold30])); toast({ tone: 'ok', title: 'Inventario exportado' }) }}><Download />Exportar CSV</button>
      </PageHead>
      <div className="toolbar">
        <div className="input-wrap" style={{ flex: '1 1 240px', maxWidth: 340 }}><Search /><input className="input" placeholder="Buscar por nombre o SKU" value={q} onChange={e => setQ(e.target.value)} aria-label="Buscar productos" /></div>
        <div className="chips">{cats.map(c => <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>)}
          <button className="chip" aria-pressed={onlyLow} onClick={() => setOnlyLow(v => !v)}><AlertTriangle size={14} />Stock bajo<span className="count">{low}</span></button></div>
        <div className="seg" style={{ marginLeft: 'auto' }} role="group" aria-label="Vista"><button aria-pressed={view === 'grid'} onClick={() => setView('grid')} aria-label="Tarjetas"><LayoutGrid size={15} /></button><button aria-pressed={view === 'table'} onClick={() => setView('table')} aria-label="Tabla"><Rows3 size={15} /></button></div>
      </div>
      {rows.length === 0 ? <div className="card"><Empty icon={<SearchX />} title="Sin resultados" body="Prueba con otra categoría o búsqueda." /></div> : view === 'grid' ? (
        <div className="pgrid">
          {rows.map(p => (
            <article key={p.id} className="card pcard" onClick={() => openProduct(p.id)} tabIndex={0} onKeyDown={e => e.key === 'Enter' && openProduct(p.id)} aria-label={`${p.name}, ${p.stock} unidades`}>
              <div className="pimg" style={{ ['--h' as string]: p.hue }}><span style={{ display: 'contents' }}><BrandMark /></span>{p.stock < p.minStock && <span className="badge t-bad plain tag" style={{ background: 'var(--bg-elev)' }}>Stock bajo</span>}</div>
              <div><div className="eyebrow">{p.category}</div><b style={{ fontSize: 15 }}>{p.name}</b><div className="faint tnum" style={{ fontSize: 12 }}>{p.sku}</div></div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>{prices ? <b className="display tnum" style={{ fontSize: 19 }}>{money(p.price)}</b> : <span className="faint" style={{ fontSize: 12 }}>Unidades</span>}<Stepper p={p} canEdit={canEdit} /></div>
              <div><div className={`stock-bar ${level(p)}`}><i style={{ width: `${pct(p)}%` }} /></div><div className="faint" style={{ fontSize: 12, marginTop: 6 }}>Mínimo {p.minStock} · vendidas 30 d: {p.sold30}</div></div>
            </article>))}
        </div>
      ) : (
        <div className="card" style={{ overflow: 'hidden' }}><div className="table-wrap"><table className="t">
          <thead><tr><th>Producto</th><th>SKU</th>{prices && <th className="num">Precio</th>}<th>Stock</th><th>Nivel</th><th className="num">Vend. 30 d</th></tr></thead>
          <tbody>{rows.map(p => (
            <tr key={p.id} onClick={() => openProduct(p.id)}>
              <td><div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><span className="avatar" style={{ background: p.hue, color: '#fff', borderRadius: 10 }} aria-hidden="true" /><div><b style={{ fontWeight: 600 }}>{p.name}</b><div className="faint" style={{ fontSize: 12 }}>{p.category}</div></div></div></td>
              <td className="muted tnum">{p.sku}</td>{prices && <td className="num">{money(p.price)}</td>}<td><Stepper p={p} canEdit={canEdit} /></td>
              <td style={{ minWidth: 150 }}><div className={`stock-bar ${level(p)}`}><i style={{ width: `${pct(p)}%` }} /></div></td><td className="num">{p.sold30}</td>
            </tr>))}</tbody></table></div></div>
      )}
    </div>
  )
}

export function ProductDrawer() {
  const { productId, openProduct } = useUi()
  const { state } = useStore()
  const p = state.products.find(x => x.id === productId)
  if (!p) return null
  return <ProductDrawerInner key={p.id} p={p} onClose={() => openProduct(null)} />
}

function ProductDrawerInner({ p, onClose }: { p: Product; onClose: () => void }) {
  const { user, state, updateProduct } = useStore(); const { toast } = useUi()
  const canEdit = can(user!.role, 'products.edit'), prices = can(user!.role, 'prices'), canPrice = can(user!.role, 'products.price')
  const [price, setPrice] = useState(String(p.price)), [min, setMin] = useState(String(p.minStock))
  const dirty = Number(price) !== p.price || Number(min) !== p.minStock
  const daily = p.sold30 / 30, cover = daily > 0 ? Math.floor(p.stock / daily) : null
  const history = state.audit.filter(a => a.target === p.sku).slice(0, 5)
  const save = () => { const r = updateProduct(p.id, { ...(canPrice ? { price: Number(price) || 0 } : {}), minStock: Number(min) || 0 }); toast(r.ok ? { tone: 'ok', title: 'Producto actualizado' } : { tone: 'error', title: 'No se pudo guardar', body: r.reason }) }
  return (
    <Drawer onClose={onClose} eyebrow={`${p.category} · ${p.sku}`} title={p.name}
      aside={<span className={`badge t-${p.stock < p.minStock ? 'bad' : 'ok'}`}>{p.stock < p.minStock ? 'Stock bajo' : 'Disponible'}</span>}
      footer={canEdit ? <button className="btn btn-primary btn-lg" disabled={!dirty} onClick={save}><Save />Guardar cambios</button> : <span className="muted">Solo lectura para tu rol.</span>}>
      <div className="pimg pimg-lg" style={{ ['--h' as string]: p.hue }} role="img" aria-label={`Imagen de referencia de ${p.name}`}><span style={{ display: 'contents' }}><BrandMark /></span></div>
      <div className="grid g-3" style={{ gap: 12 }}>
        <div className="card card-pad" style={{ padding: 14 }}><div className="faint" style={{ fontSize: 12 }}>En stock</div><div className="display tnum" style={{ fontSize: 26 }}>{p.stock}</div></div>
        <div className="card card-pad" style={{ padding: 14 }}><div className="faint" style={{ fontSize: 12 }}>Vendidas · 30 d</div><div className="display tnum" style={{ fontSize: 26 }}>{p.sold30}</div></div>
        <div className="card card-pad" style={{ padding: 14 }}><div className="faint" style={{ fontSize: 12 }}>Cobertura</div><div className="display tnum" style={{ fontSize: 26 }}>{cover == null ? '—' : `${cover} d`}</div></div>
      </div>
      <section>
        <div className="sec-title">Inventario y precio</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14 }}><span className="muted">Ajustar stock</span><Stepper p={p} canEdit={canEdit} /></div>
        <div className="grid g-2" style={{ gap: 12 }}>
          {prices && <label className="field"><span>Precio (COP, IVA incluido)</span><input className="input tnum" inputMode="numeric" value={price} disabled={!canPrice} onChange={e => setPrice(e.target.value.replace(/\D/g, ''))} /></label>}
          <label className="field"><span>Stock mínimo (alerta)</span><input className="input tnum" inputMode="numeric" value={min} disabled={!canEdit} onChange={e => setMin(e.target.value.replace(/\D/g, ''))} /></label>
        </div>
        {p.stock < p.minStock && <p className="badge t-bad plain" style={{ height: 'auto', padding: '10px 14px', borderRadius: 12, marginTop: 14, whiteSpace: 'normal' }}><AlertTriangle size={15} />Por debajo del mínimo: se avisó por Telegram. Reponer pronto.</p>}
        {p.stock >= p.minStock && <p className="faint" style={{ marginTop: 12, fontSize: 12.5, display: 'flex', gap: 6, alignItems: 'center' }}><Check size={14} />Si el stock baja de {p.minStock} se enviará una alerta por Telegram y correo.</p>}
      </section>
      <section>
        <div className="sec-title">Últimos cambios</div>
        {history.length === 0 ? <p className="faint">Sin cambios registrados en esta sesión.</p> : <div className="timeline">{history.map(h => <div className="tl" key={h.id}><i /><div><b>{h.action}</b><small>{dateTime(h.at)} · {h.userName}</small><p>{h.detail}</p></div></div>)}</div>}
      </section>
    </Drawer>
  )
}
