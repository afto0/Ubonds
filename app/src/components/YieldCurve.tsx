import { CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertCircle, ExternalLink, RefreshCw } from 'lucide-react'
import { getChangeBp, periods, treasuryCurve } from '@/data/market'
import { formatBp, formatDate, formatDateTime, formatPercent } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Period, TreasuryPoint } from '@/types/bond'
import type { RemoteResource, TreasuryCurveResponse } from '@/types/market'

interface YieldCurveProps {
  period: Period
  onPeriodChange: (period: Period) => void
  selectedMaturity: string
  onSelectMaturity: (maturity: string) => void
  resource: RemoteResource<TreasuryCurveResponse>
  onRetry: () => void
}

function CurveTooltip({ active, payload, period }: { active?: boolean; payload?: Array<{ payload: TreasuryPoint }>; period: Period }) {
  if (!active || !payload?.length) return null
  const point = payload[0].payload
  return (
    <div className="chart-tooltip">
      <div className="mb-2 font-mono text-xs font-semibold">US {point.maturity}</div>
      <div className="flex items-center justify-between gap-6 text-xs">
        <span className="text-muted-foreground">Текущая</span>
        <span className="font-mono font-semibold">{formatPercent(point.yield)}</span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-6 text-xs">
        <span className="text-muted-foreground">{period} назад</span>
        <span className="font-mono">{formatPercent(point.history[period])}</span>
      </div>
      <div className="mt-2 border-t border-border pt-2 text-xs text-muted-foreground">
        Изменение <span className="ml-2 font-mono text-foreground">{formatBp(getChangeBp(point, period))}</span>
      </div>
    </div>
  )
}

export function YieldCurve({ period, onPeriodChange, selectedMaturity, onSelectMaturity, resource, onRetry }: YieldCurveProps) {
  const curve = resource.data?.data.points ?? treasuryCurve
  const data = curve.map((point) => ({ ...point, previous: point.history[period] }))
  const selected = curve.find((point) => point.maturity === selectedMaturity)
  const twoYear = curve.find((point) => point.maturity === '2Y')
  const tenYear = curve.find((point) => point.maturity === '10Y')
  const slope = twoYear && tenYear ? Math.round((tenYear.yield - twoYear.yield) * 100) : null
  const isOfficial = Boolean(resource.data)

  return (
    <section className="terminal-panel overflow-hidden" aria-labelledby="curve-title">
      <div className="panel-heading flex-col gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="eyebrow">US TREASURY · ACT/ACT</div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 id="curve-title" className="panel-title">Кривая доходности</h1>
            <span className={cn('demo-badge mt-0.5', isOfficial && 'live-badge')}>
              {isOfficial ? 'OFFICIAL' : resource.loading ? 'DEMO · LOADING LIVE' : 'DEMO FALLBACK'}
            </span>
          </div>
        </div>
        <div className="segmented-control" aria-label="Период сравнения">
          {periods.map((item) => (
            <button
              key={item}
              type="button"
              className={cn('segment-button', period === item && 'segment-button-active')}
              aria-pressed={period === item}
              onClick={() => onPeriodChange(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 border-b border-border">
        <div className="metric-strip border-r border-border">
          <span>Наклон 2Y–10Y</span>
          <strong className={slope !== null ? slope >= 0 ? 'number-positive' : 'number-negative' : ''}>{slope === null ? '—' : formatBp(slope)}</strong>
        </div>
        <div className="metric-strip border-r border-border">
          <span>Выбран срок</span>
          <strong>{selectedMaturity}</strong>
        </div>
        <div className="metric-strip">
          <span>Доходность</span>
          <strong>{selected ? formatPercent(selected.yield) : '—'}</strong>
        </div>
      </div>

      <div className="h-[270px] px-2 pb-1 pt-5 sm:h-[310px] sm:px-4">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -14, bottom: 0 }} onClick={(state) => {
            const label = state?.activeLabel
            if (typeof label === 'string') onSelectMaturity(label)
          }}>
            <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="2 5" vertical={false} />
            <XAxis dataKey="maturity" stroke="var(--muted-foreground)" tickLine={false} axisLine={false} tick={{ fontSize: 11, fontFamily: 'IBM Plex Mono' }} />
            <YAxis domain={['dataMin - 0.15', 'dataMax + 0.15']} stroke="var(--muted-foreground)" tickLine={false} axisLine={false} tick={{ fontSize: 11, fontFamily: 'IBM Plex Mono' }} tickFormatter={(value) => `${Number(value).toFixed(1)}%`} />
            <Tooltip content={<CurveTooltip period={period} />} cursor={{ stroke: 'var(--chart-cursor)', strokeDasharray: '3 3' }} />
            <Line type="monotone" dataKey="previous" name={`${period} назад`} stroke="var(--chart-previous)" strokeWidth={1.5} strokeDasharray="5 5" dot={false} activeDot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="yield" name="Текущая" stroke="var(--chart-current)" strokeWidth={2.5} dot={{ r: 3, fill: 'var(--card)', stroke: 'var(--chart-current)', strokeWidth: 1.5 }} activeDot={{ r: 5, fill: 'var(--chart-current)', stroke: 'var(--card)', strokeWidth: 2 }} isAnimationActive={false} />
            {selected && <ReferenceDot x={selected.maturity} y={selected.yield} r={7} fill="none" stroke="var(--chart-current)" strokeWidth={1.5} />}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="curve-table-wrap">
        <table className="curve-table">
          <thead>
            <tr>
              <th>Срок</th>
              {curve.map((point) => <th key={point.maturity}>{point.maturity}</th>)}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Ставка</td>
              {curve.map((point) => (
                <td key={point.maturity}>
                  <button type="button" onClick={() => onSelectMaturity(point.maturity)} className={cn('curve-value', selectedMaturity === point.maturity && 'curve-value-selected')} aria-label={`Выбрать ${point.maturity}`}>
                    {formatPercent(point.yield)}
                  </button>
                </td>
              ))}
            </tr>
            <tr>
              <td>{period}</td>
              {curve.map((point) => {
                const change = getChangeBp(point, period)
                return <td key={point.maturity} className={change > 0 ? 'number-negative' : change < 0 ? 'number-positive' : ''}>{formatBp(change)}</td>
              })}
            </tr>
          </tbody>
        </table>
      </div>

      <div className="curve-source" aria-live="polite">
        {resource.data ? (
          <span>
            {resource.data.meta.stale && <span className="stale-badge">STALE CACHE</span>}
            Данные на {formatDate(resource.data.data.asOf)} · получено {formatDateTime(resource.data.meta.fetchedAt)} ·{' '}
            <a href={resource.data.meta.source.url} target="_blank" rel="noreferrer">{resource.data.meta.source.name}<ExternalLink size={11} /></a>
          </span>
        ) : (
          <span className="flex items-center gap-2">
            {resource.error && <AlertCircle size={13} className="shrink-0 text-negative" />}
            {resource.loading ? 'Временно показана демонстрационная кривая; загружаем официальные данные.' : 'Официальный источник недоступен; показана демонстрационная кривая.'}
          </span>
        )}
        {resource.error && (
          <button type="button" className="source-retry" onClick={onRetry}><RefreshCw size={12} /> Повторить</button>
        )}
      </div>
    </section>
  )
}
