import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CalendarRange, Plus, RotateCcw, ShieldAlert, Trash2, WalletCards } from 'lucide-react'
import { bonds } from '@/data/market'
import { formatBp, formatDate, formatPercent, formatUsd } from '@/lib/format'
import { buildPortfolioModel } from '@/lib/portfolio'
import { cn } from '@/lib/utils'
import type { Bond, PortfolioPosition } from '@/types/bond'

interface PortfolioViewProps {
  positions: PortfolioPosition[]
  onQuantityChange: (bondId: string, quantity: number) => void
  onRemove: (bondId: string) => void
  onSelectBond: (bond: Bond) => void
  onOpenScreener: () => void
}

const scenarios = [
  { id: 'base', label: 'Базовый', rate: 0, spread: 0 },
  { id: 'rates-up', label: 'Ставки +100', rate: 100, spread: 0 },
  { id: 'risk-off', label: 'Risk-off', rate: 50, spread: 150 },
  { id: 'rally', label: 'Ралли −100', rate: -100, spread: -50 },
]

export function PortfolioView({ positions, onQuantityChange, onRemove, onSelectBond, onOpenScreener }: PortfolioViewProps) {
  const [rateShock, setRateShock] = useState(0)
  const [spreadShock, setSpreadShock] = useState(0)
  const model = useMemo(
    () => buildPortfolioModel(positions, bonds, rateShock, spreadShock),
    [positions, rateShock, spreadShock],
  )
  const { summary } = model
  const activeScenario = scenarios.find((scenario) => scenario.rate === rateShock && scenario.spread === spreadShock)?.id

  const resetScenario = () => {
    setRateShock(0)
    setSpreadShock(0)
  }

  return (
    <div className="space-y-3">
      <header className="flex flex-col gap-4 px-1 py-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="eyebrow">LOCAL PORTFOLIO · USD · SIMULATED BONDS</div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Портфель облигаций</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Позиции, денежные потоки и чувствительность к ставкам на демонстрационной базе выпусков. Сохраняется только в этом браузере.</p>
        </div>
        <button type="button" className="button-primary self-start sm:self-auto" onClick={onOpenScreener}><Plus size={15} /> Добавить выпуск</button>
      </header>

      <section className="terminal-panel grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5" aria-label="Сводные показатели портфеля">
        <div className="portfolio-metric"><span>Чистая стоимость</span><strong id="portfolio-value">{formatUsd(summary.marketValue)}</strong></div>
        <div className="portfolio-metric"><span>НКД портфеля</span><strong id="portfolio-accrued">{formatUsd(summary.accruedValue)}</strong></div>
        <div className="portfolio-metric"><span>Полная стоимость · dirty</span><strong id="portfolio-dirty">{formatUsd(summary.dirtyValue)}</strong></div>
        <div className="portfolio-metric"><span>Годовой купон</span><strong>{formatUsd(summary.annualCoupon)}</strong></div>
        <div className="portfolio-metric"><span>Потоки за 12 мес.</span><strong>{formatUsd(summary.coupon12m + summary.redemption12m)}</strong></div>
        <div className="portfolio-metric"><span>Средневзв. YTM</span><strong>{formatPercent(summary.weightedYtm)}</strong></div>
        <div className="portfolio-metric"><span>Модифицированная дюрация</span><strong>{summary.weightedDuration.toFixed(2)} года</strong></div>
        <div className="portfolio-metric"><span>Средневзв. convexity</span><strong id="portfolio-convexity">{summary.weightedConvexity.toFixed(2)}</strong></div>
        <div className="portfolio-metric"><span>Средневзв. спред</span><strong>{formatBp(summary.weightedSpread, false)}</strong></div>
        <div className="portfolio-metric"><span>Полная доходность · 1Y</span><strong id="portfolio-total-return">{formatPercent(summary.weightedTotalReturn1y)}</strong></div>
      </section>

      <div className="portfolio-analysis-grid">
        <div className="portfolio-primary-column space-y-3">
        <section className="terminal-panel overflow-hidden" aria-labelledby="positions-title">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">POSITIONS · $100 PAR</div>
              <h2 id="positions-title" className="panel-title text-base">Позиции</h2>
            </div>
            <div className="flex items-center gap-2"><span className="demo-badge">SIMULATED</span><span className="counter">{model.holdings.length}</span></div>
          </div>

          {model.holdings.length > 0 ? (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="portfolio-table">
                  <thead><tr><th>Выпуск</th><th>Количество</th><th>Clean стоимость</th><th>Вес</th><th>Mod. дюрация</th><th>Convexity</th><th>YTM</th><th><span className="sr-only">Удалить</span></th></tr></thead>
                  <tbody>
                    {model.holdings.map(({ bond, quantity, marketValue, weight }) => (
                      <tr key={bond.id}>
                        <td><button type="button" className="bond-identity" onClick={() => onSelectBond(bond)}><span className="font-mono text-xs font-semibold">{bond.ticker}</span><span className="max-w-48 truncate text-xs text-muted-foreground">{bond.issuer}</span></button></td>
                        <td><input className="quantity-input" type="number" min="1" max="1000000" step="1" value={quantity} onChange={(event) => onQuantityChange(bond.id, Number(event.target.value))} aria-label={`Количество ${bond.ticker}`} /></td>
                        <td className="font-mono">{formatUsd(marketValue)}</td>
                        <td className="font-mono">{formatPercent(weight * 100, 1)}</td>
                        <td className="font-mono">{bond.modifiedDuration.toFixed(2)}</td>
                        <td className="font-mono">{bond.convexity.toFixed(2)}</td>
                        <td className="font-mono">{formatPercent(bond.ytm)}</td>
                        <td><button type="button" className="remove-button" onClick={() => onRemove(bond.id)} aria-label={`Удалить ${bond.ticker} из портфеля`}><Trash2 size={15} /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="divide-y divide-border md:hidden">
                {model.holdings.map(({ bond, quantity, marketValue, weight }) => (
                  <article key={bond.id} className="p-4">
                    <div className="flex items-start gap-2">
                      <button type="button" className="bond-identity min-w-0 flex-1" onClick={() => onSelectBond(bond)}><span className="font-mono text-sm font-semibold">{bond.ticker}</span><span className="truncate text-xs text-muted-foreground">{bond.issuer}</span></button>
                      <button type="button" className="remove-button" onClick={() => onRemove(bond.id)} aria-label={`Удалить ${bond.ticker} из портфеля`}><Trash2 size={15} /></button>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                      <label className="col-span-2 sm:col-span-1"><span className="portfolio-mobile-label">Количество</span><input className="quantity-input mt-1 w-full" type="number" min="1" max="1000000" step="1" value={quantity} onChange={(event) => onQuantityChange(bond.id, Number(event.target.value))} aria-label={`Количество ${bond.ticker}`} /></label>
                      <div><span className="portfolio-mobile-label">Стоимость</span><strong className="mt-2 block font-mono">{formatUsd(marketValue)}</strong></div>
                      <div><span className="portfolio-mobile-label">Вес</span><strong className="mt-2 block font-mono">{formatPercent(weight * 100, 1)}</strong></div>
                      <div><span className="portfolio-mobile-label">YTM</span><strong className="mt-2 block font-mono">{formatPercent(bond.ytm)}</strong></div>
                      <div><span className="portfolio-mobile-label">Mod. дюрация</span><strong className="mt-2 block font-mono">{bond.modifiedDuration.toFixed(2)}</strong></div>
                      <div><span className="portfolio-mobile-label">Convexity</span><strong className="mt-2 block font-mono">{bond.convexity.toFixed(2)}</strong></div>
                    </div>
                  </article>
                ))}
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center px-5 py-14 text-center">
              <WalletCards size={28} className="text-muted-foreground" />
              <h3 className="mt-4 font-semibold">Портфель пока пуст</h3>
              <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">Выберите выпуск в скринере и добавьте его через карточку облигации.</p>
              <button type="button" className="button-primary mt-5" onClick={onOpenScreener}><Plus size={15} /> Открыть скринер</button>
            </div>
          )}
          <div className="panel-note">Количество — число облигаций номиналом $100. Стоимость позиций — clean; НКД и dirty стоимость показаны отдельно. Комиссии и налоги не включены.</div>
        </section>

        <section className="terminal-panel overflow-hidden" aria-labelledby="cashflow-title">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">PROJECTED CASH FLOWS · 12 MONTHS</div>
              <h2 id="cashflow-title" className="panel-title text-base">Денежные потоки</h2>
            </div>
            <div className="flex items-center gap-3 text-[10px] text-muted-foreground"><span className="flex items-center gap-1.5"><span className="cashflow-legend bg-primary" />Купоны</span><span className="flex items-center gap-1.5"><span className="cashflow-legend bg-positive" />Погашения</span></div>
          </div>
          {model.holdings.length > 0 ? (
            <div className="h-72 px-2 pb-3 pt-5 sm:px-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={model.monthlyCashFlows} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="2 5" vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: 'var(--muted-foreground)', fontFamily: 'IBM Plex Mono' }} />
                  <YAxis tickLine={false} axisLine={false} width={54} tick={{ fontSize: 10, fill: 'var(--muted-foreground)', fontFamily: 'IBM Plex Mono' }} tickFormatter={(value) => `$${(Number(value) / 1000).toFixed(1)}k`} />
                  <Tooltip contentStyle={{ background: 'var(--popover)', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--foreground)', fontSize: 12 }} formatter={(value, name) => [formatUsd(Number(value)), name === 'coupon' ? 'Купоны' : 'Погашения']} />
                  <Bar dataKey="coupon" stackId="cashflow" fill="var(--primary)" isAnimationActive={false} />
                  <Bar dataKey="redemption" stackId="cashflow" fill="var(--positive)" isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <p className="p-8 text-center text-sm text-muted-foreground">Добавьте позиции, чтобы построить календарь платежей.</p>}
          <div className="panel-note">Полный график от расчётной даты до погашения. Купоны предполагают отсутствие досрочного отзыва и дефолта. Полная доходность 1Y — средневзвешенный сценарий с реинвестированием по YTM каждого выпуска.</div>
        </section>
        </div>

        <div className="portfolio-secondary-column">
        <section className="terminal-panel overflow-hidden" aria-labelledby="stress-title">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">INTEREST RATE RISK</div>
              <h2 id="stress-title" className="panel-title text-base">Стресс-тест</h2>
            </div>
            <button type="button" className="icon-button" onClick={resetScenario} aria-label="Сбросить стресс-сценарий"><RotateCcw size={14} /></button>
          </div>
          <div className="p-4">
            <div className="scenario-presets" aria-label="Готовые стресс-сценарии">
              {scenarios.map((scenario) => (
                <button type="button" key={scenario.id} className={cn('scenario-preset', activeScenario === scenario.id && 'scenario-preset-active')} aria-pressed={activeScenario === scenario.id} onClick={() => { setRateShock(scenario.rate); setSpreadShock(scenario.spread) }}>{scenario.label}</button>
              ))}
            </div>

            <div className="mt-5 space-y-5">
              <label className="scenario-field">
                <span><span>Параллельный сдвиг ставок</span><span className="font-mono text-foreground">{formatBp(rateShock)}</span></span>
                <input type="range" min="-300" max="300" step="25" value={rateShock} onChange={(event) => setRateShock(Number(event.target.value))} aria-label="Сдвиг ставок в базисных пунктах" />
                <span className="scenario-range-labels"><small>−300 bp</small><small>+300 bp</small></span>
              </label>
              <label className="scenario-field">
                <span><span>Сдвиг credit / agency спредов</span><span className="font-mono text-foreground">{formatBp(spreadShock)}</span></span>
                <input type="range" min="-200" max="500" step="25" value={spreadShock} onChange={(event) => setSpreadShock(Number(event.target.value))} aria-label="Сдвиг кредитных спредов в базисных пунктах" />
                <span className="scenario-range-labels"><small>−200 bp</small><small>+500 bp</small></span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 border-y border-border">
            <div className="dialog-stat border-r border-border"><span>Оценка после шока</span><strong id="stressed-value">{formatUsd(summary.stressedValue)}</strong></div>
            <div className="dialog-stat"><span>Оценка P&amp;L</span><strong id="stress-pnl" className={summary.stressPnl > 0 ? 'number-positive' : summary.stressPnl < 0 ? 'number-negative' : ''}>{summary.stressPnl > 0 ? '+' : ''}{formatUsd(summary.stressPnl)} · {formatPercent(summary.stressPnlPercent)}</strong></div>
          </div>

          <div className="max-h-64 overflow-y-auto">
            {model.holdings.map(({ bond, stressedPrice, stressPnl }) => (
              <div key={bond.id} className="stress-holding-row">
                <span><strong>{bond.ticker}</strong><small>Цена {stressedPrice.toFixed(2)}</small></span>
                <span className={cn('font-mono text-xs', stressPnl > 0 ? 'number-positive' : stressPnl < 0 ? 'number-negative' : '')}>{stressPnl > 0 ? '+' : ''}{formatUsd(stressPnl)}</span>
              </div>
            ))}
          </div>
          <div className="panel-note">ΔP/P ≈ −D<sub>mod</sub> × Δy + ½ × convexity × Δy². Приближение второго порядка: без полной переоценки потоков, callable-опций, дефолтов и ликвидности.</div>
        </section>
        </div>
      </div>

      <section className="terminal-panel overflow-hidden" aria-labelledby="upcoming-title">
        <div className="panel-heading">
          <div className="flex items-center gap-2"><CalendarRange size={16} className="text-primary" /><h2 id="upcoming-title" className="panel-title text-base">Ближайшие платежи</h2></div>
          <span className="counter">{model.cashFlows.length}</span>
        </div>
        {model.cashFlows.length > 0 ? (
          <div className="divide-y divide-border">
            {model.cashFlows.slice(0, 8).map((flow, index) => (
              <div key={`${flow.bondId}-${flow.date}-${flow.kind}-${index}`} className="upcoming-flow-row">
                <span className="min-w-0"><strong className="block font-mono text-xs">{flow.ticker} · {flow.kind}</strong><small className="mt-1 block text-xs text-muted-foreground">{formatDate(flow.date)} · {flow.quantity} шт.</small></span>
                <span className="shrink-0 text-right"><strong className="block font-mono text-sm">{formatUsd(flow.totalAmount)}</strong><small className="mt-1 block text-[10px] text-muted-foreground">{formatUsd(flow.amount, 3)} на выпуск</small></span>
              </div>
            ))}
          </div>
        ) : <p className="p-8 text-center text-sm text-muted-foreground">Будущих платежей в демонстрационном расписании нет.</p>}
        <div className="panel-note flex items-start gap-2"><ShieldAlert size={13} className="mt-0.5 shrink-0" /> Локальный демонстрационный расчёт, не инвестиционная рекомендация. Портфель не синхронизируется с сервером.</div>
      </section>
    </div>
  )
}
