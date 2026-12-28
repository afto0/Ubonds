import { formatBp, formatDate, formatDateTime } from '@/lib/format'
import type { Period, TreasuryPoint } from '@/types/bond'
import type { EtfQuote } from '@/types/market'

export const FORECAST_HORIZON_DAYS = 5
export const MIN_ETF_HISTORY_POINTS = 6

const RECENT_WINDOW = 5
const MEDIUM_WINDOW = 20
const DAILY_DAMPING = 0.85
const EFFECTIVE_HORIZON = Array.from(
  { length: FORECAST_HORIZON_DAYS },
  (_, index) => DAILY_DAMPING ** (index + 1),
).reduce((sum, value) => sum + value, 0)

export type ForecastDirection = 'rise' | 'fall' | 'flat'

export interface RateForecast {
  current: number
  target: number
  lower: number
  upper: number
  changeBp: number
  dailyMomentumBp: number
  direction: ForecastDirection
}

export interface EtfForecast {
  symbol: string
  current: number
  target: number
  lower: number
  upper: number
  expectedReturnPercent: number
  dailyVolatilityPercent: number
  observations: number
  direction: ForecastDirection
}

export interface MarketForecast {
  horizonDays: number
  tenYear: RateForecast | null
  etf: EtfForecast | null
  assumptions: string[]
  invalidation: string
}

export interface MarketInsight {
  summary: string
  forecast: MarketForecast
}

interface MarketInsightInput {
  points: TreasuryPoint[]
  curveAsOf: string | null
  period: Period
  etf: EtfQuote | null
}

const clamp = (value: number, minimum: number, maximum: number) => Math.min(maximum, Math.max(minimum, value))
const isFinitePositive = (value: number) => Number.isFinite(value) && value > 0
const signedPercent = (value: number) => `${value > 0 ? '+' : ''}${value.toFixed(2)}%`

function mean(values: number[]) {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function sampleStandardDeviation(values: number[]) {
  if (values.length < 2) return 0
  const average = mean(values)
  return Math.sqrt(values.reduce((sum, value) => sum + (value - average) ** 2, 0) / (values.length - 1))
}

function direction(value: number, threshold: number): ForecastDirection {
  if (value > threshold) return 'rise'
  if (value < -threshold) return 'fall'
  return 'flat'
}

function validCloses(etf: EtfQuote) {
  const byDate = new Map<string, number>()
  for (const point of etf.history) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(point.date) && isFinitePositive(point.close)) byDate.set(point.date, point.close)
  }
  return [...byDate.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, close]) => ({ date, close }))
}

function recentPriceChange(etf: EtfQuote) {
  const closes = validCloses(etf)
  if (closes.length < 2) return null
  const recent = closes.slice(-(RECENT_WINDOW + 1))
  const first = recent[0]
  const last = recent.at(-1)
  if (!first || !last) return null
  return {
    percent: (last.close / first.close - 1) * 100,
    intervals: recent.length - 1,
  }
}

export function buildTenYearForecast(points: TreasuryPoint[]): RateForecast | null {
  const tenYear = points.find((point) => point.maturity === '10Y')
  if (!tenYear || !Number.isFinite(tenYear.yield)) return null

  const windows = [
    { previous: tenYear.history?.['1D'], days: 1, weight: 0.5 },
    { previous: tenYear.history?.['1W'], days: 5, weight: 0.35 },
    { previous: tenYear.history?.['1M'], days: 21, weight: 0.15 },
  ].filter((window): window is { previous: number; days: number; weight: number } => Number.isFinite(window.previous))
  if (windows.length < 2) return null

  const dailyChanges = windows.map((window) => (tenYear.yield - window.previous) * 100 / window.days)
  const totalWeight = windows.reduce((sum, window) => sum + window.weight, 0)
  const rawMomentum = windows.reduce((sum, window, index) => sum + dailyChanges[index] * window.weight, 0) / totalWeight
  const dailyMomentumBp = clamp(rawMomentum, -2, 2)
  const changeBp = dailyMomentumBp * EFFECTIVE_HORIZON
  const target = tenYear.yield + changeBp / 100
  const dispersion = sampleStandardDeviation(dailyChanges)
  const halfWidthBp = clamp(Math.max(4, 2 * dispersion * Math.sqrt(FORECAST_HORIZON_DAYS)), 4, 35)

  return {
    current: tenYear.yield,
    target,
    lower: target - halfWidthBp / 100,
    upper: target + halfWidthBp / 100,
    changeBp,
    dailyMomentumBp,
    direction: direction(changeBp, 0.5),
  }
}

export function buildEtfForecast(etf: EtfQuote | null): EtfForecast | null {
  if (!etf || !isFinitePositive(etf.price)) return null
  const closes = validCloses(etf).slice(-(MEDIUM_WINDOW + 1))
  if (closes.length < MIN_ETF_HISTORY_POINTS) return null

  const logReturns = closes.slice(1).map((point, index) => Math.log(point.close / closes[index].close))
  if (logReturns.length < RECENT_WINDOW || logReturns.some((value) => !Number.isFinite(value))) return null

  const averageReturn = mean(logReturns)
  const recentReturn = mean(logReturns.slice(-RECENT_WINDOW))
  const volatility = sampleStandardDeviation(logReturns)
  const momentumLimit = Math.min(0.015, Math.max(0.001, 1.5 * volatility))
  const dailyLogReturn = clamp(0.65 * recentReturn + 0.35 * averageReturn, -momentumLimit, momentumLimit)
  const target = etf.price * Math.exp(dailyLogReturn * EFFECTIVE_HORIZON)
  const expectedReturnPercent = (target / etf.price - 1) * 100
  const halfWidthLog = Math.max(0.005, 1.28 * volatility * Math.sqrt(FORECAST_HORIZON_DAYS))

  return {
    symbol: etf.symbol,
    current: etf.price,
    target,
    lower: target * Math.exp(-halfWidthLog),
    upper: target * Math.exp(halfWidthLog),
    expectedReturnPercent,
    dailyVolatilityPercent: volatility * 100,
    observations: logReturns.length,
    direction: direction(expectedReturnPercent, 0.25),
  }
}

export function buildMarketSummary({ points, curveAsOf, period, etf }: MarketInsightInput) {
  const twoYear = points.find((point) => point.maturity === '2Y')
  const tenYear = points.find((point) => point.maturity === '10Y')
  let rateText = 'Для сноски по ставкам недостаточно точек US 2Y и US 10Y.'
  let tenYearChangeBp: number | null = null

  if (twoYear && tenYear && Number.isFinite(tenYear.history?.[period])) {
    tenYearChangeBp = (tenYear.yield - tenYear.history[period]) * 100
    const slopeBp = (tenYear.yield - twoYear.yield) * 100
    const dateText = curveAsOf ? ` на ${formatDate(curveAsOf)}` : ' на демонстрационную дату'
    rateText = `US 10Y${dateText}: ${formatBp(tenYearChangeBp)} за ${period}; наклон 2Y–10Y — ${formatBp(slopeBp)}.`
  }

  let etfText = 'Задержанные котировки ETF недоступны, поэтому ценовая сноска по фонду не строится.'
  let etfDailyChange: number | null = null
  if (etf && isFinitePositive(etf.price) && isFinitePositive(etf.previousClose)) {
    etfDailyChange = (etf.price / etf.previousClose - 1) * 100
    const recent = recentPriceChange(etf)
    const recentText = recent
      ? ` и ${signedPercent(recent.percent)} за ${recent.intervals} последних торговых интервалов`
      : '; краткосрочный тренд не рассчитан из-за нехватки истории'
    etfText = `${etf.symbol}: ${signedPercent(etfDailyChange)} за день${recentText}; данные на ${formatDateTime(etf.asOf)} с задержкой.`
  }

  let interpretation = 'Динамика ETF также зависит от купонов, кредитных спредов и ликвидности; совпадение движений не доказывает причину.'
  if (tenYearChangeBp !== null && etfDailyChange !== null) {
    if (tenYearChangeBp > 0 && etfDailyChange < 0) {
      interpretation = 'Рост доходности и снижение ETF согласуются с обратной связью ставок и цен, но не доказывают единственную причину движения.'
    } else if (tenYearChangeBp < 0 && etfDailyChange > 0) {
      interpretation = 'Снижение доходности и рост ETF совместимы с обратной связью ставок и цен; влияние спредов и потоков отдельно не оценивается.'
    }
  }

  return `${rateText} ${etfText} ${interpretation}`
}

export function buildMarketForecast(points: TreasuryPoint[], etf: EtfQuote | null): MarketForecast {
  const tenYear = buildTenYearForecast(points)
  const etfForecast = buildEtfForecast(etf)
  const assumptions: string[] = []
  if (tenYear) assumptions.push('US 10Y: взвешенный импульс 1D/1W/1M с затуханием и ограничением ±2 б.п. в день.')
  if (etfForecast) assumptions.push(`${etfForecast.symbol}: 65% краткосрочного и 35% среднего импульса логарифмической доходности за ${etfForecast.observations} интервалов; коридор зависит от дневной волатильности.`)
  assumptions.push('Сохраняется режим последних наблюдений; макрособытия, выплаты, кредитные спреды и потоки капитала отдельно не моделируются.')

  return {
    horizonDays: FORECAST_HORIZON_DAYS,
    tenYear,
    etf: etfForecast,
    assumptions,
    invalidation: tenYear || etfForecast
      ? 'Пересчитать при поступлении новых данных или выходе фактического значения за модельный коридор.'
      : 'Сценарий не построен: недостаточно валидных наблюдений Treasury и ETF.',
  }
}

export function buildMarketInsight(input: MarketInsightInput): MarketInsight {
  return {
    summary: buildMarketSummary(input),
    forecast: buildMarketForecast(input.points, input.etf),
  }
}
