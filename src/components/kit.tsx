import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Info, X, XCircle, Inbox } from 'lucide-react'
import { STATUS_LABEL } from '../lib/perms'
import { initials } from '../lib/format'
import type { Status } from '../lib/types'
import { useUi } from '../state/ui'

export const StatusBadge = ({ status }: { status: Status }) => <span className={`badge s-${status}`}>{STATUS_LABEL[status]}</span>
export const Avatar = ({ name, small }: { name: string; small?: boolean }) => <span className={`avatar${small ? ' sm' : ''}`} aria-hidden="true">{initials(name)}</span>

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)} />
}

export function Empty({ title, body, icon }: { title: string; body?: string; icon?: ReactNode }) {
  return <div className="empty">{icon ?? <Inbox />}<h3>{title}</h3>{body && <p>{body}</p>}</div>
}

/** true un fotograma después de montar: permite animar de 0 al valor final. */
export function useMounted() {
  const [m, setM] = useState(false)
  useEffect(() => { const id = requestAnimationFrame(() => setM(true)); return () => cancelAnimationFrame(id) }, [])
  return m
}

/** Número que cuenta hasta su valor (respeta reduced-motion). */
export function useCountUp(value: number, ms = 900) {
  const { reduceMotion } = useUi()
  const [v, setV] = useState(reduceMotion ? value : 0)
  const from = useRef(0)
  useEffect(() => {
    if (reduceMotion) { setV(value); return }
    const start = performance.now(), a = from.current
    let raf = 0
    const tick = (t: number) => { const p = Math.min(1, (t - start) / ms); const e = 1 - Math.pow(1 - p, 4); setV(a + (value - a) * e); if (p < 1) raf = requestAnimationFrame(tick); else from.current = value }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, ms, reduceMotion])
  return v
}

/** Atrapa el foco dentro de un contenedor, cierra con Esc y devuelve el foco al cerrar. */
export function useDialogA11y(ref: React.RefObject<HTMLElement | null>, onClose: () => void) {
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const el = ref.current
    const focusables = () => [...(el?.querySelectorAll<HTMLElement>('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])') ?? [])].filter(x => !x.hasAttribute('disabled'))
    ;(focusables()[0] ?? el)?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
      if (e.key === 'Tab') {
        const f = focusables(); if (!f.length) return
        const first = f[0]!, last = f[f.length - 1]!
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('keydown', key); prev?.focus?.() }
  }, [ref, onClose])
}

export function Drawer({ onClose, title, eyebrow, aside, children, footer }: { onClose: () => void; title: ReactNode; eyebrow?: ReactNode; aside?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  useDialogA11y(ref, onClose)
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : 'Detalle'} ref={ref} tabIndex={-1}>
        <header className="drawer-head glass-liquid">
          <div style={{ minWidth: 0, flex: 1 }}>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h2 className="ellipsis" style={{ viewTransitionName: 'shared-title' } as React.CSSProperties}>{title}</h2></div>
          {aside}
          <button className="icon-btn bordered" onClick={onClose} aria-label="Cerrar"><X /></button>
        </header>
        <div className="drawer-body">{children}</div>
        {footer && <footer className="drawer-foot">{footer}</footer>}
      </aside>
    </>
  )
}

export function ConfirmDialog() {
  const { dialog } = useUi()
  const ref = useRef<HTMLDivElement>(null)
  if (!dialog) return null
  return <ConfirmInner key={dialog.title} dialog={dialog} refEl={ref} />
}
function ConfirmInner({ dialog, refEl }: { dialog: NonNullable<ReturnType<typeof useUi>['dialog']>; refEl: React.RefObject<HTMLDivElement | null> }) {
  useDialogA11y(refEl, () => dialog.resolve(false))
  return (
    <>
      <div className="scrim" style={{ zIndex: 69 }} onClick={() => dialog.resolve(false)} />
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dlg-t" ref={refEl} tabIndex={-1}>
        <h2 id="dlg-t">{dialog.title}</h2>
        {dialog.body && <p>{dialog.body}</p>}
        <div className="row">
          <button className="btn" onClick={() => dialog.resolve(false)}>Volver</button>
          <button className={`btn ${dialog.tone === 'danger' ? 'btn-danger solid' : 'btn-primary'}`} onClick={() => dialog.resolve(true)}>{dialog.confirmLabel ?? 'Confirmar'}</button>
        </div>
      </div>
    </>
  )
}

const TONE = { ok: { c: 'var(--ok)', I: CheckCircle2 }, info: { c: 'var(--info)', I: Info }, warn: { c: 'var(--warn)', I: AlertTriangle }, error: { c: 'var(--bad)', I: XCircle } } as const
export function Toasts() {
  const { toasts, dismiss, openOrder } = useUi()
  return (
    <div className="toasts" role="region" aria-label="Avisos" aria-live="polite">
      {toasts.map(t => {
        const { c, I } = TONE[t.tone]
        return (
          <div key={t.id} className="toast glass glass-liquid" style={{ ['--c' as string]: c }}>
            <span className="ic"><I /></span>
            <div style={{ minWidth: 0 }}>
              <b>{t.title}</b>{t.body && <span>{t.body}</span>}
              {t.orderId && <div style={{ marginTop: 8 }}><button className="btn btn-sm" onClick={() => { openOrder(t.orderId!); dismiss(t.id) }}>Ver pedido</button></div>}
            </div>
            <button className="x" onClick={() => dismiss(t.id)} aria-label="Cerrar aviso"><X size={16} /></button>
          </div>
        )
      })}
    </div>
  )
}

export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return <div className="page-head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{children && <div className="actions">{children}</div>}</div>
}
