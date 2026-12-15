import { downloadCSV } from '../lib/csv'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'

/** Toda descarga pasa por `recordExport` (auditoría y permisos) antes de generar el archivo. */
export function useExporter() {
  const { recordExport } = useStore()
  const { toast } = useUi()
  return (kind: 'clientes' | 'pedidos' | 'siigo' | 'inventario', filename: string, headers: string[], rows: (string | number)[][], label?: string): boolean => {
    const r = recordExport(kind, rows.length)
    if (!r.ok) { toast({ tone: 'error', title: 'No se pudo exportar', body: r.reason }); return false }
    downloadCSV(filename, headers, rows)
    toast({ tone: 'ok', title: label ?? 'CSV exportado', body: `${rows.length} filas` })
    return true
  }
}
