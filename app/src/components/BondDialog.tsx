import { useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BellOff, BriefcaseBusiness, CalendarDays, GitCompareArrows, Plus, X } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { calculateBondMetrics, calculateTotalReturn, getUtcToday } from '@/lib/fixedIncome'
import { formatBp, formatDate, formatPercent, formatPrice, formatUsd } from '@/lib/format'
import type { Bond } from '@/types/bond'

interface BondDialogProps {
  bond: Bond | null
  inWatchlist: boolean
  inComparison: boolean
  comparisonFull: boolean
  portfolioQuantity: number
  onToggleWatchlist: (id: string) => void
  onPortfolioAction: (id: string) => void
  onCompareAction: (id: string) => void
  onClose: () => void
}

const numberOrDash = (value: number | null, digits = 2) => value === null ? '—' : value.toFixed(digits)

export function BondDialog({ bond, inWatchlist, inComparison, comparisonFull, portfolioQuantity, onToggleWatchlist, onPortfolioAction, onCompareAction, onClose }: BondDialogProps) {
  const [settlementDate, setSettlementDate] = useState(bond?.settlementDate ?? getUtcToday())
  const [reinvestmentYield, setReinvestmentYield] = useState(bond ? Number(bond.ytm.toFixed(2)) : 0)

  const metrics = useMemo(
    () => bond ? calculateBondMetrics(bond, settlementDate) : null,
    [bond, settlementDate],
  )
  const totalReturn = useMemo(
    () => bond && metrics?.status === 'ok'
      ? calculateTotalReturn(bond, settlementDate, 1, reinvestmentYield, metrics.ytm ?? undefined)
      : null,
    [bond, metrics, reinvestmentYield, settlementDate],
  )

  if (!bond || !metrics) return null

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false} className="terminal-dialog max-h-[92dvh] gap-0 overflow-y-auto p-0 sm:max-w-5xl">
        <DialogHeader className="border-b border-border px-5 py-5 pr-16 text-left sm:px-6">
          <div className="eyebrow">{bond.type.toUpperCase()} · {bond.sector.toUpperCase()} · SIMULATED TERMS</div>
          <DialogTitle className="mt-2 text-xl font-semibold tracking-tight sm:text-2xl">{bond.issuer}</DialogTitle>
          <DialogDescription className="mt-1 font-mono text-xs">
            {bond.ticker} · {formatPercent(bond.coupon, 3)} · погашение {formatDate(bond.maturityDate)}
          </DialogDescription>
        </DialogHeader>
        <button type="button" className="icon-button absolute right-3 top-3" onClick={onClose} aria-label="Закрыть карточку">
          <X size={19} />
        </button>

        <div className="grid border-b border-border sm:grid-cols-[minmax(0,1fr)_240px]">
          <div className="p-5 sm:p-6">
            <div className="mb-5 flex flex-wrap items-end gap-x-4 gap-y-2">
              <span className="font-mono text-4xl font-semibold tracking-tight sm:text-5xl">{formatPrice(bond.cleanPrice)}</span>
              <span className={bond.priceChange >= 0 ? 'number-positive pb-1 font-mono text-sm' : 'number-negative pb-1 font-mono text-sm'}>
                {bond.priceChange > 0 ? '+' : ''}{formatPrice(bond.priceChange)} за день
              </span>
            </div>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={bond.priceHistory} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="bondPriceFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-current)" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="var(--chart-current)" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="2 5" vertical={false} />
                  <XAxis dataKey="label" hide />
                  <YAxis domain={['dataMin - 0.5', 'dataMax + 0.5']} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: 'var(--muted-foreground)', fontFamily: 'IBM Plex Mono' }} />
                  <Tooltip
                    contentStyle={{ background: 'var(--popover)', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--foreground)', fontSize: 12 }}
                    labelFormatter={(label) => `Демо-период ${label}`}
                    formatter={(value) => [formatPrice(Number(value)), 'Чистая цена']}
                  />
                  <Area type="monotone" dataKey="price" stroke="var(--chart-current)" strokeWidth={2} fill="url(#bondPriceFill)" isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays size={13} /> 24 симулированных наблюдения чистой цены</div>
          </div>
          <div className="grid grid-cols-2 border-t border-border sm:grid-cols-1 sm:border-l sm:border-t-0">
            <div className="dialog-stat border-b border-r border-border sm:border-r-0"><span>YTM · к погашению</span><strong id="bond-ytm">{formatPercent(metrics.ytm)}</strong></div>
            <div className="dialog-stat border-b border-border" title={metrics.ytw === null ? 'Нужен явный фиксированный call schedule' : `Худший сценарий: ${metrics.ytwDate}`}><span>YTW · худший сценарий</span><strong id="bond-ytw">{formatPercent(metrics.ytw)}</strong></div>
            <div className="dialog-stat border-b border-r border-border sm:border-r-0"><span>Дюрация Маколея</span><strong>{numberOrDash(metrics.macaulayDuration)} {metrics.macaulayDuration === null ? '' : 'года'}</strong></div>
            <div className="dialog-stat border-b border-border"><span>Модифицированная</span><strong>{numberOrDash(metrics.modifiedDuration)} {metrics.modifiedDuration === null ? '' : 'года'}</strong></div>
            <div className="dialog-stat border-r border-border sm:border-r-0"><span>Convexity · annual</span><strong id="bond-convexity">{numberOrDash(metrics.convexity)}</strong></div>
            <div className="dialog-stat"><span>Спред</span><strong>{formatBp(bond.spreadBp, false)}</strong></div>
          </div>
        </div>

        <section className="border-b border-border p-5 sm:p-6" aria-labelledby="pricing-analytics-title">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="eyebrow">CASH-FLOW VALUATION · PER $100 PAR</div>
              <h3 id="pricing-analytics-title" className="section-title mb-0 mt-1">Цена и начисленные проценты</h3>
            </div>
            <label className="filter-field w-full sm:w-48">
              <span>Дата расчёта · UTC</span>
              <input id="settlement-date" className="filter-input font-mono" type="date" value={settlementDate} max={bond.maturityDate} onChange={(event) => setSettlementDate(event.target.value)} />
            </label>
          </div>
          {metrics.status === 'ok' ? (
            <div className="analytics-metric-grid mt-4" aria-live="polite">
              <div className="analytics-metric"><span>Чистая цена</span><strong>{formatPrice(bond.cleanPrice)}</strong><small>% от номинала</small></div>
              <div className="analytics-metric"><span>НКД</span><strong id="bond-accrued">{formatUsd(metrics.accruedInterest ?? 0, 4)}</strong><small>{metrics.dayCountConvention}</small></div>
              <div className="analytics-metric"><span>Полная цена · dirty</span><strong id="bond-dirty">{formatUsd(metrics.dirtyPrice ?? 0, 4)}</strong><small>clean + НКД</small></div>
              <div className="analytics-metric"><span>Текущая доходность</span><strong>{formatPercent(bond.currentYield)}</strong><small>купон / clean price</small></div>
            </div>
          ) : <p className="mt-4 text-sm text-negative">Расчёт недоступен: проверьте дату. На дату погашения будущих денежных потоков нет.</p>}
          <p className="mt-4 text-xs leading-5 text-muted-foreground">Предыдущий купон: <span className="font-mono">{metrics.previousCouponDate ? formatDate(metrics.previousCouponDate) : '—'}</span>; следующий: <span className="font-mono">{metrics.nextCouponDate ? formatDate(metrics.nextCouponDate) : '—'}</span>. Соглашения демонстрационные; условия проспекта конкретного выпуска могут отличаться.</p>
        </section>

        <section className="border-b border-border p-5 sm:p-6" aria-labelledby="total-return-title">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="eyebrow">TOTAL RETURN · 1 YEAR · SCENARIO</div>
              <h3 id="total-return-title" className="section-title mb-0 mt-1">Полная доходность с реинвестированием</h3>
              <p className="mt-2 text-xs text-muted-foreground">Горизонт: {totalReturn ? formatDate(totalReturn.horizonDate) : '—'}; терминальная YTM: {formatPercent(metrics.ytm)}.</p>
            </div>
            <label className="filter-field w-full sm:w-48">
              <span>Реинвестирование, % годовых</span>
              <input id="reinvestment-yield" className="filter-input font-mono" type="number" step="0.05" min="-99" max="100" value={reinvestmentYield} onChange={(event) => setReinvestmentYield(Number(event.target.value))} />
            </label>
          </div>
          {totalReturn ? (
            <>
              <div className="analytics-metric-grid mt-4 grid-cols-2 lg:grid-cols-3">
                <div className="analytics-metric"><span>Начальная dirty price</span><strong>{formatUsd(totalReturn.initialInvestment, 3)}</strong></div>
                <div className="analytics-metric"><span>Купоны за горизонт</span><strong>{formatUsd(totalReturn.couponIncome, 3)}</strong></div>
                <div className="analytics-metric"><span>Доход от реинвестирования</span><strong id="reinvestment-income">{formatUsd(totalReturn.reinvestmentIncome, 3)}</strong></div>
                <div className="analytics-metric"><span>Dirty стоимость на горизонте</span><strong>{formatUsd(totalReturn.terminalValue, 3)}</strong></div>
                <div className="analytics-metric"><span>Итоговая стоимость</span><strong>{formatUsd(totalReturn.endingValue, 3)}</strong></div>
                <div className="analytics-metric"><span>Полная доходность</span><strong id="total-return-value" className={totalReturn.totalReturnPercent >= 0 ? 'number-positive' : 'number-negative'}>{formatPercent(totalReturn.totalReturnPercent)}</strong></div>
              </div>
              <p className="mt-4 text-xs leading-5 text-muted-foreground">Сценарий на $100 номинала: купоны реинвестируются по указанной ставке, оставшиеся потоки переоцениваются по текущей YTM. Без налогов, комиссий, дефолта и досрочного отзыва; это не прогноз.</p>
            </>
          ) : <p className="mt-4 text-sm text-muted-foreground">Сценарий недоступен для выбранной даты или ставки реинвестирования.</p>}
        </section>

        <div className="grid md:grid-cols-2">
          <section className="border-b border-border p-5 sm:p-6 md:border-b-0 md:border-r">
            <h3 className="section-title">Параметры выпуска</h3>
            <dl className="detail-list">
              <div><dt>CUSIP</dt><dd>{bond.cusip}</dd></div>
              <div><dt>ISIN</dt><dd>{bond.isin}</dd></div>
              <div><dt>Рейтинг</dt><dd>{bond.rating}</dd></div>
              <div><dt>Купон</dt><dd>{formatPercent(bond.coupon, 3)} · {bond.couponFrequency} раза в год</dd></div>
              <div><dt>Следующий купон</dt><dd>{metrics.nextCouponDate ? formatDate(metrics.nextCouponDate) : '—'}</dd></div>
              <div><dt>Досрочный отзыв</dt><dd>{bond.callable ? 'Предусмотрен' : 'Не предусмотрен'}</dd></div>
            </dl>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">{bond.callDescription}</p>
          </section>
          <section className="p-5 sm:p-6">
            <h3 className="section-title">Ближайшие денежные потоки</h3>
            <div className="space-y-1">
              {metrics.cashFlows.slice(0, 8).map((flow, index) => (
                <div key={`${flow.date}-${flow.kind}-${index}`} className="cashflow-row">
                  <span><strong>{flow.kind}</strong><small>{formatDate(flow.date)}</small></span>
                  <span className="font-mono text-sm">{formatUsd(flow.amount, 3)}</span>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs leading-5 text-muted-foreground">Показаны ближайшие {Math.min(8, metrics.cashFlows.length)} из {metrics.cashFlows.length} потоков на $100 номинала. Полный график используется в расчётах и портфеле.</p>
          </section>
        </div>

        <div className="flex flex-col gap-3 border-t border-border bg-muted p-4 lg:flex-row lg:items-center lg:justify-between lg:px-6">
          <span className="text-xs text-muted-foreground">DEMO · SIMULATED · Не инвестиционная рекомендация</span>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" className="button-secondary" onClick={() => onPortfolioAction(bond.id)}>
              <BriefcaseBusiness size={16} />
              {portfolioQuantity > 0 ? `В портфеле · ${portfolioQuantity} шт.` : 'Добавить в портфель'}
            </button>
            <button type="button" className="button-secondary disabled:cursor-not-allowed disabled:opacity-50" onClick={() => onCompareAction(bond.id)} disabled={!inComparison && comparisonFull}>
              <GitCompareArrows size={16} />
              {inComparison ? 'Открыть сравнение' : comparisonFull ? 'Лимит сравнения: 4' : 'Добавить к сравнению'}
            </button>
            <button type="button" className={inWatchlist ? 'button-secondary' : 'button-primary'} onClick={() => onToggleWatchlist(bond.id)}>
              {inWatchlist ? <BellOff size={16} /> : <Plus size={16} />}
              {inWatchlist ? 'Удалить из наблюдения' : 'Добавить в наблюдение'}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
