import { useEffect, useMemo, useState } from 'react'
import { parseWarehouseRetailSalesCsv } from '../utils/warehouseRetail'
import type { WarehouseRetailDataset } from '../utils/warehouseRetail'

type LoadState =
  | { status: 'idle' | 'loading' }
  | { status: 'error'; error: string }
  | { status: 'success'; dataset: WarehouseRetailDataset }

export function useWarehouseRetailData() {
  const [state, setState] = useState<LoadState>({ status: 'idle' })

  useEffect(() => {
    let cancelled = false
    async function run() {
      try {
        setState({ status: 'loading' })
        const res = await fetch('/data/warehouse_retail_sales.csv')
        if (!res.ok) throw new Error(`Failed to load dataset: ${res.status}`)
        const text = await res.text()
        // Parsing 300k rows takes a moment — keep UI responsive by doing it once here.
        const dataset = parseWarehouseRetailSalesCsv(text)
        if (!cancelled) setState({ status: 'success', dataset })
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Unknown error'
        if (!cancelled) setState({ status: 'error', error: msg })
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [])

  return useMemo(() => state, [state])
}


