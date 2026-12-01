const cop = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
export const money = (n: number) => cop.format(n)
export const moneyShort = (n: number) => n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1).replace('.', ',')} M` : n >= 1000 ? `$${Math.round(n / 1000)} mil` : `$${n}`
export const num = (n: number) => new Intl.NumberFormat('es-CO').format(n)

export function relTime(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 45) return 'hace un momento'
  const m = Math.round(s / 60); if (m < 60) return `hace ${m} min`
  const h = Math.round(m / 60); if (h < 24) return `hace ${h} h`
  const d = Math.round(h / 24); if (d < 30) return `hace ${d} ${d === 1 ? 'día' : 'días'}`
  return new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })
}
export const dateShort = (iso: string) => new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })
export const dateTime = (iso: string) => new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const initials = (name: string) => name.split(' ').filter(Boolean).slice(0, 2).map(p => p[0]!.toUpperCase()).join('')
export const hoursSince = (iso: string, now = Date.now()) => (now - new Date(iso).getTime()) / 3_600_000
