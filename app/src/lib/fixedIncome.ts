import type { BondType, CashFlow, FixedCall } from '@/types/bond'

export type DayCountConvention = 'ACT/ACT ICMA' | '30/360 US'
export type CalculationStatus = 'ok' | 'matured' | 'invalid'

export interface FixedIncomeTerms {
  type: BondType
  coupon: number
  couponFrequency: number
  cleanPrice: number
  maturityDate: string
  callable: boolean
  callSchedule?: FixedCall[]
}

export interface BondMetrics {
  status: CalculationStatus
  settlementDate: string
  previousCouponDate: string | null
  nextCouponDate: string | null
  accruedInterest: number | null
  dirtyPrice: number | null
  ytm: number | null
  ytw: number | null
  ytwDate: string | null
  macaulayDuration: number | null
  modifiedDuration: number | null
  convexity: number | null
  dayCountConvention: DayCountConvention
  cashFlows: CashFlow[]
}

export interface TotalReturnMetrics {
  settlementDate: string
  horizonDate: string
  horizonYears: number
  initialInvestment: number
  couponIncome: number
  redemptionIncome: number
  reinvestmentIncome: number
  terminalValue: number
  endingValue: number
  totalReturnPercent: number
  annualizedReturnPercent: number
  reinvestmentYield: number
  terminalYield: number
}

interface CouponSchedule {
  previousCouponDate: string
  nextCouponDate: string | null
  couponDates: string[]
  futureCouponDates: string[]
  accruedFraction: number
  remainingFraction: number
  cashFlows: CashFlow[]
}

const DAY_MS = 86_400_000
const round = (value: number, digits = 10) => Number(value.toFixed(digits))

export const getDayCountConvention = (type: BondType): DayCountConvention =>
  type === 'Treasury' || type === 'TIPS' ? 'ACT/ACT ICMA' : '30/360 US'

export const getUtcToday = () => new Date().toISOString().slice(0, 10)

export function isValidUtcDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const timestamp = Date.UTC(year, month - 1, day)
  const date = new Date(timestamp)
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

const timestamp = (value: string) => Date.parse(`${value}T00:00:00Z`)

export function addMonthsUtc(value: string, months: number) {
  if (!isValidUtcDate(value) || !Number.isInteger(months)) throw new Error('Invalid UTC date or month offset')
  const source = new Date(timestamp(value))
  const year = source.getUTCFullYear()
  const month = source.getUTCMonth()
  const day = source.getUTCDate()
  const targetMonthIndex = month + months
  const targetYear = year + Math.floor(targetMonthIndex / 12)
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12
  const lastDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate()
  return new Date(Date.UTC(targetYear, normalizedMonth, Math.min(day, lastDay))).toISOString().slice(0, 10)
}

export function addYearsUtc(value: string, years: number) {
  return addMonthsUtc(value, years * 12)
}

function isLastDayOfFebruary(value: string) {
  const date = new Date(timestamp(value))
  return date.getUTCMonth() === 1 && date.getUTCDate() === new Date(Date.UTC(date.getUTCFullYear(), 2, 0)).getUTCDate()
}

function days30_360(start: string, end: string) {
  const first = new Date(timestamp(start))
  const second = new Date(timestamp(end))
  let firstDay = first.getUTCDate()
  let secondDay = second.getUTCDate()
  if (isLastDayOfFebruary(start)) firstDay = 30
  if (isLastDayOfFebruary(end) && firstDay === 30) secondDay = 30
  if (firstDay === 31) firstDay = 30
  if (secondDay === 31 && firstDay === 30) secondDay = 30
  return 360 * (second.getUTCFullYear() - first.getUTCFullYear())
    + 30 * (second.getUTCMonth() - first.getUTCMonth())
    + secondDay - firstDay
}

function periodFraction(start: string, end: string, target: string, convention: DayCountConvention) {
  const denominator = convention === '30/360 US'
    ? days30_360(start, end)
    : (timestamp(end) - timestamp(start)) / DAY_MS
  const numerator = convention === '30/360 US'
    ? days30_360(start, target)
    : (timestamp(target) - timestamp(start)) / DAY_MS
  return denominator > 0 ? numerator / denominator : 0
}

function validateTerms(terms: FixedIncomeTerms, settlementDate: string) {
  return isValidUtcDate(terms.maturityDate)
    && isValidUtcDate(settlementDate)
    && Number.isFinite(terms.coupon)
    && terms.coupon >= 0
    && Number.isInteger(terms.couponFrequency)
    && terms.couponFrequency >= 1
    && terms.couponFrequency <= 12
    && Number.isFinite(terms.cleanPrice)
    && terms.cleanPrice > 0
}

function invalidMetrics(settlementDate: string, terms: FixedIncomeTerms, status: CalculationStatus): BondMetrics {
  return {
    status,
    settlementDate,
    previousCouponDate: null,
    nextCouponDate: null,
    accruedInterest: null,
    dirtyPrice: null,
    ytm: null,
    ytw: null,
    ytwDate: null,
    macaulayDuration: null,
    modifiedDuration: null,
    convexity: null,
    dayCountConvention: getDayCountConvention(terms.type),
    cashFlows: [],
  }
}

function buildCouponSchedule(terms: FixedIncomeTerms, settlementDate: string): CouponSchedule | null {
  if (!validateTerms(terms, settlementDate) || settlementDate >= terms.maturityDate) return null
  const convention = getDayCountConvention(terms.type)
  const monthsPerCoupon = 12 / terms.couponFrequency
  if (!Number.isInteger(monthsPerCoupon)) return null

  const futureCouponDates: string[] = []
  let previousCouponDate = terms.maturityDate
  for (let index = 0; index <= 1200; index += 1) {
    const date = addMonthsUtc(terms.maturityDate, -index * monthsPerCoupon)
    if (date > settlementDate) futureCouponDates.push(date)
    if (date <= settlementDate) {
      previousCouponDate = date
      break
    }
  }
  futureCouponDates.reverse()
  const nextCouponDate = futureCouponDates[0] ?? null
  if (!nextCouponDate) return null

  const accruedFraction = Math.min(1, Math.max(0, periodFraction(
    previousCouponDate,
    nextCouponDate,
    settlementDate,
    convention,
  )))
  const couponAmount = terms.coupon / terms.couponFrequency
  const cashFlows: CashFlow[] = [
    ...futureCouponDates.map((date) => ({ date, amount: couponAmount, kind: 'Купон' as const })),
    { date: terms.maturityDate, amount: 100, kind: 'Погашение' as const },
  ]

  return {
    previousCouponDate,
    nextCouponDate,
    couponDates: [previousCouponDate, ...futureCouponDates],
    futureCouponDates,
    accruedFraction,
    remainingFraction: 1 - accruedFraction,
    cashFlows,
  }
}

function timeInCouponPeriods(targetDate: string, schedule: CouponSchedule, convention: DayCountConvention) {
  const dates = schedule.couponDates
  if (targetDate === dates[0]) return -schedule.accruedFraction
  for (let index = 0; index < dates.length; index += 1) {
    if (targetDate === dates[index]) return schedule.remainingFraction + index - 1
    if (index < dates.length - 1 && targetDate > dates[index] && targetDate < dates[index + 1]) {
      const fraction = periodFraction(dates[index], dates[index + 1], targetDate, convention)
      return index === 0
        ? fraction - schedule.accruedFraction
        : schedule.remainingFraction + index - 1 + fraction
    }
  }
  return null
}

function presentValue(
  annualYieldPercent: number,
  terms: FixedIncomeTerms,
  schedule: CouponSchedule,
  flows: CashFlow[],
) {
  const periodicRate = 1 + annualYieldPercent / (100 * terms.couponFrequency)
  if (periodicRate <= 0) return Number.POSITIVE_INFINITY
  const convention = getDayCountConvention(terms.type)
  return flows.reduce((sum, flow) => {
    const periods = timeInCouponPeriods(flow.date, schedule, convention)
    if (periods === null || periods <= 0) return sum
    return sum + flow.amount / Math.pow(periodicRate, periods)
  }, 0)
}

export function solveYieldToMaturity(
  terms: FixedIncomeTerms,
  settlementDate: string,
  flows?: CashFlow[],
  dirtyPrice = terms.cleanPrice,
) {
  const schedule = buildCouponSchedule(terms, settlementDate)
  if (!schedule || !Number.isFinite(dirtyPrice) || dirtyPrice <= 0) return null
  const targetFlows = flows ?? schedule.cashFlows
  if (targetFlows.length === 0) return null

  const objective = (annualYield: number) => presentValue(annualYield, terms, schedule, targetFlows) - dirtyPrice
  let low = -100 * terms.couponFrequency + 0.000001
  let high = 100
  let lowValue = objective(low)
  let highValue = objective(high)
  if (!Number.isFinite(lowValue) || !Number.isFinite(highValue)) return null

  while (lowValue < 0 && low > -100 * terms.couponFrequency + 0.00001) {
    low = Math.max(-100 * terms.couponFrequency + 0.000001, low - 100 * terms.couponFrequency)
    lowValue = objective(low)
  }
  while (highValue > 0 && high < 1_000_000) {
    high *= 2
    highValue = objective(high)
  }
  if (lowValue < 0 || highValue > 0) return null

  for (let iteration = 0; iteration < 180; iteration += 1) {
    const middle = (low + high) / 2
    const value = objective(middle)
    if (Math.abs(value) < 1e-11) return round(middle, 10)
    if (value > 0) low = middle
    else high = middle
  }
  const result = (low + high) / 2
  return Number.isFinite(result) ? round(result, 10) : null
}

function riskMetrics(terms: FixedIncomeTerms, schedule: CouponSchedule, dirtyPrice: number, ytm: number) {
  const periodicRate = 1 + ytm / (100 * terms.couponFrequency)
  const convention = getDayCountConvention(terms.type)
  let macaulayWeightedPv = 0
  let convexityWeightedPv = 0

  for (const flow of schedule.cashFlows) {
    const periods = timeInCouponPeriods(flow.date, schedule, convention)
    if (periods === null || periods <= 0) continue
    const pv = flow.amount / Math.pow(periodicRate, periods)
    macaulayWeightedPv += pv * periods / terms.couponFrequency
    convexityWeightedPv += pv * periods * (periods + 1)
  }

  const macaulayDuration = macaulayWeightedPv / dirtyPrice
  const modifiedDuration = macaulayDuration / periodicRate
  const convexity = convexityWeightedPv
    / (dirtyPrice * terms.couponFrequency ** 2 * periodicRate ** 2)
  return {
    macaulayDuration: round(macaulayDuration),
    modifiedDuration: round(modifiedDuration),
    convexity: round(convexity),
  }
}

function callFlows(schedule: CouponSchedule, call: FixedCall) {
  const coupons = schedule.cashFlows.filter((flow) => flow.kind === 'Купон' && flow.date <= call.date)
  return [...coupons, { date: call.date, amount: call.price, kind: 'Погашение' as const }]
}

export function calculateBondMetrics(terms: FixedIncomeTerms, settlementDate: string): BondMetrics {
  if (!validateTerms(terms, settlementDate)) return invalidMetrics(settlementDate, terms, 'invalid')
  const schedule = buildCouponSchedule(terms, settlementDate)
  if (!schedule) return invalidMetrics(settlementDate, terms, 'matured')

  const convention = getDayCountConvention(terms.type)
  const accruedInterest = terms.coupon / terms.couponFrequency * schedule.accruedFraction
  const dirtyPrice = terms.cleanPrice + accruedInterest
  const ytm = solveYieldToMaturity(terms, settlementDate, schedule.cashFlows, dirtyPrice)
  if (ytm === null) return invalidMetrics(settlementDate, terms, 'invalid')

  const yieldScenarios = [{ date: terms.maturityDate, yield: ytm }]
  for (const call of terms.callSchedule ?? []) {
    if (!isValidUtcDate(call.date) || call.date <= settlementDate || call.date >= terms.maturityDate) continue
    if (!Number.isFinite(call.price) || call.price <= 0) continue
    const yieldToCall = solveYieldToMaturity(terms, settlementDate, callFlows(schedule, call), dirtyPrice)
    if (yieldToCall !== null) yieldScenarios.push({ date: call.date, yield: yieldToCall })
  }
  const hasUnknownCallTerms = terms.callable && terms.callSchedule === undefined
  const worst = hasUnknownCallTerms
    ? null
    : yieldScenarios.reduce((current, scenario) => scenario.yield < current.yield ? scenario : current)
  const risk = riskMetrics(terms, schedule, dirtyPrice, ytm)

  return {
    status: 'ok',
    settlementDate,
    previousCouponDate: schedule.previousCouponDate,
    nextCouponDate: schedule.nextCouponDate,
    accruedInterest: round(accruedInterest),
    dirtyPrice: round(dirtyPrice),
    ytm: round(ytm),
    ytw: worst?.yield ?? null,
    ytwDate: worst?.date ?? null,
    ...risk,
    dayCountConvention: convention,
    cashFlows: schedule.cashFlows,
  }
}

export function calculateTotalReturn(
  terms: FixedIncomeTerms,
  settlementDate: string,
  horizonYears = 1,
  reinvestmentYield?: number,
  terminalYield?: number,
): TotalReturnMetrics | null {
  const metrics = calculateBondMetrics(terms, settlementDate)
  if (metrics.status !== 'ok' || metrics.dirtyPrice === null || metrics.ytm === null) return null
  if (!Number.isFinite(horizonYears) || horizonYears <= 0 || !Number.isInteger(horizonYears * 12)) return null
  const horizonDate = addYearsUtc(settlementDate, horizonYears)
  if (horizonDate <= settlementDate) return null
  const reinvestment = reinvestmentYield ?? metrics.ytm
  const terminal = terminalYield ?? metrics.ytm
  const periodicReinvestmentRate = 1 + reinvestment / (100 * terms.couponFrequency)
  if (!Number.isFinite(reinvestment) || !Number.isFinite(terminal) || periodicReinvestmentRate <= 0) return null

  const received = metrics.cashFlows.filter((flow) => flow.date <= horizonDate)
  const couponIncome = received.filter((flow) => flow.kind === 'Купон').reduce((sum, flow) => sum + flow.amount, 0)
  const redemptionIncome = received.filter((flow) => flow.kind === 'Погашение').reduce((sum, flow) => sum + flow.amount, 0)
  const initialSchedule = buildCouponSchedule(terms, settlementDate)
  if (!initialSchedule) return null
  const horizonPeriods = timeInCouponPeriods(horizonDate, initialSchedule, metrics.dayCountConvention)
  const receivedFutureValue = received.reduce((sum, flow) => {
    const flowPeriods = timeInCouponPeriods(flow.date, initialSchedule, metrics.dayCountConvention)
    const reinvestmentPeriods = flowPeriods !== null && horizonPeriods !== null
      ? Math.max(0, horizonPeriods - flowPeriods)
      : (timestamp(horizonDate) - timestamp(flow.date)) / (365.25 * DAY_MS) * terms.couponFrequency
    return sum + flow.amount * Math.pow(periodicReinvestmentRate, reinvestmentPeriods)
  }, 0)

  const horizonSchedule = buildCouponSchedule(terms, horizonDate)
  const terminalValue = horizonSchedule
    ? presentValue(terminal, terms, horizonSchedule, horizonSchedule.cashFlows)
    : 0
  if (!Number.isFinite(terminalValue)) return null
  const endingValue = receivedFutureValue + terminalValue
  const totalReturnPercent = (endingValue / metrics.dirtyPrice - 1) * 100
  const annualizedReturnPercent = (Math.pow(endingValue / metrics.dirtyPrice, 1 / horizonYears) - 1) * 100
  if (![endingValue, totalReturnPercent, annualizedReturnPercent].every(Number.isFinite)) return null

  return {
    settlementDate,
    horizonDate,
    horizonYears,
    initialInvestment: round(metrics.dirtyPrice),
    couponIncome: round(couponIncome),
    redemptionIncome: round(redemptionIncome),
    reinvestmentIncome: round(receivedFutureValue - couponIncome - redemptionIncome),
    terminalValue: round(terminalValue),
    endingValue: round(endingValue),
    totalReturnPercent: round(totalReturnPercent),
    annualizedReturnPercent: round(annualizedReturnPercent),
    reinvestmentYield: reinvestment,
    terminalYield: terminal,
  }
}

export function approximateStressedPrice(
  cleanPrice: number,
  modifiedDuration: number,
  convexity: number,
  shockBp: number,
) {
  const yieldChange = shockBp / 10_000
  const priceChange = -modifiedDuration * yieldChange + 0.5 * convexity * yieldChange ** 2
  return Math.max(0, cleanPrice * (1 + priceChange))
}
