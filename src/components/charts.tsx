import { useId, useMemo, useRef, useState } from 'react'
import { useMounted } from './kit'

/* Gráficos SVG propios (sin librerías): ligeros, accesibles y con la paleta de la marca. */
export interface Point { label: string; value: number; sub?: string }

const smoothPath = (pts: [number, number][]) => {
  if (pts.length < 2) return ''
  let d = `M${pts[0]![0]},${pts[0]![1]}`
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]!, [x1, y1] = pts[i]!, cx = (x0 + x1) / 2
    d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`
  }
  return d
}

export function Sparkline({ values, color = 'var(--accent)', w = 96, h = 34 }: { values: number[]; color?: string; w?: number; h?: number }) {
  const id = useId()
  const max = Math.max(...values, 1), min = Math.min(...values, 0)
  const pts = values.map((v, i): [number, number] => [(i / Math.max(1, values.length - 1)) * w, h - 3 - ((v - min) / (max - min || 1)) * (h - 8)])
  const line = smoothPath(pts)
  return (
    <svg className="spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".35" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <path d={`${line} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} /><path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

interface ChartProps { data: Point[]; format: (n: number) => string; height?: number; kind?: 'area' | 'bar' }
export function TimeChart({ data, format, height = 260, kind = 'area' }: ChartProps) {
  const id = useId(), wrap = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const W = 720, H = height, L = 52, R = 14, T = 14, B = 28
  const max = useMemo(() => { const m = Math.max(...data.map(d => d.value), 1); const p = Math.pow(10, Math.floor(Math.log10(m))); return Math.ceil(m / p) * p }, [data])
  const x = (i: number) => L + (kind === 'bar' ? (i + 0.5) / data.length : i / Math.max(1, data.length - 1)) * (W - L - R)
  const y = (v: number) => T + (1 - v / max) * (H - T - B)
  const pts = data.map((d, i): [number, number] => [x(i), y(d.value)])
  const line = smoothPath(pts)
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(t => t * max)
  const step = Math.ceil(data.length / 7)
  const bw = Math.max(4, ((W - L - R) / data.length) * 0.62)
  const onMove = (e: React.PointerEvent) => {
    const r = wrap.current!.getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * W
    const idx = Math.round(kind === 'bar' ? ((px - L) / (W - L - R)) * data.length - 0.5 : ((px - L) / (W - L - R)) * (data.length - 1))
    setHover(Math.min(data.length - 1, Math.max(0, idx)))
  }
  const hp = hover != null ? pts[hover]! : null
  return (
    <div ref={wrap} style={{ position: 'relative' }} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Gráfico: ${data.length} puntos, máximo ${format(Math.max(...data.map(d => d.value)))}`}>
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--accent)" stopOpacity=".38" /><stop offset="1" stopColor="var(--accent)" stopOpacity="0" /></linearGradient>
          <linearGradient id={id + 'b'} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--accent)" /><stop offset="1" stopColor="var(--olive)" /></linearGradient>
        </defs>
        {ticks.map((t, i) => <g key={i}><line className="grid-line" x1={L} x2={W - R} y1={y(t)} y2={y(t)} /><text x={L - 10} y={y(t) + 4} textAnchor="end">{format(t)}</text></g>)}
        {data.map((d, i) => i % step === 0 && <text key={i} x={x(i)} y={H - 8} textAnchor="middle">{d.label}</text>)}
        {kind === 'area' ? (
          <>
            <path key={`a${data.length}`} className="area-in" d={`${line} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#${id})`} />
            <path key={`l${data.length}`} className="draw-line" pathLength={1} d={line} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" style={{ filter: 'drop-shadow(0 4px 8px color-mix(in srgb, var(--accent) 45%, transparent))' }} />
          </>
        ) : data.map((d, i) => <rect key={`${data.length}-${i}`} className="bar-in" style={{ ['--i' as string]: i }} x={x(i) - bw / 2} y={y(d.value)} width={bw} height={Math.max(0, y(0) - y(d.value))} rx="4" fill={hover === i ? 'var(--accent)' : `url(#${id}b)`} opacity={hover == null || hover === i ? 1 : 0.55} />)}
        {hp && kind === 'area' && <g><line x1={hp[0]} x2={hp[0]} y1={T} y2={H - B} stroke="var(--line-strong)" strokeDasharray="3 4" /><circle cx={hp[0]} cy={hp[1]} r="5.5" fill="var(--bg-elev)" stroke="var(--accent)" strokeWidth="3" /></g>}
      </svg>
      {hover != null && hp && (
        <div className="chart-tip glass" style={{ left: `${(hp[0] / W) * 100}%`, top: `${(hp[1] / H) * 100}%` }}>
          <b>{format(data[hover]!.value)}</b><div className="muted" style={{ fontSize: 11.5 }}>{data[hover]!.sub ?? data[hover]!.label}</div>
        </div>
      )}
    </div>
  )
}

export interface Slice { label: string; value: number; color: string }
export function Donut({ slices, size = 180, center }: { slices: Slice[]; size?: number; center?: { big: string; small: string } }) {
  const total = slices.reduce((s, x) => s + x.value, 0) || 1
  const mounted = useMounted()
  const r = 70, c = 2 * Math.PI * r
  let acc = 0
  return (
    <svg width={size} height={size} viewBox="0 0 180 180" role="img" aria-label={slices.map(s => `${s.label}: ${s.value}`).join(', ')}>
      <circle cx="90" cy="90" r={r} fill="none" stroke="var(--bg-sunk)" strokeWidth="20" />
      {slices.filter(s => s.value > 0).map(s => {
        const len = (s.value / total) * c, off = -acc; acc += len
        return <circle key={s.label} cx="90" cy="90" r={r} fill="none" stroke={s.color} strokeWidth="20" strokeDasharray={`${mounted ? Math.max(0, len - 3) : 0} ${c}`} strokeDashoffset={off} transform="rotate(-90 90 90)" strokeLinecap="butt" style={{ transition: 'stroke-dasharray 1.3s var(--ease-out) .25s' }} />
      })}
      {center && <><text x="90" y="88" textAnchor="middle" style={{ fontFamily: 'var(--font-display)', fontSize: 30, fill: 'var(--ink)' }}>{center.big}</text><text x="90" y="108" textAnchor="middle" style={{ fontSize: 11, fill: 'var(--ink-faint)' }}>{center.small}</text></>}
    </svg>
  )
}
