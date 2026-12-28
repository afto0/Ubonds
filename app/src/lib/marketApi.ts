import { z } from 'zod'
import type { EtfResponse, TreasuryCurveResponse } from '@/types/market'

const DEFAULT_API_BASE_URL = 'https://blbqm3ifp6uxs.kimi.place'

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL).replace(/\/$/, '')

const sourceSchema = z.object({
  name: z.string().min(1),
  url: z.url(),
  description: z.string(),
})

const treasuryPointSchema = z.object({
  maturity: z.enum(['1M', '3M', '6M', '1Y', '2Y', '3Y', '5Y', '7Y', '10Y', '20Y', '30Y']),
  years: z.number().positive(),
  yield: z.number().finite(),
  history: z.object({
    '1D': z.number().finite(),
    '1W': z.number().finite(),
    '1M': z.number().finite(),
    '1Y': z.number().finite(),
  }),
})

const treasuryCurveSchema = z.object({
  data: z.object({
    asOf: z.iso.date(),
    unit: z.literal('percent'),
    points: z.array(treasuryPointSchema).min(1),
  }),
  meta: z.object({
    dataMode: z.literal('official'),
    fetchedAt: z.iso.datetime(),
    cacheTtlSeconds: z.number().int().positive(),
    stale: z.boolean(),
    warning: z.string().optional(),
    source: sourceSchema,
  }),
})

const etfQuoteSchema = z.object({
  symbol: z.enum(['TLT', 'IEF', 'SHY', 'LQD', 'HYG', 'BND', 'AGG', 'GOVT', 'VCIT', 'VCSH']),
  name: z.string().min(1),
  currency: z.literal('USD'),
  exchange: z.string(),
  price: z.number().finite().positive(),
  previousClose: z.number().finite().positive(),
  change: z.number().finite(),
  changePercent: z.number().finite(),
  dayHigh: z.number().finite().optional(),
  dayLow: z.number().finite().optional(),
  volume: z.number().finite().optional(),
  fiftyTwoWeekHigh: z.number().finite().optional(),
  fiftyTwoWeekLow: z.number().finite().optional(),
  asOf: z.iso.datetime(),
  history: z.array(z.object({ date: z.iso.date(), close: z.number().finite().positive() })).max(63),
  sourceUrl: z.url(),
})

const etfResponseSchema = z.object({
  data: z.array(etfQuoteSchema),
  meta: z.object({
    dataMode: z.literal('market-delayed'),
    fetchedAt: z.iso.datetime(),
    cacheTtlSeconds: z.number().int().positive(),
    partial: z.boolean(),
    failures: z.array(z.object({ symbol: z.string(), code: z.string(), message: z.string() })),
    source: sourceSchema,
  }),
})

const errorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
})

async function request<T>(path: string, schema: z.ZodType<T>, signal: AbortSignal): Promise<T> {
  if (!API_BASE_URL) throw new Error('Адрес market-data API не настроен.')

  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: { Accept: 'application/json' },
    signal,
  })
  const body: unknown = await response.json().catch(() => null)

  if (!response.ok) {
    const parsedError = errorSchema.safeParse(body)
    const code = parsedError.success ? parsedError.data.error.code : `HTTP ${response.status}`
    throw new Error(`Market-data API: ${code}`)
  }

  const parsed = schema.safeParse(body)
  if (!parsed.success) throw new Error('Market-data API вернул ответ не по контракту.')
  return parsed.data
}

export function getTreasuryCurve(signal: AbortSignal): Promise<TreasuryCurveResponse> {
  return request(`/api/market/treasury-curve?year=${new Date().getUTCFullYear()}`, treasuryCurveSchema, signal)
}

export function getEtfQuotes(signal: AbortSignal): Promise<EtfResponse> {
  return request('/api/market/etfs?symbols=TLT,IEF,SHY,LQD,HYG,BND', etfResponseSchema, signal)
}
