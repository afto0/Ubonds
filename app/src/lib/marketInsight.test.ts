import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildEtfForecast,
  buildMarketForecast,
  buildMarketInsight,
  buildMarketSummary,
  buildTenYearForecast,
} from './marketInsight'
import type { Period, TreasuryPoint } from '../types/bond'
import type { EtfQuote } from '../types/market'

const curve: TreasuryPoint[] = [
  { maturity: '2Y', years: 2, yield: 4.1, history: { '1D': 4.1, '1W': 4.08, '1M': 4, '1Y': 3.8 } },
  { maturity: '10Y', years: 10, yield: 4.5, history: { '1D': 4.48, '1W': 4.4, '1M': 4.2, '1Y': 4, } },
  { maturity: '30Y', years: 30, yield: 4.8, history: { '1D': 4.79, '1W': 4.77, '1M': 4.7, '1Y': 4.5 } },
]

function makeEtf(dailyReturn: number, points = 21): EtfQuote {
  const start = Date.UTC(2026, 0, 1)
  const history = Array.from({ length: points }, (_, index) => ({
    date: new Date(start + index * 86400000).toISOString().slice(0, 10),
    close: 100 * (1 + dailyReturn) ** index,
  }))
  const price = history.at(-1)?.close ?? 100
  return {
    symbol: 'TLT',
    name: 'Test Treasury ETF',
    currency: 'USD',
    exchange: 'NASDAQ',
    price,
    previousClose: price / (1 + dailyReturn),
    change: price - price / (1 + dailyReturn),
    changePercent: dailyReturn * 100,
    asOf: '2026-01-21T20:00:00Z',
    history,
    sourceUrl: 'https://example.com/TLT',
  }
}

function assertFiniteNumbers(value: unknown) {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `Non-finite forecast value: ${value}`)
  if (value && typeof value === 'object') Object.values(value).forEach(assertFiniteNumbers)
}

test('positive ETF trend produces a bounded upside scenario and factual summary', () => {
  const etf = makeEtf(0.002)
  const insight = buildMarketInsight({ points: curve, curveAsOf: '2026-01-21', period: '1W', etf })
  assert.equal(insight.forecast.horizonDays, 5)
  assert.equal(insight.forecast.etf?.direction, 'rise')
  assert.ok((insight.forecast.etf?.target ?? 0) > etf.price)
  assert.ok((insight.forecast.etf?.lower ?? 0) < (insight.forecast.etf?.target ?? 0))
  assert.ok((insight.forecast.etf?.upper ?? 0) > (insight.forecast.etf?.target ?? 0))
  assert.ok(insight.summary.includes('TLT'))
  assert.ok(insight.summary.includes('+10 bp'))
  assert.ok(insight.summary.includes('не доказывает причину'))
  assertFiniteNumbers(insight.forecast)
})

test('negative ETF trend produces a downside scenario', () => {
  const forecast = buildEtfForecast(makeEtf(-0.003))
  assert.ok(forecast)
  assert.equal(forecast.direction, 'fall')
  assert.ok(forecast.target < forecast.current)
  assert.ok(forecast.expectedReturnPercent < 0)
  assert.ok(forecast.dailyVolatilityPercent >= 0)
  assertFiniteNumbers(forecast)
})

test('constant ETF price stays flat without NaN or a zero-width corridor', () => {
  const forecast = buildEtfForecast(makeEtf(0))
  assert.ok(forecast)
  assert.equal(forecast.direction, 'flat')
  assert.equal(forecast.target, forecast.current)
  assert.equal(forecast.expectedReturnPercent, 0)
  assert.ok(forecast.lower < forecast.target && forecast.upper > forecast.target)
  assertFiniteNumbers(forecast)
})

test('missing ETF and insufficient history fail closed', () => {
  assert.equal(buildEtfForecast(null), null)
  assert.equal(buildEtfForecast(makeEtf(0.001, 5)), null)
  const forecast = buildMarketForecast(curve, null)
  assert.ok(forecast.tenYear)
  assert.equal(forecast.etf, null)
  const summary = buildMarketSummary({ points: curve, curveAsOf: '2026-01-21', period: '1D', etf: null })
  assert.ok(summary.includes('ценовая сноска по фонду не строится'))
})

test('summary follows the selected Treasury comparison period', () => {
  const daily = buildMarketSummary({ points: curve, curveAsOf: '2026-01-21', period: '1D', etf: null })
  const monthly = buildMarketSummary({ points: curve, curveAsOf: '2026-01-21', period: '1M', etf: null })
  assert.ok(daily.includes('+2 bp за 1D'))
  assert.ok(monthly.includes('+30 bp за 1M'))
  assert.ok(monthly.includes('+40 bp'))
})

test('Treasury momentum is capped before the five-day projection', () => {
  const extreme = curve.map((point) => point.maturity === '10Y'
    ? { ...point, history: { '1D': 0, '1W': 0, '1M': 0, '1Y': 0 } }
    : point)
  const forecast = buildTenYearForecast(extreme)
  assert.ok(forecast)
  assert.equal(forecast.dailyMomentumBp, 2)
  assert.ok(forecast.changeBp > 6 && forecast.changeBp < 7)
  assert.equal(forecast.upper - forecast.lower <= 0.7, true)
  assertFiniteNumbers(forecast)
})

test('incomplete Treasury history and malformed ETF points return no false precision', () => {
  const missingHistory = curve.map((point) => point.maturity === '10Y'
    ? { ...point, history: { '1D': 4.4 } as TreasuryPoint['history'] }
    : point)
  assert.equal(buildTenYearForecast(missingHistory), null)
  const malformed = makeEtf(0.001)
  malformed.history[2].close = Number.NaN
  malformed.history[3].close = Number.POSITIVE_INFINITY
  malformed.history[4].close = -10
  const forecast = buildMarketForecast(curve, malformed)
  assert.ok(forecast.tenYear)
  assertFiniteNumbers(forecast)
  for (const period of ['1D', '1W', '1M', '1Y'] as Period[]) {
    assertFiniteNumbers(buildMarketInsight({ points: curve, curveAsOf: null, period, etf: malformed }).forecast)
  }
})
