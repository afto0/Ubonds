export const formatPercent = (value: number | null, digits = 2) => value === null ? '—' : `${value.toFixed(digits)}%`

export const formatBp = (value: number, withPlus = true) => {
  const sign = withPlus && value > 0 ? '+' : ''
  return `${sign}${value.toFixed(0)} bp`
}

export const formatPrice = (value: number) => value.toFixed(2)

export const formatUsd = (value: number, digits = 2) =>
  new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'USD',
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)

export const formatDate = (value: string) =>
  new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: 'short', year: 'numeric' }).format(
    new Date(`${value}T12:00:00`),
  )

export const formatDateTime = (value: string) =>
  new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))

export const yearsToMaturity = (value: string) => {
  const now = new Date()
  const maturity = new Date(`${value}T12:00:00`)
  return (maturity.getTime() - now.getTime()) / (365.25 * 24 * 60 * 60 * 1000)
}

export const cn = (...classes: Array<string | false | null | undefined>) => classes.filter(Boolean).join(' ')
