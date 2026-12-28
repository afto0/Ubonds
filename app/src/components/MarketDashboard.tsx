import { useMemo, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus, RefreshCw, ShieldAlert } from 'lucide-react'
import { bonds, getChangeBp, sectorSpreads, treasuryCurve } from '@/data/market'
import { formatBp, formatDate, formatDateTime, formatPercent } from '@/lib/format'
import { buildMarketInsight, type ForecastDirection } from '@/lib/marketInsight'
import { cn } from '@/lib/utils'
import type { Bond, Period, TreasuryPoint } from '@/types/bond'
import type { MarketData } from '@/types/market'
import { EtfPanel } from './EtfPanel'
import { WatchlistPanel } from './WatchlistPanel'
import { YieldCurve } from './YieldCurve'

interface MarketDashboardProps {
  watchlistIds: string[]
  onToggleWatchlist: (id: string) => void
  onSelectBond: (bond: Bond) => void
  onOpenScreener: (query?: string) => void
  period: Period
  onPeriodChange: (period: Period) => void
  selectedMaturity: string
  onSelectMaturity: (maturity: string) => void
  selectedEtf: string
  onSelectEtf: (symbol: string) => void
  market: MarketData
}

type BriefTab = 'brief' | 'rates' | 'risk' | 'forecast'
const briefTabs: Array<{ id: BriefTab; label: string }> = [
  { id: 'brief', label: 'Обзор' },
  { id: 'rates', label: 'Ставки' },
  { id: 'risk', label: 'Риски' },
  { id: 'forecast', label: 'Прогноз' },
]

const directionLabels: Record<ForecastDirection, string> = {
  rise: 'Рост',
  fall: 'Снижение',
  flat: 'Боковик',
}

function DirectionLabel({ value, inverse = false, id }: { value: ForecastDirection; inverse?: boolean; id?: string }) {
  const positive = value === 'flat' ? null : inverse ? value === 'fall' : value === 'rise'
  return (
    <span id={id} className={cn('inline-flex items-center gap-1 text-[10px] font-medium', positive === null ? 'text-muted-foreground' : positive ? 'number-positive' : 'number-negative')}>
      {value === 'rise' ? <ArrowUpRight size={13} /> : value === 'fall' ? <ArrowDownRight size={13} /> : <Minus size={13} />}
      {directionLabels[value]}
    </span>
  )
}

function buildBrief(points: TreasuryPoint[], asOf: string | null, period: Period, tab: BriefTab, variant: number) {
  const twoYear = points.find((point) => point.maturity === '2Y')
  const tenYear = points.find((point) => point.maturity === '10Y')
  const thirtyYear = points.find((point) => point.maturity === '30Y')
  if (!twoYear || !tenYear || !thirtyYear) return 'Для расчёта обзора недостаточно точек кривой.'

  const slope = Math.round((tenYear.yield - twoYear.yield) * 100)
  const slopeDescription = slope > 0 ? 'положительный' : slope < 0 ? 'отрицательный' : 'нулевой'
  const twoYearChange = getChangeBp(twoYear, period)
  const tenYearChange = getChangeBp(tenYear, period)
  const lowest = points.reduce((current, point) => point.yield < current.yield ? point : current)
  const dateLabel = asOf ? formatDate(asOf) : 'демонстрационную дату'

  if (tab === 'risk') {
    return variant === 0
      ? 'Процентный риск зависит от дюрации: при прочих равных условиях длинные выпуски чувствительнее к изменению доходности. Этот расчёт не оценивает кредитные спреды отдельных эмитентов.'
      : 'Для callable-облигаций важны YTW и условия досрочного отзыва. Официальная кривая Treasury задаёт базовую ставку, но не заменяет анализ ликвидности, рейтинга и кредитного риска.'
  }
  if (tab === 'rates') {
    return variant === 0
      ? `На ${dateLabel} US 2Y составляет ${formatPercent(twoYear.yield)}, US 10Y — ${formatPercent(tenYear.yield)}. Наклон 2Y–10Y равен ${formatBp(slope)} (${slopeDescription}).`
      : `За период ${period} доходность 2Y изменилась на ${formatBp(twoYearChange)}, а 10Y — на ${formatBp(tenYearChange)}. Изменения рассчитаны между точками истории выбранного режима данных.`
  }
  return variant === 0
    ? `Кривая Treasury на ${dateLabel}: минимальная доходность среди отображаемых сроков — ${formatPercent(lowest.yield)} на ${lowest.maturity}; US 30Y — ${formatPercent(thirtyYear.yield)}. Наклон 2Y–10Y ${slopeDescription}.`
    : `Разница 10Y и 2Y составляет ${formatBp(slope)}. За ${period} короткий ориентир 2Y изменился на ${formatBp(twoYearChange)}, длинный ориентир 10Y — на ${formatBp(tenYearChange)}. Это описание среза, а не прогноз ставок.`
}

export function MarketDashboard(props: MarketDashboardProps) {
  const [briefTab, setBriefTab] = useState<BriefTab>('brief')
  const [briefVariant, setBriefVariant] = useState(0)
  const watchlist = useMemo(() => props.watchlistIds.map((id) => bonds.find((bond) => bond.id === id)).filter((bond): bond is Bond => Boolean(bond)), [props.watchlistIds])
  const movers = useMemo(() => bonds.filter((bond) => bond.spreadChangeBp !== 0).sort((a, b) => Math.abs(b.spreadChangeBp) - Math.abs(a.spreadChangeBp)).slice(0, 5), [])
  const activeCurve = props.market.curve.data?.data.points ?? treasuryCurve
  const curveAsOf = props.market.curve.data?.data.asOf ?? null
  const selectedEtf = props.market.etfs.data?.data.find((quote) => quote.symbol === props.selectedEtf) ?? props.market.etfs.data?.data[0] ?? null
  const insight = useMemo(
    () => buildMarketInsight({ points: activeCurve, curveAsOf, period: props.period, etf: selectedEtf }),
    [activeCurve, curveAsOf, props.period, selectedEtf],
  )
  const briefText = useMemo(
    () => buildBrief(activeCurve, curveAsOf, props.period, briefTab, briefVariant),
    [activeCurve, curveAsOf, props.period, briefTab, briefVariant],
  )
  const visibleBrief = briefTab === 'brief' && briefVariant === 0 ? insight.summary : briefText

  return (
    <div className="market-grid">
      <div className="market-watch space-y-3">
        <WatchlistPanel
          bonds={watchlist}
          onToggle={props.onToggleWatchlist}
          onSelect={props.onSelectBond}
          onOpenScreener={() => props.onOpenScreener()}
        />
        <EtfPanel
          resource={props.market.etfs}
          selectedSymbol={props.selectedEtf}
          onSelectSymbol={props.onSelectEtf}
          onRetry={props.market.refresh}
        />
      </div>

      <div className="market-chart min-w-0">
        <YieldCurve
          period={props.period}
          onPeriodChange={props.onPeriodChange}
          selectedMaturity={props.selectedMaturity}
          onSelectMaturity={props.onSelectMaturity}
          resource={props.market.curve}
          onRetry={props.market.refresh}
        />
      </div>

      <aside className="market-pulse space-y-3" aria-label="Рыночный импульс">
        <section className="terminal-panel overflow-hidden">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">CREDIT · OAS</div>
              <h2 className="panel-title text-base">Карта спредов</h2>
            </div>
            <span className="demo-badge">SIMULATED · Δ 1D</span>
          </div>
          <div className="grid grid-cols-2">
            {sectorSpreads.map((sector) => (
              <button
                type="button"
                key={sector.sector}
                className={cn('heat-cell', sector.changeBp > 0 ? 'heat-negative' : 'heat-positive')}
                onClick={() => props.onOpenScreener(sector.sector)}
                title={`Открыть выпуски сектора ${sector.sector}`}
              >
                <span className="truncate text-xs font-medium">{sector.sector}</span>
                <span className="mt-2 flex items-baseline justify-between gap-1 font-mono">
                  <strong className="text-sm">{sector.spread}</strong>
                  <small className={sector.changeBp > 0 ? 'number-negative' : 'number-positive'}>{formatBp(sector.changeBp)}</small>
                </span>
              </button>
            ))}
          </div>
          <div className="panel-note">SIMULATED. Нажмите на сектор, чтобы открыть его демонстрационные выпуски в скринере.</div>
        </section>

        <section className="terminal-panel overflow-hidden">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">SPREAD MOVERS</div>
              <h2 className="panel-title text-base">Движение спредов</h2>
            </div>
            <span className="demo-badge">SIMULATED</span>
          </div>
          <div className="divide-y divide-border">
            {movers.map((bond) => (
              <button type="button" key={bond.id} className="mover-row" onClick={() => props.onSelectBond(bond)}>
                <span className={cn('mover-icon', bond.spreadChangeBp > 0 ? 'bg-negative-soft text-negative' : 'bg-positive-soft text-positive')}>
                  {bond.spreadChangeBp > 0 ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}
                </span>
                <span className="min-w-0 flex-1 text-left">
                  <strong className="block font-mono text-xs">{bond.ticker}</strong>
                  <small className="block truncate text-[11px] text-muted-foreground">{bond.issuer}</small>
                </span>
                <span className={cn('font-mono text-xs font-semibold', bond.spreadChangeBp > 0 ? 'number-negative' : 'number-positive')}>{formatBp(bond.spreadChangeBp)}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="terminal-panel overflow-hidden">
          <div className="panel-heading">
            <div className="flex items-center gap-2">
              <ShieldAlert size={16} className="text-primary" />
              <h2 className="panel-title text-base">Аналитический обзор</h2>
            </div>
            <span className="demo-badge">CALCULATED</span>
          </div>
          <div className="brief-tabs" role="tablist" aria-label="Разделы обзора">
            {briefTabs.map((tab) => (
              <button
                type="button"
                role="tab"
                aria-selected={briefTab === tab.id}
                key={tab.id}
                className={cn('brief-tab', briefTab === tab.id && 'brief-tab-active')}
                onClick={() => setBriefTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="p-4" role="tabpanel" aria-live="polite">
            {briefTab === 'forecast' ? (
              <div id="market-forecast" data-etf={insight.forecast.etf?.symbol ?? ''}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="eyebrow">5 ТОРГОВЫХ ДНЕЙ</span>
                    <p className="mt-1 text-sm font-medium">Базовый сценарий по рыночному импульсу</p>
                  </div>
                  <span className="demo-badge">ALGORITHM</span>
                </div>

                <div className="forecast-grid mt-4">
                  {insight.forecast.tenYear ? (
                    <article className="forecast-card" aria-label="Прогноз доходности US 10Y">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold">US 10Y</span>
                        <DirectionLabel id="forecast-us10-direction" value={insight.forecast.tenYear.direction} inverse />
                      </div>
                      <div className="mt-3 flex items-baseline gap-2">
                        <strong id="forecast-us10-target" className="font-mono text-xl">{formatPercent(insight.forecast.tenYear.target)}</strong>
                        <span className="text-[10px] text-muted-foreground">/ 5 дней</span>
                      </div>
                      <p className="mt-2 text-[10px] leading-4 text-muted-foreground">
                        Сейчас {formatPercent(insight.forecast.tenYear.current)} · <span id="forecast-us10-change">{formatBp(insight.forecast.tenYear.changeBp)}</span>
                      </p>
                      <p className="mt-1 text-[10px] leading-4 text-muted-foreground"><span className="block">Коридор</span><span id="forecast-us10-range" className="block whitespace-nowrap font-mono text-foreground">{formatPercent(insight.forecast.tenYear.lower)} — {formatPercent(insight.forecast.tenYear.upper)}</span></p>
                    </article>
                  ) : (
                    <p className="forecast-empty">Прогноз US 10Y недоступен: нужны текущее значение и минимум два валидных исторических сравнения.</p>
                  )}

                  {insight.forecast.etf ? (
                    <article className="forecast-card" aria-label={`Прогноз цены ETF ${insight.forecast.etf.symbol}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span id="forecast-etf-symbol" className="font-mono text-xs font-semibold">{insight.forecast.etf.symbol}</span>
                        <DirectionLabel id="forecast-etf-direction" value={insight.forecast.etf.direction} />
                      </div>
                      <div className="mt-3 flex items-baseline gap-2">
                        <strong id="forecast-etf-target" className="font-mono text-xl">${insight.forecast.etf.target.toFixed(2)}</strong>
                        <span className="text-[10px] text-muted-foreground">/ 5 дней</span>
                      </div>
                      <p className="mt-2 text-[10px] leading-4 text-muted-foreground">
                        Сейчас ${insight.forecast.etf.current.toFixed(2)} · <span id="forecast-etf-change">{insight.forecast.etf.expectedReturnPercent > 0 ? '+' : ''}{insight.forecast.etf.expectedReturnPercent.toFixed(2)}%</span>
                      </p>
                      <p className="mt-1 text-[10px] leading-4 text-muted-foreground"><span className="block">Коридор</span><span id="forecast-etf-range" className="block whitespace-nowrap font-mono text-foreground">${insight.forecast.etf.lower.toFixed(2)} — ${insight.forecast.etf.upper.toFixed(2)}</span></p>
                    </article>
                  ) : (
                    <p id="forecast-etf-unavailable" className="forecast-empty">Прогноз ETF недоступен: нет задержанных котировок или минимум шести валидных дневных закрытий.</p>
                  )}
                </div>

                <div className="mt-4 border-t border-border pt-3">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Предпосылки</span>
                  <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[10px] leading-4 text-secondary-foreground">
                    {insight.forecast.assumptions.map((assumption) => <li key={assumption}>{assumption}</li>)}
                  </ul>
                  <p id="forecast-invalidation" className="mt-3 text-[10px] leading-4 text-muted-foreground"><strong className="text-foreground">Условие пересчёта:</strong> {insight.forecast.invalidation}</p>
                </div>
                <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
                  Treasury: {curveAsOf ? formatDate(curveAsOf) : 'демо-дата'} · {props.market.curve.data ? 'OFFICIAL' : 'DEMO FALLBACK'}
                  {selectedEtf ? ` · ${selectedEtf.symbol}: ${formatDateTime(selectedEtf.asOf)} · DELAYED` : ' · ETF UNAVAILABLE'}
                </p>
              </div>
            ) : (
              <>
                <p id="market-insight-text" className="text-base leading-7 text-secondary-foreground">{visibleBrief}</p>
                <button type="button" className="regenerate-button" onClick={() => setBriefVariant((variant) => (variant + 1) % 2)}>
                  <RefreshCw size={13} /> Другой вариант
                </button>
              </>
            )}
            <p className="mt-3 border-t border-border pt-3 text-[10px] leading-4 text-muted-foreground">
              {briefTab === 'forecast'
                ? 'Алгоритмический сценарий, не LLM и не инвестиционная рекомендация. Коридор — эвристика, не доверительный интервал.'
                : `Локальный расчёт по ${props.market.curve.data ? 'официальной кривой Treasury' : 'демонстрационной кривой'}${selectedEtf ? ' и задержанным котировкам ETF' : ''}; не LLM-анализ и не инвестиционная рекомендация.`}
            </p>
          </div>
        </section>
      </aside>
    </div>
  )
}
