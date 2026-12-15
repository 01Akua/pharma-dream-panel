import { useMemo, useState } from 'react'
import { AlertTriangle, Check, Download, FileUp, LayoutGrid, PackagePlus, Rows3, Save, Search, SearchX, SlidersHorizontal } from 'lucide-react'
import { BrandMark } from '../components/Shell'
import { Drawer, Empty, PageHead } from '../components/kit'
import { useExporter } from '../components/exporter'
import { dateShort, dateTime, money, num } from '../lib/format'
import { can, EXPIRY_LABEL, expiryStatus, fefo, type ExpiryState } from '../lib/perms'
import type { Lot, Product } from '../lib/types'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { AdjustDrawer, ImportDrawer, ReceiveDrawer } from './InventoryTools'

const level = (p: Product) => (p.stock < p.minStock ? 'low' : p.stock < p.minStock * 1.6 ? 'mid' : 'ok')
const pct = (p: Product) => Math.min(100, Math.round((p.stock / (p.minStock * 3)) * 100))
const TONE: Record<ExpiryState, string> = { vencido: 't-bad', por_vencer: 't-warn', ok: 't-ok' }

export const ExpiryBadge = ({ lot }: { lot: Pick<Lot, 'expiry'> }) => { const e = expiryStatus(lot); return <span className={`badge ${TONE[e.state]}`}>{EXPIRY_LABEL[e.state]}{e.state === 'por_vencer' ? ` · ${e.days} d` : e.state === 'vencido' ? ` · hace ${-e.days} d` : ''}</span> }

type Tool = { kind: 'receive'; productId?: string } | { kind: 'import' } | { kind: 'adjust'; productId: string } | null

export function Products() {
  const { user, state, setMinStock } = useStore()
  const { openProduct, toast } = useUi()
  const exporter = useExporter()
  const role = user!.role
  const canAdjust = can(role, 'inventory.adjust'), canReceive = can(role, 'lots.receive'), prices = can(role, 'prices'), canMin = can(role, 'minstock.set')
  const lotView = role !== 'ventas'   // Ventas solo ve unidades disponibles
  const [q, setQ] = useState(''), [cat, setCat] = useState('Todas'), [view, setView] = useState<'grid' | 'table'>('grid'), [onlyLow, setOnlyLow] = useState(false)
  const [tab, setTab] = useState<'productos' | 'lotes'>('productos'), [lotFilter, setLotFilter] = useState<'todos' | ExpiryState>('todos')
  const [tool, setTool] = useState<Tool>(null)
  const [min, setMin] = useState(String(state.products[0]?.minStock ?? 50))
  const cats = useMemo(() => ['Todas', ...new Set(state.products.map(p => p.category))], [state.products])
  const available = (p: Product) => state.lots.filter(l => l.productId === p.id && expiryStatus(l).state !== 'vencido').reduce((s, l) => s + l.qtyLeft, 0)
  const rows = state.products.filter(p => (cat === 'Todas' || p.category === cat) && (!onlyLow || p.stock < p.minStock) && (!q.trim() || `${p.name} ${p.sku}`.toLowerCase().includes(q.trim().toLowerCase())))
  const low = state.products.filter(p => p.stock < p.minStock).length
  const value = state.products.reduce((s, p) => s + p.stock * p.price, 0)
  const liveLots = useMemo(() => state.lots.filter(l => l.qtyLeft > 0), [state.lots])
  const lotCounts = useMemo(() => { const c = { vencido: 0, por_vencer: 0, ok: 0 }; for (const l of liveLots) c[expiryStatus(l).state]++; return c }, [liveLots])
  const lotRows = useMemo(() => liveLots.filter(l => (lotFilter === 'todos' || expiryStatus(l).state === lotFilter) && (!q.trim() || `${l.code} ${state.products.find(p => p.id === l.productId)?.name ?? ''} ${l.supplier}`.toLowerCase().includes(q.trim().toLowerCase()))).sort(fefo), [liveLots, lotFilter, q, state.products])
  const minChanged = Number(min) !== (state.products[0]?.minStock ?? 50)

  const exportInv = () => exporter('inventario', 'inventario.csv', ['SKU', 'Producto', 'Categoría', ...(prices ? ['Precio COP'] : []), 'Stock', 'Mínimo', 'Vendidas 30 d'], state.products.map(p => [p.sku, p.name, p.category, ...(prices ? [p.price] : []), p.stock, p.minStock, p.sold30]), 'Inventario exportado')
  const exportLots = () => exporter('inventario', 'lotes.csv', ['SKU', 'Producto', 'Lote', 'Proveedor', 'Vencimiento', 'Estado', 'Ingresadas', 'Disponibles', 'Bodega'], lotRows.map(l => { const p = state.products.find(x => x.id === l.productId); return [p?.sku ?? '', p?.name ?? '', l.code, l.supplier, l.expiry, EXPIRY_LABEL[expiryStatus(l).state], l.qtyIn, l.qtyLeft, l.warehouse] }), 'Lotes exportados')
  const saveMin = () => { const r = setMinStock(Number(min) || 0); toast(r.ok ? { tone: 'ok', title: 'Stock mínimo actualizado', body: `${Number(min)} unidades para todos los productos` } : { tone: 'error', title: 'No se pudo guardar', body: r.reason }) }

  return (
    <div className="page">
      <PageHead title="Inventario" sub={<><b>{state.products.length}</b> productos · <b>{num(state.products.reduce((s, p) => s + p.stock, 0))}</b> unidades {lotView && <> · <b>{liveLots.length}</b> lotes</>} {prices && <> · valor en inventario <b>{money(value)}</b></>}</>}>
        {canReceive && <button className="btn btn-primary" onClick={() => setTool({ kind: 'receive' })}><PackagePlus />Entrada de mercancía</button>}
        {canReceive && <button className="btn" onClick={() => setTool({ kind: 'import' })}><FileUp />Importar CSV</button>}
        {lotView && <button className="btn" onClick={tab === 'lotes' ? exportLots : exportInv}><Download />Exportar CSV</button>}
      </PageHead>

      {lotView && (lotCounts.vencido > 0 || lotCounts.por_vencer > 0) && (
        <div className="card card-pad" role="status" style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
          <AlertTriangle size={20} style={{ color: lotCounts.vencido ? 'var(--bad)' : 'var(--warn)', flex: 'none' }} />
          <div style={{ flex: 1, minWidth: 220 }}><b>Vencimientos</b><div className="muted" style={{ fontSize: 14 }}>{lotCounts.vencido > 0 && <>{lotCounts.vencido} lote{lotCounts.vencido === 1 ? '' : 's'} vencido{lotCounts.vencido === 1 ? '' : 's'} (no se despachan). </>}{lotCounts.por_vencer > 0 && <>{lotCounts.por_vencer} lote{lotCounts.por_vencer === 1 ? '' : 's'} vence{lotCounts.por_vencer === 1 ? '' : 'n'} en menos de 90 días.</>}</div></div>
          <button className="btn btn-sm" onClick={() => { setTab('lotes'); setLotFilter(lotCounts.vencido ? 'vencido' : 'por_vencer') }}>Ver lotes</button>
        </div>)}

      {canMin && (
        <div className="card card-pad inline-save">
          <label className="field" style={{ width: 280 }}><span>Stock mínimo (todos los productos)</span><input className="input num-input" inputMode="numeric" value={min} onChange={e => setMin(e.target.value.replace(/\D/g, ''))} aria-label="Stock mínimo" /></label>
          <button className="btn" disabled={!minChanged} onClick={saveMin}><Save />Guardar mínimo</button>
          <span className="hint" style={{ flex: 1, minWidth: 200 }}>Un solo valor para todos. Cuando un producto baja de este número se avisa por Telegram.</span>
        </div>)}

      <div className="toolbar">
        {lotView && <div className="seg" role="group" aria-label="Sección"><button aria-pressed={tab === 'productos'} onClick={() => setTab('productos')}>Productos</button><button aria-pressed={tab === 'lotes'} onClick={() => setTab('lotes')}>Lotes y vencimientos</button></div>}
        <div className="input-wrap" style={{ flex: '1 1 240px', maxWidth: 340 }}><Search /><input className="input" placeholder={tab === 'lotes' ? 'Buscar por lote, producto o proveedor' : 'Buscar por nombre o SKU'} value={q} onChange={e => setQ(e.target.value)} aria-label="Buscar en inventario" /></div>
        {tab === 'productos' && <>
          <div className="chips">{cats.map(c => <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>)}
            <button className="chip" aria-pressed={onlyLow} onClick={() => setOnlyLow(v => !v)}><AlertTriangle size={14} />Stock bajo<span className="count">{low}</span></button></div>
          <div className="seg" style={{ marginLeft: 'auto' }} role="group" aria-label="Vista"><button aria-pressed={view === 'grid'} onClick={() => setView('grid')} aria-label="Tarjetas"><LayoutGrid size={15} /></button><button aria-pressed={view === 'table'} onClick={() => setView('table')} aria-label="Tabla"><Rows3 size={15} /></button></div></>}
      </div>

      {tab === 'lotes' && lotView ? (<>
        <div className="chips" role="group" aria-label="Filtrar lotes">
          {([['todos', 'Todos', liveLots.length], ['vencido', 'Vencidos', lotCounts.vencido], ['por_vencer', 'Por vencer (< 90 días)', lotCounts.por_vencer], ['ok', 'Vigentes', lotCounts.ok]] as const).map(([k, l, n]) => <button key={k} className="chip" aria-pressed={lotFilter === k} onClick={() => setLotFilter(k)}>{l}<span className="count">{n}</span></button>)}
        </div>
        <div className="card" style={{ overflow: 'hidden' }}>
          {lotRows.length === 0 ? <Empty icon={<SearchX />} title="Sin lotes con esos filtros" /> : <div className="table-wrap" style={{ display: 'block' }}><table className="t" aria-label="Lotes">
            <thead><tr><th>Producto</th><th>Lote</th><th className="hide-md">Proveedor</th><th>Vencimiento</th><th>Estado</th><th className="num">Disponibles</th><th className="num hide-md">Ingresadas</th></tr></thead>
            <tbody>{lotRows.map(l => { const p = state.products.find(x => x.id === l.productId); const e = expiryStatus(l); return (
              <tr key={l.id} onClick={() => p && openProduct(p.id)}>
                <td><b style={{ fontWeight: 600 }}>{p?.name}</b><div className="faint" style={{ fontSize: 12 }}>{p?.sku}</div></td>
                <td className="id">{l.code}</td><td className="muted hide-md">{l.supplier}</td>
                <td title={e.days < 0 ? 'Vencido' : `${e.days} días`}>{dateShort(l.expiry)} {new Date(l.expiry).getFullYear()}</td>
                <td><ExpiryBadge lot={l} /></td><td className="num">{num(l.qtyLeft)}</td><td className="num muted hide-md">{num(l.qtyIn)}</td>
              </tr>) })}</tbody></table></div>}
        </div></>
      ) : rows.length === 0 ? <div className="card"><Empty icon={<SearchX />} title="Sin resultados" body="Prueba con otra categoría o búsqueda." /></div> : view === 'grid' ? (
        <div className="pgrid">
          {rows.map(p => (
            <article key={p.id} className="card pcard" onClick={() => openProduct(p.id)} tabIndex={0} onKeyDown={e => e.key === 'Enter' && openProduct(p.id)} aria-label={`${p.name}, ${lotView ? p.stock : available(p)} unidades`}>
              <div className="pimg" style={{ ['--h' as string]: p.hue }}><span style={{ display: 'contents' }}><BrandMark /></span>{p.stock < p.minStock && <span className="badge t-bad plain tag" style={{ background: 'var(--bg-elev)' }}>Stock bajo</span>}</div>
              <div><div className="eyebrow">{p.category}</div><b style={{ fontSize: 15 }}>{p.name}</b><div className="faint tnum" style={{ fontSize: 12 }}>{p.sku}</div></div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                {prices ? <b className="display tnum" style={{ fontSize: 19 }}>{money(p.price)}</b> : <span className="faint" style={{ fontSize: 12 }}>Unidades</span>}
                <span className="tnum" style={{ fontWeight: 600 }}>{lotView ? p.stock : available(p)} u.</span>
              </div>
              <div><div className={`stock-bar ${level(p)}`}><i style={{ width: `${pct(p)}%` }} /></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, gap: 8 }}><span className="faint" style={{ fontSize: 12 }}>{lotView ? `Mínimo ${p.minStock} · vendidas 30 d: ${p.sold30}` : 'Unidades disponibles'}</span>
                  {canAdjust && <button className="btn btn-sm" onClick={e => { e.stopPropagation(); setTool({ kind: 'adjust', productId: p.id }) }} aria-label={`Ajustar stock de ${p.name}`}><SlidersHorizontal />Ajustar</button>}</div></div>
            </article>))}
        </div>
      ) : (
        <div className="card" style={{ overflow: 'hidden' }}><div className="table-wrap" style={{ display: 'block' }}><table className="t">
          <thead><tr><th>Producto</th><th>SKU</th>{prices && <th className="num">Precio</th>}<th className="num">{lotView ? 'Stock' : 'Disponibles'}</th><th>Nivel</th>{lotView && <th className="num">Vend. 30 d</th>}{canAdjust && <th><span className="sr-only">Acciones</span></th>}</tr></thead>
          <tbody>{rows.map(p => (
            <tr key={p.id} onClick={() => openProduct(p.id)}>
              <td><div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><span className="avatar" style={{ background: p.hue, color: '#fff', borderRadius: 10 }} aria-hidden="true" /><div><b style={{ fontWeight: 600 }}>{p.name}</b><div className="faint" style={{ fontSize: 12 }}>{p.category}</div></div></div></td>
              <td className="muted tnum">{p.sku}</td>{prices && <td className="num">{money(p.price)}</td>}<td className="num">{lotView ? p.stock : available(p)}</td>
              <td style={{ minWidth: 150 }}><div className={`stock-bar ${level(p)}`}><i style={{ width: `${pct(p)}%` }} /></div></td>{lotView && <td className="num">{p.sold30}</td>}
              {canAdjust && <td onClick={e => e.stopPropagation()}><button className="btn btn-sm" onClick={() => setTool({ kind: 'adjust', productId: p.id })} aria-label={`Ajustar stock de ${p.name}`}><SlidersHorizontal />Ajustar</button></td>}
            </tr>))}</tbody></table></div></div>
      )}

      {tool?.kind === 'receive' && <ReceiveDrawer productId={tool.productId} onClose={() => setTool(null)} />}
      {tool?.kind === 'import' && <ImportDrawer onClose={() => setTool(null)} />}
      {tool?.kind === 'adjust' && <AdjustDrawer productId={tool.productId} onClose={() => setTool(null)} />}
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
  const { user, state, updateProduct } = useStore(); const { toast, go } = useUi()
  const role = user!.role
  const canAdjust = can(role, 'inventory.adjust'), canReceive = can(role, 'lots.receive'), prices = can(role, 'prices'), canPrice = can(role, 'products.price'), lotView = role !== 'ventas'
  const [price, setPrice] = useState(String(p.price))
  const [tool, setTool] = useState<Tool>(null)
  const dirty = Number(price) !== p.price
  const daily = p.sold30 / 30, cover = daily > 0 ? Math.floor(p.stock / daily) : null
  const lots = state.lots.filter(l => l.productId === p.id && l.qtyLeft > 0).sort(fefo)
  const avail = lots.filter(l => expiryStatus(l).state !== 'vencido').reduce((s, l) => s + l.qtyLeft, 0)
  const history = state.audit.filter(a => a.target === p.sku).slice(0, 5)
  const save = () => { const r = updateProduct(p.id, { price: Number(price) || 0 }); toast(r.ok ? { tone: 'ok', title: 'Precio actualizado' } : { tone: 'error', title: 'No se pudo guardar', body: r.reason }) }
  return (<>
    <Drawer onClose={onClose} eyebrow={`${p.category} · ${p.sku}`} title={p.name}
      aside={<span className={`badge t-${p.stock < p.minStock ? 'bad' : 'ok'}`}>{p.stock < p.minStock ? 'Stock bajo' : 'Disponible'}</span>}
      footer={canPrice ? <button className="btn btn-primary btn-lg" disabled={!dirty} onClick={save}><Save />Guardar precio</button> : canAdjust || canReceive ? <>
        {canReceive && <button className="btn btn-primary btn-lg" style={{ flex: 1 }} onClick={() => setTool({ kind: 'receive', productId: p.id })}><PackagePlus />Entrada de mercancía</button>}
        {canAdjust && <button className="btn btn-lg" style={{ flex: 1 }} onClick={() => setTool({ kind: 'adjust', productId: p.id })}><SlidersHorizontal />Ajustar stock</button>}</> : <span className="muted">Solo lectura para tu rol.</span>}>
      <div className="pimg pimg-lg" style={{ ['--h' as string]: p.hue }} role="img" aria-label={`Imagen de referencia de ${p.name}`}><span style={{ display: 'contents' }}><BrandMark /></span></div>
      <div className="grid g-3" style={{ gap: 12 }}>
        <div className="card card-pad" style={{ padding: 14 }}><div className="faint" style={{ fontSize: 12 }}>{lotView ? 'En stock' : 'Disponibles'}</div><div className="display tnum" style={{ fontSize: 26 }}>{lotView ? p.stock : avail}</div></div>
        {lotView && <div className="card card-pad" style={{ padding: 14 }}><div className="faint" style={{ fontSize: 12 }}>Vendidas · 30 d</div><div className="display tnum" style={{ fontSize: 26 }}>{p.sold30}</div></div>}
        {lotView && <div className="card card-pad" style={{ padding: 14 }}><div className="faint" style={{ fontSize: 12 }}>Cobertura</div><div className="display tnum" style={{ fontSize: 26 }}>{cover == null ? '—' : `${cover} d`}</div></div>}
      </div>
      {prices && <section>
        <div className="sec-title">Precio</div>
        <label className="field"><span>Precio (COP, IVA incluido)</span><input className="input tnum" inputMode="numeric" value={price} disabled={!canPrice} onChange={e => setPrice(e.target.value.replace(/\D/g, ''))} /></label>
        {!canPrice && <p className="hint" style={{ marginTop: 8 }}>Administración propone cambios de precio y la Dirección los aprueba. <button className="btn btn-sm btn-ghost" onClick={() => { onClose(); go('precios') }}>Ir a Precios y promoción</button></p>}
      </section>}
      {lotView && <section>
        <div className="sec-title">Lotes · se despacha primero el que vence antes</div>
        {lots.length === 0 ? <p className="faint">Sin lotes con unidades.</p> : <div className="card" style={{ overflow: 'hidden' }}>{lots.map(l => (
          <div className="list-row" key={l.id}><div className="grow"><b className="tnum">{l.code}</b><small>{l.supplier} · vence {dateShort(l.expiry)} {new Date(l.expiry).getFullYear()}</small></div><span className="tnum" style={{ fontWeight: 600 }}>{l.qtyLeft} u.</span><ExpiryBadge lot={l} /></div>))}</div>}
        <p className="hint" style={{ marginTop: 10 }}>Stock mínimo para todos los productos: {p.minStock} u.</p>
        {p.stock < p.minStock && <p className="badge t-bad plain" style={{ height: 'auto', padding: '10px 14px', borderRadius: 12, marginTop: 12, whiteSpace: 'normal' }}><AlertTriangle size={15} />Por debajo del mínimo: se avisó por Telegram. Reponer pronto.</p>}
        {p.stock >= p.minStock && <p className="faint" style={{ marginTop: 12, fontSize: 12.5, display: 'flex', gap: 6, alignItems: 'center' }}><Check size={14} />Si el stock baja de {p.minStock} se enviará una alerta por Telegram.</p>}
      </section>}
      {lotView && <section>
        <div className="sec-title">Últimos cambios</div>
        {history.length === 0 ? <p className="faint">Sin cambios registrados en esta sesión.</p> : <div className="timeline">{history.map(h => <div className="tl" key={h.id}><i /><div><b>{h.action}</b><small>{dateTime(h.at)} · {h.userName}</small><p>{h.detail}</p></div></div>)}</div>}
      </section>}
    </Drawer>
    {tool?.kind === 'receive' && <ReceiveDrawer productId={tool.productId} onClose={() => setTool(null)} />}
    {tool?.kind === 'adjust' && <AdjustDrawer productId={tool.productId} onClose={() => setTool(null)} />}
  </>)
}
