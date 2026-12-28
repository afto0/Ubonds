import assert from 'node:assert/strict'
import test from 'node:test'
import {
  approximateStressedPrice,
  calculateBondMetrics,
  calculateTotalReturn,
  isValidUtcDate,
  solveYieldToMaturity,
} from './fixedIncome'
import type { FixedIncomeTerms } from './fixedIncome'

const treasury: FixedIncomeTerms = {
  type: 'Treasury',
  coupon: 5,
  couponFrequency: 2,
  cleanPrice: 100,
  maturityDate: '2030-06-30',
  callable: false,
}

const closeTo = (actual: number | null, expected: number, tolerance = 1e-7) => {
  assert.ok(actual !== null, 'Expected a finite result')
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected}`)
}

test('strict UTC validation rejects impossible dates', () => {
  assert.equal(isValidUtcDate('2028-02-29'), true)
  assert.equal(isValidUtcDate('2027-02-29'), false)
  assert.equal(isValidUtcDate('2027-13-01'), false)
})

test('par bond on a coupon date yields its coupon and has zero accrued interest', () => {
  const metrics = calculateBondMetrics(treasury, '2026-06-30')
  assert.equal(metrics.status, 'ok')
  closeTo(metrics.ytm, 5)
  closeTo(metrics.ytw, 5)
  closeTo(metrics.accruedInterest, 0)
  closeTo(metrics.dirtyPrice, 100)
  assert.equal(metrics.previousCouponDate, '2026-06-30')
  assert.equal(metrics.nextCouponDate, '2026-12-30')
})

test('full schedule contains every coupon and a separate principal redemption', () => {
  const metrics = calculateBondMetrics(treasury, '2026-06-30')
  assert.equal(metrics.cashFlows.filter((flow) => flow.kind === 'Купон').length, 8)
  assert.equal(metrics.cashFlows.filter((flow) => flow.kind === 'Погашение').length, 1)
  assert.equal(metrics.cashFlows.at(-1)?.date, '2030-06-30')
  assert.equal(metrics.cashFlows.at(-1)?.amount, 100)
})

test('ACT/ACT ICMA accrued interest matches elapsed coupon days', () => {
  const metrics = calculateBondMetrics(treasury, '2026-08-30')
  closeTo(metrics.accruedInterest, 2.5 * 61 / 183)
  closeTo(metrics.dirtyPrice, 100 + 2.5 * 61 / 183)
})

test('30/360 US accrued interest uses the corporate convention', () => {
  const corporate = { ...treasury, type: 'Corporate', callable: false } as const
  const metrics = calculateBondMetrics(corporate, '2026-08-30')
  assert.equal(metrics.dayCountConvention, '30/360 US')
  closeTo(metrics.accruedInterest, 2.5 * 60 / 180)
})

test('YTW is the minimum of maturity and explicit fixed-call scenarios', () => {
  const callable: FixedIncomeTerms = {
    ...treasury,
    type: 'Corporate',
    cleanPrice: 105,
    callable: true,
    callSchedule: [{ date: '2027-06-30', price: 100 }],
  }
  const metrics = calculateBondMetrics(callable, '2026-06-30')
  const callFlows = metrics.cashFlows
    .filter((flow) => flow.kind === 'Купон' && flow.date <= '2027-06-30')
    .concat({ date: '2027-06-30', amount: 100, kind: 'Погашение' })
  const callYield = solveYieldToMaturity(callable, '2026-06-30', callFlows, metrics.dirtyPrice ?? undefined)
  assert.ok(metrics.ytm !== null && metrics.ytw !== null)
  closeTo(metrics.ytw, Math.min(metrics.ytm, callYield ?? Number.POSITIVE_INFINITY))
  assert.equal(metrics.ytwDate, '2027-06-30')
})

test('unknown callable terms produce unavailable YTW instead of copying YTM', () => {
  const metrics = calculateBondMetrics({ ...treasury, type: 'Corporate', callable: true }, '2026-06-30')
  assert.ok(metrics.ytm !== null)
  assert.equal(metrics.ytw, null)
  assert.equal(metrics.ytwDate, null)
})

test('Macaulay, modified duration and convexity are finite and ordered', () => {
  const metrics = calculateBondMetrics(treasury, '2026-06-30')
  assert.ok((metrics.macaulayDuration ?? 0) > 0)
  assert.ok((metrics.modifiedDuration ?? 0) > 0)
  assert.ok((metrics.convexity ?? 0) > 0)
  assert.ok((metrics.modifiedDuration ?? 0) < (metrics.macaulayDuration ?? 0))
})

test('one-year total return with unchanged yield matches periodic compounding', () => {
  const result = calculateTotalReturn(treasury, '2026-06-30', 1, 5, 5)
  assert.ok(result)
  closeTo(result.totalReturnPercent, ((1 + 0.05 / 2) ** 2 - 1) * 100, 1e-6)
  closeTo(result.couponIncome, 5)
  assert.ok(result.reinvestmentIncome > 0)
  closeTo(result.initialInvestment + result.endingValue - result.initialInvestment, result.endingValue)
})

test('matured and invalid inputs fail closed without NaN', () => {
  const matured = calculateBondMetrics(treasury, '2030-06-30')
  const invalid = calculateBondMetrics(treasury, '2026-02-30')
  assert.equal(matured.status, 'matured')
  assert.equal(invalid.status, 'invalid')
  for (const metrics of [matured, invalid]) {
    assert.equal(metrics.ytm, null)
    assert.equal(metrics.cashFlows.length, 0)
    assert.equal(Object.values(metrics).some((value) => typeof value === 'number' && !Number.isFinite(value)), false)
  }
  assert.equal(calculateTotalReturn(treasury, '2030-06-30'), null)
})

test('solver supports negative yields without losing discount-base validity', () => {
  const zeroCoupon = { ...treasury, coupon: 0, cleanPrice: 110 }
  const metrics = calculateBondMetrics(zeroCoupon, '2026-06-30')
  assert.ok(metrics.ytm !== null && metrics.ytm < 0)
  assert.ok(Number.isFinite(metrics.ytm))
  assert.ok((metrics.modifiedDuration ?? 0) > 0)
})

test('convexity improves both positive and negative shock estimates', () => {
  const duration = 6
  const convexity = 45
  const linearUp = 100 * (1 - duration * 0.01)
  const linearDown = 100 * (1 + duration * 0.01)
  assert.ok(approximateStressedPrice(100, duration, convexity, 100) > linearUp)
  assert.ok(approximateStressedPrice(100, duration, convexity, -100) > linearDown)
  assert.equal(approximateStressedPrice(100, duration, convexity, 0), 100)
  assert.equal(approximateStressedPrice(100, 100, 0, 300), 0)
})
