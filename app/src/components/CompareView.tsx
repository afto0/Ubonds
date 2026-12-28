import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { GitCompareArrows, Plus, RotateCcw, X } from 'lucide-react'
import { bonds, defaultComparison } from '@/data/market'
import { buildComparisonChart, getHistoryChange } from '@/lib/comparison'
import type { ComparisonMode } from '@/lib/comparison'
import { calculateTotalReturn } from '@/lib/fixedIncome'
import { formatBp, formatDate, formatPercent, formatPrice } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Bond } from '@/types/bond'

interface CompareViewProps {
  selectedIds: string[]
  onSelectedIdsChange: (ids: string[]) => void
  onSelectBond: (bond: Bond) => void
}

const maxComparedBonds = 4
const comparisonColors = ['var(--compare-1)', 'var(--compare-2)', 'var(--compare-3)', 'var(--compare-4)']
const lineDashes = ['0', '7 4', '2 3', '9 3 2 3']
const getTotalReturn1y = (bond: Bond) => calculateTotalReturn(bond, bond.settlementDate)?.totalReturnPercent ?? null

export function CompareView({ selectedIds, onSelectedIdsChange, onSelectBond }: CompareViewProps) {
  const [mode, setMode] = useState<ComparisonMode>('indexed')
  const [candidateId, setCandidateId] = useState('')
  const selectedBonds = useMemo(
    () => selectedIds.map((id) => bonds.find((bond) => bond.id === id)).filter((bond): bond is Bond => Boolean(bond)),
    [selectedIds],
  )
  const availableBonds = bonds.filter((bond) => !selectedIds.includes(bond.id))
  const effectiveCandidateId = availableBonds.some((bond) => bond.id === candidateId) ? candidateId : availableBonds[0]?.id ?? ''
  const chartData = useMemo(() => buildComparisonChart(selectedBonds, mode), [selectedBonds, mode])
  const atLimit = selectedBonds.length >= maxComparedBonds

  const addBond = () => {
    if (!effectiveCandidateId || atLimit) return
    onSelectedIdsChange([...selectedIds, effectiveCandidateId])
    setCandidateId('')
  }

  const removeBond = (id: string) => onSelectedIdsChange(selectedIds.filter((selectedId) => selectedId !== id))

  return (
    <div className="space-y-3">
      <header className="flex flex-col gap-4 px-1 py-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="eyebrow">RELATIVE VALUE · 24 SIMULATED OBSERVATIONS</div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Сравнение выпусков</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Динамика цен, доходность и риск до четырёх облигаций на одном экране. Индексация к 100 помогает сопоставлять выпуски с разными ценами.</p>
        </div>
        <button type="button" className="button-secondary self-start sm:self-auto" onClick={() => onSelectedIdsChange(defaultComparison)}><RotateCcw size={15} /> Сбросить набор</button>
      </header>

      <section className="terminal-panel overflow-hidden" aria-labelledby="comparison-chart-title">
        <div className="panel-heading flex-col items-stretch sm:flex-row sm:items-center">
          <div>
            <div className="eyebrow">PRICE COMPARISON · USD</div>
            <h2 id="comparison-chart-title" className="panel-title text-base">Динамика цен</h2>
          </div>
          <div className="segmented-control self-start" aria-label="Режим графика сравнения">
            <button type="button" className={cn('segment-button', mode === 'indexed' && 'segment-button-active')} aria-pressed={mode === 'indexed'} onClick={() => setMode('indexed')}>База 100</button>
            <button type="button" className={cn('segment-button', mode === 'price' && 'segment-button-active')} aria-pressed={mode === 'price'} onClick={() => setMode('price')}>Чистая цена</button>
          </div>
        </div>

        <div className="border-b border-border p-4">
          <div className="comparison-picker">
            <label className="filter-field min-w-0 flex-1">
              <span>Выпуск для сравнения</span>
              <select className="filter-input" value={effectiveCandidateId} onChange={(event) => setCandidateId(event.target.value)} disabled={atLimit || availableBonds.length === 0} aria-label="Выпуск для сравнения">
                {availableBonds.map((bond) => <option key={bond.id} value={bond.id}>{bond.ticker} · {bond.issuer} · {formatPercent(bond.coupon, 3)}</option>)}
              </select>
            </label>
            <button type="button" className="button-primary comparison-add-button" onClick={addBond} disabled={atLimit || !effectiveCandidateId}><Plus size={15} /> Добавить</button>
          </div>
          <div className="mt-2 min-h-5 text-xs text-muted-foreground" aria-live="polite">
            {atLimit ? 'Достигнут лимит: 4 выпуска. Удалите один, чтобы добавить другой.' : `Выбрано ${selectedBonds.length} из ${maxComparedBonds}; набор сохраняется в этом браузере.`}
          </div>

          {selectedBonds.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2" aria-label="Выбранные выпуски">
              {selectedBonds.map((bond, index) => (
                <div key={bond.id} className="comparison-chip" style={{ '--series-color': comparisonColors[index] } as CSSProperties}>
                  <span className="comparison-chip-dot" aria-hidden="true" />
                  <span className="font-mono text-xs font-semibold">{bond.ticker}</span>
                  <span className="max-w-40 truncate text-xs text-muted-foreground">{bond.issuer}</span>
                  <button type="button" onClick={() => removeBond(bond.id)} aria-label={`Удалить ${bond.ticker} из сравнения`}><X size={14} /></button>
                </div>
              ))}
            </div>
          )}
        </div>

        {selectedBonds.length > 0 ? (
          <div id="comparison-chart" data-mode={mode} className="comparison-chart h-80 px-2 pb-3 pt-5 sm:h-96 sm:px-4" aria-label={mode === 'indexed' ? 'График цен, начало периода равно 100' : 'График чистых цен в процентах от номинала'}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="2 5" vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={24} tick={{ fontSize: 10, fill: 'var(--muted-foreground)', fontFamily: 'IBM Plex Mono' }} />
                <YAxis domain={['dataMin - 0.5', 'dataMax + 0.5']} tickLine={false} axisLine={false} width={52} tick={{ fontSize: 10, fill: 'var(--muted-foreground)', fontFamily: 'IBM Plex Mono' }} tickFormatter={(value) => Number(value).toFixed(mode === 'indexed' ? 1 : 0)} />
                <Tooltip
                  contentStyle={{ background: 'var(--popover)', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--foreground)', fontSize: 12 }}
                  labelFormatter={(label) => `Демо-наблюдение ${label}`}
                  formatter={(value, name) => [mode === 'indexed' ? Number(value).toFixed(2) : formatPrice(Number(value)), String(name)]}
                />
                {selectedBonds.map((bond, index) => (
                  <Line key={bond.id} type="monotone" dataKey={bond.id} name={bond.ticker} stroke={comparisonColors[index]} strokeWidth={2.25} strokeDasharray={lineDashes[index]} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} isAnimationActive={false} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex flex-col items-center px-5 py-14 text-center">
            <GitCompareArrows size={30} className="text-muted-foreground" />
            <h3 className="mt-4 font-semibold">Нет выпусков для сравнения</h3>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">Добавьте облигацию через список выше или восстановите начальный набор.</p>
            <button type="button" className="button-primary mt-5" onClick={() => onSelectedIdsChange(defaultComparison)}><RotateCcw size={15} /> Восстановить набор</button>
          </div>
        )}
        <div className="panel-note">{mode === 'indexed' ? 'Каждая серия начинается со 100; показано изменение только чистой цены, без реинвестирования купонов.' : 'Чистая цена в процентах от номинала; НКД не включён.'} Все 24 наблюдения симулированы.</div>
      </section>

      <section className="terminal-panel overflow-hidden" aria-labelledby="comparison-metrics-title">
        <div className="panel-heading">
          <div>
            <div className="eyebrow">YIELD · TOTAL RETURN · CONVEXITY</div>
            <h2 id="comparison-metrics-title" className="panel-title text-base">Доходность и риск</h2>
          </div>
          <div className="flex items-center gap-2"><span className="demo-badge">SIMULATED</span><span className="counter">{selectedBonds.length}</span></div>
        </div>

        {selectedBonds.length > 0 ? (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="comparison-table">
                <thead><tr><th>Выпуск</th><th>Рейтинг</th><th>Купон</th><th>Clean цена</th><th>YTM</th><th>YTW</th><th>Mod. дюрация</th><th>Convexity</th><th>Полная 1Y</th><th>Спред</th><th>Изм. цены</th><th>Погашение</th></tr></thead>
                <tbody>
                  {selectedBonds.map((bond, index) => {
                    const change = getHistoryChange(bond)
                    const totalReturn = getTotalReturn1y(bond)
                    return (
                      <tr key={bond.id}>
                        <td><div className="flex items-center gap-2"><span className="comparison-table-dot" style={{ background: comparisonColors[index] }} /><button type="button" className="bond-identity" onClick={() => onSelectBond(bond)}><span className="font-mono text-xs font-semibold">{bond.ticker}</span><span className="max-w-44 truncate text-xs text-muted-foreground">{bond.issuer}</span></button></div></td>
                        <td><span className="rating-badge">{bond.rating}</span></td>
                        <td className="font-mono">{formatPercent(bond.coupon, 3)}</td>
                        <td className="font-mono">{formatPrice(bond.cleanPrice)}</td>
                        <td className="font-mono font-semibold">{formatPercent(bond.ytm)}</td>
                        <td className="font-mono">{formatPercent(bond.ytw)}</td>
                        <td className="font-mono">{bond.modifiedDuration.toFixed(2)}</td>
                        <td className="font-mono">{bond.convexity.toFixed(2)}</td>
                        <td className="comparison-total-return font-mono font-semibold">{formatPercent(totalReturn)}</td>
                        <td className="font-mono">{formatBp(bond.spreadBp, false)}</td>
                        <td className={cn('comparison-change font-mono', change >= 0 ? 'number-positive' : 'number-negative')}>{change > 0 ? '+' : ''}{formatPercent(change)}</td>
                        <td className="whitespace-nowrap font-mono text-xs text-muted-foreground">{formatDate(bond.maturityDate)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-border md:hidden">
              {selectedBonds.map((bond, index) => {
                const change = getHistoryChange(bond)
                const totalReturn = getTotalReturn1y(bond)
                return (
                  <article key={bond.id} className="p-4">
                    <div className="flex items-center gap-2">
                      <span className="comparison-table-dot" style={{ background: comparisonColors[index] }} />
                      <button type="button" className="bond-identity min-w-0 flex-1" onClick={() => onSelectBond(bond)}><span className="font-mono text-sm font-semibold">{bond.ticker}</span><span className="truncate text-xs text-muted-foreground">{bond.issuer}</span></button>
                      <span className="rating-badge">{bond.rating}</span>
                    </div>
                    <div className="mt-4 grid grid-cols-3 gap-x-3 gap-y-4">
                      <div className="comparison-mobile-stat"><span>YTM</span><strong>{formatPercent(bond.ytm)}</strong></div>
                      <div className="comparison-mobile-stat"><span>YTW</span><strong>{formatPercent(bond.ytw)}</strong></div>
                      <div className="comparison-mobile-stat"><span>Полная 1Y</span><strong className="comparison-total-return">{formatPercent(totalReturn)}</strong></div>
                      <div className="comparison-mobile-stat"><span>Mod. дюрация</span><strong>{bond.modifiedDuration.toFixed(2)}</strong></div>
                      <div className="comparison-mobile-stat"><span>Convexity</span><strong>{bond.convexity.toFixed(2)}</strong></div>
                      <div className="comparison-mobile-stat"><span>Спред</span><strong>{formatBp(bond.spreadBp, false)}</strong></div>
                      <div className="comparison-mobile-stat"><span>Купон</span><strong>{formatPercent(bond.coupon, 3)}</strong></div>
                      <div className="comparison-mobile-stat"><span>Clean цена</span><strong>{formatPrice(bond.cleanPrice)}</strong></div>
                      <div className="comparison-mobile-stat"><span>Изм. цены</span><strong className={change >= 0 ? 'number-positive' : 'number-negative'}>{change > 0 ? '+' : ''}{formatPercent(change)}</strong></div>
                    </div>
                    <div className="mt-4 text-xs text-muted-foreground">Погашение · <span className="font-mono">{formatDate(bond.maturityDate)}</span></div>
                  </article>
                )
              })}
            </div>
          </>
        ) : <p className="p-8 text-center text-sm text-muted-foreground">Показатели появятся после добавления выпусков.</p>}
        <div className="panel-note">Изменение цены рассчитано по 24 наблюдениям и не включает купоны. «Полная 1Y» — отдельный сценарий: начальная dirty price, купоны, реинвестирование и терминальная переоценка по текущей YTM. Не прогноз.</div>
      </section>
    </div>
  )
}
