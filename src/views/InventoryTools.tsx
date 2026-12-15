import { useRef, useState } from 'react'
import { Download, FileUp, Save } from 'lucide-react'
import { Drawer } from '../components/kit'
import { downloadCSV } from '../lib/csv'
import { dateShort, num } from '../lib/format'
import { expiryStatus } from '../lib/perms'
import type { AdjustReason } from '../lib/types'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'

const todayPlus = (days: number) => { const d = new Date(Date.now() + days * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const Err = ({ msg }: { msg: string }) => (msg ? <p className="badge t-bad plain" role="alert" style={{ height: 'auto', padding: '10px 14px', borderRadius: 12, whiteSpace: 'normal' }}>{msg}</p> : null)

/** Entrada de mercancía: crea un lote nuevo (proveedor, lote, vencimiento, cantidad). */
export function ReceiveDrawer({ productId, onClose }: { productId?: string; onClose: () => void }) {
  const { state, receiveLot } = useStore(); const { toast } = useUi()
  const [pid, setPid] = useState(productId ?? state.products[0]!.id)
  const [f, setF] = useState({ code: '', supplier: '', expiry: todayPlus(540), qty: '' })
  const [err, setErr] = useState('')
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF(v => ({ ...v, [k]: e.target.value }))
  const p = state.products.find(x => x.id === pid)!
  const submit = () => {
    const r = receiveLot({ productId: pid, code: f.code, supplier: f.supplier, expiry: f.expiry, qty: Number(f.qty) })
    if (!r.ok) { setErr(r.reason); return }
    toast({ tone: 'ok', title: 'Mercancía recibida', body: `${f.qty} u. de ${p.name} · lote ${f.code.toUpperCase()}` }); onClose()
  }
  return (
    <Drawer onClose={onClose} eyebrow="Inventario" title="Entrada de mercancía" footer={<button className="btn btn-primary btn-lg" style={{ flex: 1 }} onClick={submit}><Save />Registrar entrada</button>}>
      <section>
        <div className="formgrid">
          <label className="field full"><span>Producto</span><select className="select" value={pid} onChange={e => setPid(e.target.value)}>{state.products.map(x => <option key={x.id} value={x.id}>{x.name} ({x.sku})</option>)}</select></label>
          <label className="field"><span>Número de lote</span><input className="input" value={f.code} onChange={set('code')} placeholder="Ej. L2701-A" /></label>
          <label className="field"><span>Proveedor</span><input className="input" value={f.supplier} onChange={set('supplier')} /></label>
          <label className="field"><span>Fecha de vencimiento</span><input className="input" type="date" value={f.expiry} onChange={set('expiry')} /></label>
          <label className="field"><span>Cantidad recibida</span><input className="input num-input" inputMode="numeric" value={f.qty} onChange={e => setF(v => ({ ...v, qty: e.target.value.replace(/\D/g, '') }))} /></label>
        </div>
        <p className="hint" style={{ marginTop: 12 }}>Bodega: Bogotá. El stock del producto es la suma de sus lotes; al despachar se usan primero los que vencen antes.</p>
      </section>
      <Err msg={err} />
    </Drawer>
  )
}

const TEMPLATE_HEAD = ['sku', 'lote', 'vencimiento', 'cantidad', 'proveedor']
/** Importar inventario inicial desde CSV (plantilla descargable y reporte de errores por fila). */
export function ImportDrawer({ onClose }: { onClose: () => void }) {
  const { state, importInventoryCsv } = useStore(); const { toast } = useUi()
  const [text, setText] = useState(''), [fileName, setFileName] = useState('')
  const [res, setRes] = useState<{ imported: number; errors: string[] } | null>(null), [err, setErr] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const template = () => downloadCSV('plantilla-inventario.csv', TEMPLATE_HEAD, [[state.products[0]!.sku, 'L2701-A', todayPlus(540), 120, 'Laboratorio Andino'], [state.products[1]!.sku, 'L2702-B', todayPlus(365), 80, 'Laboratorio Andino']])
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; if (!f) return; setFileName(f.name); setText(await f.text()); setRes(null); setErr('') }
  const run = () => {
    setErr(''); setRes(null)
    if (!text.trim()) { setErr('Elige un archivo CSV o pega su contenido'); return }
    const r = importInventoryCsv(text)
    if (!r.ok) { setErr(r.reason); return }
    setRes({ imported: r.imported, errors: r.errors })
    toast({ tone: r.errors.length ? 'warn' : 'ok', title: `${r.imported} ${r.imported === 1 ? 'lote importado' : 'lotes importados'}`, body: r.errors.length ? `${r.errors.length} filas con error` : undefined })
  }
  return (
    <Drawer onClose={onClose} eyebrow="Inventario" title="Importar inventario (CSV)" footer={<button className="btn btn-primary btn-lg" style={{ flex: 1 }} onClick={run}><FileUp />Importar lotes</button>}>
      <section>
        <p className="muted">Sube el Excel actual guardado como CSV. Columnas: <b>sku, lote, vencimiento, cantidad, proveedor</b>. La fecha va como AAAA-MM-DD o DD/MM/AAAA. Las filas con error se omiten y se listan abajo.</p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '14px 0' }}>
          <button className="btn btn-sm" onClick={template}><Download />Descargar plantilla CSV</button>
          <button className="btn btn-sm" onClick={() => fileRef.current?.click()}><FileUp />{fileName || 'Elegir archivo CSV'}</button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={onFile} aria-label="Archivo CSV de inventario" />
        </div>
        <label className="field"><span>O pega el contenido</span><textarea className="input" value={text} onChange={e => { setText(e.target.value); setRes(null) }} placeholder={`${TEMPLATE_HEAD.join(',')}\nPD-SER-01,L2701-A,2028-06-30,120,Laboratorio Andino`} style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 13 }} /></label>
      </section>
      <Err msg={err} />
      {res && <section aria-live="polite">
        <div className="sec-title">Resultado</div>
        <div className="summary-box"><div><span>Lotes importados</span><b className="tnum">{res.imported}</b></div><div><span>Filas con error</span><b className="tnum">{res.errors.length}</b></div></div>
        {res.errors.length > 0 && <ul className="err-list">{res.errors.map(e => <li key={e}>{e}</li>)}</ul>}
      </section>}
    </Drawer>
  )
}

const REASONS: AdjustReason[] = ['daño', 'vencido', 'muestra', 'error de conteo']
const REASON_LABEL: Record<AdjustReason, string> = { 'daño': 'Daño', vencido: 'Vencido', muestra: 'Muestra', 'error de conteo': 'Error de conteo' }
/** Ajuste de stock (merma): motivo obligatorio; queda quién y cuándo en la auditoría. */
export function AdjustDrawer({ productId, onClose }: { productId: string; onClose: () => void }) {
  const { state, adjustStock } = useStore(); const { toast } = useUi()
  const p = state.products.find(x => x.id === productId)!
  const lots = state.lots.filter(l => l.productId === productId && l.qtyLeft > 0)
  const [dir, setDir] = useState<'menos' | 'mas'>('menos')
  const [qty, setQty] = useState(''), [reason, setReason] = useState<AdjustReason | ''>(''), [lotId, setLotId] = useState(''), [note, setNote] = useState(''), [err, setErr] = useState('')
  const submit = () => {
    if (!reason) { setErr('El motivo es obligatorio'); return }
    const n = Number(qty)
    const r = adjustStock(productId, dir === 'menos' ? -n : n, reason, { lotId: dir === 'menos' && lotId ? lotId : undefined, note })
    if (!r.ok) { setErr(r.reason); return }
    toast({ tone: 'ok', title: 'Ajuste registrado', body: `${p.name}: ${dir === 'menos' ? '−' : '+'}${n} u. · ${REASON_LABEL[reason]}` }); onClose()
  }
  return (
    <Drawer onClose={onClose} eyebrow={`${p.sku} · hay ${num(p.stock)} u.`} title={`Ajustar ${p.name}`} footer={<button className="btn btn-primary btn-lg" style={{ flex: 1 }} onClick={submit}><Save />Registrar ajuste</button>}>
      <section>
        <div className="formgrid">
          <div className="field full"><span>Tipo de ajuste</span>
            <div className="seg" role="group" aria-label="Tipo" style={{ justifySelf: 'start' }}><button aria-pressed={dir === 'menos'} onClick={() => { setDir('menos'); setErr('') }}>Disminuir stock</button><button aria-pressed={dir === 'mas'} onClick={() => { setDir('mas'); setReason('error de conteo'); setErr('') }}>Aumentar stock</button></div></div>
          <label className="field"><span>Unidades</span><input className="input num-input" inputMode="numeric" value={qty} onChange={e => setQty(e.target.value.replace(/\D/g, ''))} aria-label="Unidades a ajustar" /></label>
          <label className="field"><span>Motivo (obligatorio)</span>
            <select className="select" value={reason} onChange={e => setReason(e.target.value as AdjustReason | '')} aria-label="Motivo del ajuste"><option value="">Elige un motivo…</option>{REASONS.filter(r => dir === 'menos' || r === 'error de conteo').map(r => <option key={r} value={r}>{REASON_LABEL[r]}</option>)}</select></label>
          {dir === 'menos' && <label className="field full"><span>Lote</span>
            <select className="select" value={lotId} onChange={e => setLotId(e.target.value)} aria-label="Lote del ajuste"><option value="">Automático (vencidos primero si el motivo es «vencido»; si no, el que vence antes)</option>{lots.map(l => <option key={l.id} value={l.id}>{l.code} · {l.qtyLeft} u. · vence {dateShort(l.expiry)} · {expiryStatus(l).state === 'vencido' ? 'vencido' : 'vigente'}</option>)}</select></label>}
          <label className="field full"><span>Detalle (opcional)</span><input className="input" value={note} onChange={e => setNote(e.target.value)} placeholder="Ej. Caja golpeada en bodega" /></label>
        </div>
        <p className="hint" style={{ marginTop: 12 }}>Solo Administración o la Dirección autorizan ajustes. Quedan en la auditoría con quién y cuándo.</p>
      </section>
      <Err msg={err} />
    </Drawer>
  )
}
