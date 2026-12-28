import type { Bond } from '@/types/bond'

export type ComparisonMode = 'indexed' | 'price'

export interface ComparisonChartPoint {
  label: string
  [bondId: string]: string | number
}

export const getHistoryChange = (bond: Bond) => {
  const first = bond.priceHistory[0]?.price
  const last = bond.priceHistory.at(-1)?.price
  if (!first || last === undefined) return 0
  return ((last - first) / first) * 100
}

export const buildComparisonChart = (selectedBonds: Bond[], mode: ComparisonMode): ComparisonChartPoint[] => {
  if (selectedBonds.length === 0) return []
  const length = Math.min(...selectedBonds.map((bond) => bond.priceHistory.length))

  return Array.from({ length }, (_, index) => {
    const point: ComparisonChartPoint = { label: selectedBonds[0].priceHistory[index].label }
    selectedBonds.forEach((bond) => {
      const price = bond.priceHistory[index].price
      const base = bond.priceHistory[0].price
      point[bond.id] = Number((mode === 'indexed' && base !== 0 ? (price / base) * 100 : price).toFixed(3))
    })
    return point
  })
}
