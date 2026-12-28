import type { TreasuryPoint } from './bond'

export interface MarketSource {
  name: string
  url: string
  description: string
}

export interface TreasuryCurveResponse {
  data: {
    asOf: string
    unit: 'percent'
    points: TreasuryPoint[]
  }
  meta: {
    dataMode: 'official'
    fetchedAt: string
    cacheTtlSeconds: number
    stale: boolean
    warning?: string
    source: MarketSource
  }
}

export interface EtfHistoryPoint {
  date: string
  close: number
}

export interface EtfQuote {
  symbol: string
  name: string
  currency: 'USD'
  exchange: string
  price: number
  previousClose: number
  change: number
  changePercent: number
  dayHigh?: number
  dayLow?: number
  volume?: number
  fiftyTwoWeekHigh?: number
  fiftyTwoWeekLow?: number
  asOf: string
  history: EtfHistoryPoint[]
  sourceUrl: string
}

export interface EtfResponse {
  data: EtfQuote[]
  meta: {
    dataMode: 'market-delayed'
    fetchedAt: string
    cacheTtlSeconds: number
    partial: boolean
    failures: Array<{ symbol: string; code: string; message: string }>
    source: MarketSource
  }
}

export interface RemoteResource<T> {
  data: T | null
  loading: boolean
  error: string | null
}

export interface MarketData {
  curve: RemoteResource<TreasuryCurveResponse>
  etfs: RemoteResource<EtfResponse>
  refresh: () => void
}
