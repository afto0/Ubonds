export type Period = '1D' | '1W' | '1M' | '1Y'
export type BondType = 'Treasury' | 'Corporate' | 'Agency' | 'TIPS'
export type View = 'market' | 'screener' | 'watchlist' | 'portfolio' | 'compare'

export interface PortfolioPosition {
  bondId: string
  quantity: number
}

export interface TreasuryPoint {
  maturity: string
  years: number
  yield: number
  history: Record<Period, number>
}

export interface PricePoint {
  label: string
  price: number
}

export interface CashFlow {
  date: string
  amount: number
  kind: 'Купон' | 'Погашение'
}

export interface FixedCall {
  date: string
  price: number
}

export interface Bond {
  id: string
  issuer: string
  ticker: string
  cusip: string
  isin: string
  type: BondType
  sector: string
  rating: string
  coupon: number
  couponFrequency: number
  cleanPrice: number
  priceChange: number
  ytm: number
  ytw: number | null
  ytwDate: string | null
  currentYield: number
  duration: number
  macaulayDuration: number
  modifiedDuration: number
  convexity: number
  accruedInterest: number
  dirtyPrice: number
  previousCouponDate: string
  nextCouponDate: string
  settlementDate: string
  dayCountConvention: 'ACT/ACT ICMA' | '30/360 US'
  spreadBp: number
  spreadChangeBp: number
  maturityDate: string
  callable: boolean
  callDescription: string
  callSchedule?: FixedCall[]
  priceHistory: PricePoint[]
  cashFlows: CashFlow[]
}

export interface SectorSpread {
  sector: string
  spread: number
  changeBp: number
}
