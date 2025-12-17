import { splitCsvLine } from './csv'

export type Metric = 'retailSales' | 'retailTransfers' | 'warehouseSales' | 'totalAll'

export const ALL_DRUG_TYPES_KEY = '__ALL__'

export type MonthlyTotals = {
  monthKey: string // YYYY-MM
  year: number
  month: number
  retailSales: number
  retailTransfers: number
  warehouseSales: number
}

export type WarehouseRetailDataset = {
  itemTypes: string[]
  suppliers: string[] // for optional UI use
  monthKeys: string[] // sorted
  totalsByItemType: Map<string, Map<string, MonthlyTotals>> // itemType -> monthKey -> totals
  rowCount: number
}

function toInt(s: string): number | null {
  const n = Number.parseInt(s, 10)
  return Number.isFinite(n) ? n : null
}

function toFloat(s: string): number {
  const n = Number.parseFloat(s)
  return Number.isFinite(n) ? n : 0
}

function monthKey(year: number, month: number) {
  return `${year}-${String(month).padStart(2, '0')}`
}

function upsertMonthly(
  map: Map<string, MonthlyTotals>,
  year: number,
  month: number,
  retailSales: number,
  retailTransfers: number,
  warehouseSales: number,
) {
  const key = monthKey(year, month)
  const existing =
    map.get(key) ??
    ({
      monthKey: key,
      year,
      month,
      retailSales: 0,
      retailTransfers: 0,
      warehouseSales: 0,
    } satisfies MonthlyTotals)

  existing.retailSales += retailSales
  existing.retailTransfers += retailTransfers
  existing.warehouseSales += warehouseSales
  map.set(key, existing)
}

export function parseWarehouseRetailSalesCsv(text: string): WarehouseRetailDataset {
  // Streaming-ish parse: iterate lines and only keep aggregated totals.
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  let lineStart = 0
  let header: string[] | null = null

  const itemTypeSet = new Set<string>()
  const supplierSet = new Set<string>()
  const monthSet = new Set<string>()
  const totalsByItemType = new Map<string, Map<string, MonthlyTotals>>()
  const allTypesByMonth = new Map<string, MonthlyTotals>()
  let rowCount = 0

  function processLine(line: string) {
    if (line.trim().length === 0) return
    const cols = splitCsvLine(line)
    if (!header) {
      header = cols
      return
    }
    rowCount++

    // Known schema columns (by name + fallback indices)
    const idx = (name: string, fallback: number) => {
      const i = header!.indexOf(name)
      return i >= 0 ? i : fallback
    }

    const year = toInt(cols[idx('YEAR', 0)] ?? '')
    const month = toInt(cols[idx('MONTH', 1)] ?? '')
    const supplier = (cols[idx('SUPPLIER', 2)] ?? '').trim()
    const itemType = (cols[idx('ITEM TYPE', 5)] ?? '').trim()
    const retailSales = toFloat(cols[idx('RETAIL SALES', 6)] ?? '0')
    const retailTransfers = toFloat(cols[idx('RETAIL TRANSFERS', 7)] ?? '0')
    const warehouseSales = toFloat(cols[idx('WAREHOUSE SALES', 8)] ?? '0')

    if (year == null || month == null || !itemType) return

    itemTypeSet.add(itemType)
    if (supplier) supplierSet.add(supplier)

    const mk = monthKey(year, month)
    monthSet.add(mk)

    const byMonth = totalsByItemType.get(itemType) ?? new Map<string, MonthlyTotals>()
    upsertMonthly(byMonth, year, month, retailSales, retailTransfers, warehouseSales)
    totalsByItemType.set(itemType, byMonth)

    // Also keep an "all types" series so the page truly graphs all data by default.
    upsertMonthly(allTypesByMonth, year, month, retailSales, retailTransfers, warehouseSales)
  }

  for (let i = 0; i <= normalized.length; i++) {
    const ch = normalized[i]
    if (ch === '\n' || i === normalized.length) {
      const line = normalized.slice(lineStart, i)
      processLine(line)
      lineStart = i + 1
    }
  }

  totalsByItemType.set(ALL_DRUG_TYPES_KEY, allTypesByMonth)
  const itemTypes = [ALL_DRUG_TYPES_KEY, ...Array.from(itemTypeSet).sort((a, b) => a.localeCompare(b))]
  const suppliers = Array.from(supplierSet).sort((a, b) => a.localeCompare(b))
  const monthKeys = Array.from(monthSet).sort((a, b) => a.localeCompare(b))

  return { itemTypes, suppliers, monthKeys, totalsByItemType, rowCount }
}

export function metricLabel(metric: Metric) {
  switch (metric) {
    case 'retailSales':
      return 'Retail Sales'
    case 'retailTransfers':
      return 'Retail Transfers'
    case 'warehouseSales':
      return 'Warehouse Sales'
    case 'totalAll':
      return 'Total (Retail + Transfers + Warehouse)'
  }
}

export function metricValue(t: MonthlyTotals, metric: Metric) {
  switch (metric) {
    case 'retailSales':
      return t.retailSales
    case 'retailTransfers':
      return t.retailTransfers
    case 'warehouseSales':
      return t.warehouseSales
    case 'totalAll':
      return t.retailSales + t.retailTransfers + t.warehouseSales
  }
}


