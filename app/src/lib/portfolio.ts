import { approximateStressedPrice, calculateTotalReturn } from '@/lib/fixedIncome'
import type { Bond, CashFlow, PortfolioPosition } from '@/types/bond'

export interface PortfolioHolding {
  bond: Bond
  quantity: number
  marketValue: number
  accruedValue: number
  dirtyValue: number
  totalReturn1y: number
  weight: number
  stressedPrice: number
  stressedValue: number
  stressPnl: number
}

export interface PortfolioCashFlow extends CashFlow {
  bondId: string
  ticker: string
  quantity: number
  totalAmount: number
}

export interface MonthlyCashFlow {
  key: string
  label: string
  coupon: number
  redemption: number
  total: number
}

export interface PortfolioModel {
  holdings: PortfolioHolding[]
  cashFlows: PortfolioCashFlow[]
  monthlyCashFlows: MonthlyCashFlow[]
  summary: {
    marketValue: number
    accruedValue: number
    dirtyValue: number
    stressedValue: number
    stressPnl: number
    stressPnlPercent: number
    annualCoupon: number
    coupon12m: number
    redemption12m: number
    weightedYtm: number
    weightedDuration: number
    weightedConvexity: number
    weightedTotalReturn1y: number
    weightedSpread: number
  }
}

const dateAtNoon = (value: string) => new Date(`${value}T12:00:00Z`)

export function buildPortfolioModel(
  positions: PortfolioPosition[],
  bonds: Bond[],
  rateShockBp: number,
  spreadShockBp: number,
  referenceDate = new Date(),
): PortfolioModel {
  const bondMap = new Map(bonds.map((bond) => [bond.id, bond]))
  const baseHoldings = positions.flatMap((position) => {
    const bond = bondMap.get(position.bondId)
    if (!bond || !Number.isFinite(position.quantity) || position.quantity <= 0) return []
    const quantity = Math.round(position.quantity)
    const totalReturn = calculateTotalReturn(bond, bond.settlementDate)
    return [{
      bond,
      quantity,
      marketValue: bond.cleanPrice * quantity,
      accruedValue: bond.accruedInterest * quantity,
      dirtyValue: bond.dirtyPrice * quantity,
      totalReturn1y: totalReturn?.totalReturnPercent ?? 0,
    }]
  })
  const marketValue = baseHoldings.reduce((sum, holding) => sum + holding.marketValue, 0)

  const holdings = baseHoldings.map((holding) => {
    const creditShock = holding.bond.type === 'Corporate' || holding.bond.type === 'Agency' ? spreadShockBp : 0
    const totalShockBp = rateShockBp + creditShock
    const stressedPrice = approximateStressedPrice(
      holding.bond.cleanPrice,
      holding.bond.modifiedDuration,
      holding.bond.convexity,
      totalShockBp,
    )
    const stressedValue = stressedPrice * holding.quantity
    return {
      ...holding,
      weight: marketValue > 0 ? holding.marketValue / marketValue : 0,
      stressedPrice,
      stressedValue,
      stressPnl: stressedValue - holding.marketValue,
    }
  })

  const todayKey = referenceDate.toISOString().slice(0, 10)
  const cashFlows = holdings.flatMap(({ bond, quantity }) => bond.cashFlows
    .filter((flow) => flow.date >= todayKey)
    .map((flow) => ({
      ...flow,
      bondId: bond.id,
      ticker: bond.ticker,
      quantity,
      totalAmount: flow.amount * quantity,
    })))
    .sort((first, second) => first.date.localeCompare(second.date))

  const start = new Date(Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth(), 1))
  const monthFormatter = new Intl.DateTimeFormat('ru-RU', { month: 'short', timeZone: 'UTC' })
  const monthlyCashFlows: MonthlyCashFlow[] = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + index, 1))
    const key = date.toISOString().slice(0, 7)
    return { key, label: monthFormatter.format(date).replace('.', ''), coupon: 0, redemption: 0, total: 0 }
  })
  const monthMap = new Map(monthlyCashFlows.map((month) => [month.key, month]))

  for (const flow of cashFlows) {
    const month = monthMap.get(flow.date.slice(0, 7))
    if (!month) continue
    if (flow.kind === 'Купон') month.coupon += flow.totalAmount
    else month.redemption += flow.totalAmount
    month.total += flow.totalAmount
  }

  const weighted = (selector: (holding: PortfolioHolding) => number) => {
    if (marketValue === 0) return 0
    return holdings.reduce((sum, holding) => sum + selector(holding) * holding.weight, 0)
  }
  const stressedValue = holdings.reduce((sum, holding) => sum + holding.stressedValue, 0)
  const stressPnl = stressedValue - marketValue

  return {
    holdings,
    cashFlows,
    monthlyCashFlows,
    summary: {
      marketValue,
      accruedValue: holdings.reduce((sum, holding) => sum + holding.accruedValue, 0),
      dirtyValue: holdings.reduce((sum, holding) => sum + holding.dirtyValue, 0),
      stressedValue,
      stressPnl,
      stressPnlPercent: marketValue > 0 ? stressPnl / marketValue * 100 : 0,
      annualCoupon: holdings.reduce((sum, holding) => sum + holding.bond.coupon * holding.quantity, 0),
      coupon12m: monthlyCashFlows.reduce((sum, month) => sum + month.coupon, 0),
      redemption12m: monthlyCashFlows.reduce((sum, month) => sum + month.redemption, 0),
      weightedYtm: weighted((holding) => holding.bond.ytm),
      weightedDuration: weighted((holding) => holding.bond.modifiedDuration),
      weightedConvexity: weighted((holding) => holding.bond.convexity),
      weightedTotalReturn1y: weighted((holding) => holding.totalReturn1y),
      weightedSpread: weighted((holding) => holding.bond.spreadBp),
    },
  }
}

export function isRedemptionSoon(flow: PortfolioCashFlow, referenceDate = new Date()) {
  const days = (dateAtNoon(flow.date).getTime() - referenceDate.getTime()) / 86400000
  return flow.kind === 'Погашение' && days <= 365
}
