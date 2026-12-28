import { calculateBondMetrics, getUtcToday } from '@/lib/fixedIncome'
import type { Bond, Period, PortfolioPosition, PricePoint, SectorSpread, TreasuryPoint } from '@/types/bond'

export const periods: Period[] = ['1D', '1W', '1M', '1Y']

export const treasuryCurve: TreasuryPoint[] = [
  { maturity: '1M', years: 0.08, yield: 4.94, history: { '1D': 4.95, '1W': 4.96, '1M': 5.08, '1Y': 5.32 } },
  { maturity: '3M', years: 0.25, yield: 4.88, history: { '1D': 4.90, '1W': 4.91, '1M': 5.01, '1Y': 5.28 } },
  { maturity: '6M', years: 0.5, yield: 4.71, history: { '1D': 4.72, '1W': 4.76, '1M': 4.89, '1Y': 5.13 } },
  { maturity: '1Y', years: 1, yield: 4.49, history: { '1D': 4.48, '1W': 4.55, '1M': 4.69, '1Y': 4.91 } },
  { maturity: '2Y', years: 2, yield: 4.31, history: { '1D': 4.34, '1W': 4.40, '1M': 4.56, '1Y': 4.72 } },
  { maturity: '3Y', years: 3, yield: 4.22, history: { '1D': 4.24, '1W': 4.30, '1M': 4.45, '1Y': 4.57 } },
  { maturity: '5Y', years: 5, yield: 4.18, history: { '1D': 4.19, '1W': 4.25, '1M': 4.38, '1Y': 4.39 } },
  { maturity: '7Y', years: 7, yield: 4.24, history: { '1D': 4.23, '1W': 4.30, '1M': 4.42, '1Y': 4.38 } },
  { maturity: '10Y', years: 10, yield: 4.38, history: { '1D': 4.36, '1W': 4.43, '1M': 4.53, '1Y': 4.41 } },
  { maturity: '20Y', years: 20, yield: 4.61, history: { '1D': 4.58, '1W': 4.64, '1M': 4.71, '1Y': 4.67 } },
  { maturity: '30Y', years: 30, yield: 4.56, history: { '1D': 4.53, '1W': 4.58, '1M': 4.65, '1Y': 4.58 } },
]

export const sectorSpreads: SectorSpread[] = [
  { sector: 'Финансы', spread: 104, changeBp: -4 },
  { sector: 'Технологии', spread: 72, changeBp: -2 },
  { sector: 'Промышленность', spread: 121, changeBp: 3 },
  { sector: 'Энергетика', spread: 139, changeBp: 6 },
  { sector: 'Телеком', spread: 132, changeBp: 1 },
  { sector: 'Здравоохранение', spread: 86, changeBp: -3 },
  { sector: 'Потребительский', spread: 96, changeBp: -1 },
  { sector: 'Коммунальный', spread: 112, changeBp: 2 },
]

const makeHistory = (seed: number, base: number): PricePoint[] =>
  Array.from({ length: 24 }, (_, index) => ({
    label: `${index + 1}`,
    price: Number((base + Math.sin(index * 0.62 + seed) * 0.7 + Math.cos(index * 0.21 + seed) * 0.35 - (23 - index) * 0.012).toFixed(2)),
  }))

type DerivedBondField = 'priceHistory' | 'cashFlows' | 'currentYield' | 'ytm' | 'ytw' | 'ytwDate'
  | 'duration' | 'macaulayDuration' | 'modifiedDuration' | 'convexity' | 'accruedInterest'
  | 'dirtyPrice' | 'previousCouponDate' | 'settlementDate' | 'dayCountConvention'
type BondSeed = Omit<Bond, DerivedBondField> & { seed: number }

export const demoSettlementDate = getUtcToday()

const createBond = ({ seed, ...bond }: BondSeed): Bond => {
  const metrics = calculateBondMetrics(bond, demoSettlementDate)
  if (metrics.status !== 'ok' || metrics.ytm === null || metrics.nextCouponDate === null
    || metrics.previousCouponDate === null || metrics.accruedInterest === null || metrics.dirtyPrice === null
    || metrics.macaulayDuration === null || metrics.modifiedDuration === null || metrics.convexity === null) {
    throw new Error(`Invalid simulated bond terms: ${bond.id}`)
  }
  return {
    ...bond,
    currentYield: Number(((bond.coupon / bond.cleanPrice) * 100).toFixed(2)),
    priceHistory: makeHistory(seed, bond.cleanPrice),
    cashFlows: metrics.cashFlows,
    ytm: metrics.ytm,
    ytw: metrics.ytw,
    ytwDate: metrics.ytwDate,
    duration: metrics.modifiedDuration,
    macaulayDuration: metrics.macaulayDuration,
    modifiedDuration: metrics.modifiedDuration,
    convexity: metrics.convexity,
    accruedInterest: metrics.accruedInterest,
    dirtyPrice: metrics.dirtyPrice,
    previousCouponDate: metrics.previousCouponDate,
    nextCouponDate: metrics.nextCouponDate,
    settlementDate: demoSettlementDate,
    dayCountConvention: metrics.dayCountConvention,
  }
}

export const bonds: Bond[] = [
  createBond({ seed: 1, id: 'ust2', issuer: 'Казначейство США', ticker: 'US 2Y', cusip: '91282CLD90', isin: 'US91282CLD902', type: 'Treasury', sector: 'Sovereign', rating: 'AA+', coupon: 4.25, couponFrequency: 2, cleanPrice: 99.84, priceChange: 0.06, spreadBp: 0, spreadChangeBp: 0, maturityDate: '2028-12-31', nextCouponDate: '2027-06-30', callable: false, callDescription: 'Не предусмотрено' }),
  createBond({ seed: 2, id: 'ust10', issuer: 'Казначейство США', ticker: 'US 10Y', cusip: '91282CLF31', isin: 'US91282CLF318', type: 'Treasury', sector: 'Sovereign', rating: 'AA+', coupon: 4.375, couponFrequency: 2, cleanPrice: 99.12, priceChange: -0.04, spreadBp: 0, spreadChangeBp: 0, maturityDate: '2036-11-15', nextCouponDate: '2027-05-15', callable: false, callDescription: 'Не предусмотрено' }),
  createBond({ seed: 3, id: 'aapl31', issuer: 'Apple Inc.', ticker: 'AAPL', cusip: '037833EX42', isin: 'US037833EX429', type: 'Corporate', sector: 'Технологии', rating: 'AA+', coupon: 4.65, couponFrequency: 2, cleanPrice: 101.24, priceChange: 0.11, spreadBp: 55, spreadChangeBp: -3, maturityDate: '2031-02-23', nextCouponDate: '2027-02-23', callable: true, callDescription: 'SIMULATED fixed call: 23.11.2030 по цене 100; прочие условия не моделируются', callSchedule: [{ date: '2030-11-23', price: 100 }] }),
  createBond({ seed: 4, id: 'msft35', issuer: 'Microsoft Corp.', ticker: 'MSFT', cusip: '594918CX80', isin: 'US594918CX801', type: 'Corporate', sector: 'Технологии', rating: 'AAA', coupon: 3.95, couponFrequency: 2, cleanPrice: 94.72, priceChange: 0.08, spreadBp: 71, spreadChangeBp: -2, maturityDate: '2035-08-08', nextCouponDate: '2027-02-08', callable: true, callDescription: 'Call schedule не задан; YTW недоступна' }),
  createBond({ seed: 5, id: 'jpm34', issuer: 'JPMorgan Chase & Co.', ticker: 'JPM', cusip: '46647PCW19', isin: 'US46647PCW193', type: 'Corporate', sector: 'Финансы', rating: 'A-', coupon: 5.35, couponFrequency: 2, cleanPrice: 103.18, priceChange: 0.19, spreadBp: 103, spreadChangeBp: -6, maturityDate: '2034-06-01', nextCouponDate: '2027-06-01', callable: true, callDescription: 'SIMULATED fixed call: 01.06.2033 по цене 100; прочие условия не моделируются', callSchedule: [{ date: '2033-06-01', price: 100 }] }),
  createBond({ seed: 6, id: 'amzn34', issuer: 'Amazon.com Inc.', ticker: 'AMZN', cusip: '023135CE61', isin: 'US023135CE611', type: 'Corporate', sector: 'Потребительский', rating: 'AA', coupon: 4.80, couponFrequency: 2, cleanPrice: 101.06, priceChange: 0.14, spreadBp: 72, spreadChangeBp: -4, maturityDate: '2034-12-05', nextCouponDate: '2027-06-05', callable: true, callDescription: 'Make-whole call: фиксированный график не задан; YTW недоступна' }),
  createBond({ seed: 7, id: 'v37', issuer: 'Verizon Communications', ticker: 'VZ', cusip: '92343VGT44', isin: 'US92343VGT448', type: 'Corporate', sector: 'Телеком', rating: 'BBB+', coupon: 5.25, couponFrequency: 2, cleanPrice: 99.08, priceChange: -0.16, spreadBp: 132, spreadChangeBp: 5, maturityDate: '2037-03-16', nextCouponDate: '2027-03-16', callable: true, callDescription: 'Call schedule не задан; YTW недоступна' }),
  createBond({ seed: 8, id: 'f32', issuer: 'Ford Motor Credit', ticker: 'F', cusip: '345397CX23', isin: 'US345397CX234', type: 'Corporate', sector: 'Потребительский', rating: 'BB+', coupon: 6.10, couponFrequency: 2, cleanPrice: 99.37, priceChange: -0.27, spreadBp: 252, spreadChangeBp: 12, maturityDate: '2032-08-19', nextCouponDate: '2027-02-19', callable: true, callDescription: 'Call schedule не задан; YTW недоступна' }),
  createBond({ seed: 9, id: 'ba31', issuer: 'Boeing Co.', ticker: 'BA', cusip: '097023DE71', isin: 'US097023DE718', type: 'Corporate', sector: 'Промышленность', rating: 'BBB-', coupon: 6.39, couponFrequency: 2, cleanPrice: 103.70, priceChange: -0.12, spreadBp: 205, spreadChangeBp: 8, maturityDate: '2031-05-01', nextCouponDate: '2027-05-01', callable: true, callDescription: 'Make-whole call: фиксированный график не задан; YTW недоступна' }),
  createBond({ seed: 10, id: 'xom33', issuer: 'Exxon Mobil Corp.', ticker: 'XOM', cusip: '30231GBB72', isin: 'US30231GBB728', type: 'Corporate', sector: 'Энергетика', rating: 'AA-', coupon: 4.42, couponFrequency: 2, cleanPrice: 99.62, priceChange: -0.08, spreadBp: 62, spreadChangeBp: 7, maturityDate: '2033-03-19', nextCouponDate: '2027-03-19', callable: true, callDescription: 'Call schedule не задан; YTW недоступна' }),
  createBond({ seed: 11, id: 'tips34', issuer: 'Казначейство США · TIPS', ticker: 'TIPS 34', cusip: '912810FV18', isin: 'US912810FV186', type: 'TIPS', sector: 'Sovereign', rating: 'AA+', coupon: 1.75, couponFrequency: 2, cleanPrice: 94.28, priceChange: 0.03, spreadBp: 0, spreadChangeBp: 0, maturityDate: '2034-01-15', nextCouponDate: '2027-01-15', callable: false, callDescription: 'Не предусмотрено; индексация номинала TIPS не моделируется' }),
  createBond({ seed: 12, id: 'fnma33', issuer: 'Fannie Mae', ticker: 'FNMA', cusip: '3135G0ZR70', isin: 'US3135G0ZR708', type: 'Agency', sector: 'Agency', rating: 'AA+', coupon: 4.50, couponFrequency: 2, cleanPrice: 100.18, priceChange: 0.05, spreadBp: 49, spreadChangeBp: -1, maturityDate: '2033-04-21', nextCouponDate: '2027-04-21', callable: true, callDescription: 'Call schedule не задан; YTW недоступна' }),
]

export const defaultWatchlist = ['ust10', 'aapl31', 'jpm34', 'f32']

export const defaultComparison = ['ust10', 'aapl31', 'jpm34']

export const defaultPortfolio: PortfolioPosition[] = [
  { bondId: 'ust10', quantity: 120 },
  { bondId: 'aapl31', quantity: 80 },
  { bondId: 'jpm34', quantity: 60 },
  { bondId: 'f32', quantity: 40 },
]

export const getBond = (id: string) => bonds.find((bond) => bond.id === id)

export const getChangeBp = (point: TreasuryPoint, period: Period) => Math.round((point.yield - point.history[period]) * 100)
