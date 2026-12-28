import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertCircle, ExternalLink, RefreshCw } from 'lucide-react'
import { formatDate, formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { EtfResponse, RemoteResource } from '@/types/market'

interface EtfPanelProps {
  resource: RemoteResource<EtfResponse>
  selectedSymbol: string
  onSelectSymbol: (symbol: string) => void
  onRetry: () => void
}

export function EtfPanel({ resource, selectedSymbol, onSelectSymbol, onRetry }: EtfPanelProps) {
  const { data, loading, error } = resource
  const selected = data?.data.find((quote) => quote.symbol === selectedSymbol) ?? data?.data[0]

  return (
    <section id="bond-etf-panel" className="terminal-panel scroll-mt-4 overflow-hidden" aria-labelledby="etf-panel-title">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">BOND ETF · USD</div>
          <h2 id="etf-panel-title" className="panel-title text-base">Фонды облигаций</h2>
        </div>
        <span className={cn('demo-badge', data && 'live-badge')}>{loading && !data ? 'LOADING' : data ? 'DELAYED' : 'НЕТ ДАННЫХ'}</span>
      </div>

      {loading && !data && (
        <div className="space-y-3 p-4" role="status">
          <span className="text-xs text-muted-foreground">Загрузка котировок и истории…</span>
          {[0, 1, 2, 3].map((item) => <div key={item} className="h-9 animate-pulse rounded-sm bg-muted" />)}
        </div>
      )}

      {error && !data && (
        <div className="p-4" role="alert">
          <AlertCircle size={20} className="mb-3 text-negative" />
          <p className="text-sm font-medium">Котировки ETF недоступны</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">Демонстрационные цены не подставляются. Проверьте соединение и повторите запрос.</p>
          <button type="button" className="button-secondary mt-4 w-full" onClick={onRetry}>
            <RefreshCw size={14} /> Повторить загрузку
          </button>
        </div>
      )}

      {data && (
        <>
          <div className="divide-y divide-border" aria-label="Котировки облигационных ETF">
            {data.data.map((quote) => (
              <button
                type="button"
                key={quote.symbol}
                className={cn('etf-row', selected?.symbol === quote.symbol && 'etf-row-active')}
                onClick={() => onSelectSymbol(quote.symbol)}
                aria-pressed={selected?.symbol === quote.symbol}
              >
                <span className="min-w-0 text-left">
                  <strong className="block font-mono text-xs">{quote.symbol}</strong>
                  <small className="block truncate text-[10px] text-muted-foreground">{quote.name}</small>
                </span>
                <span className="shrink-0 text-right font-mono">
                  <strong className="block text-xs">{quote.price.toFixed(2)}</strong>
                  <small className={cn('text-[10px]', quote.changePercent >= 0 ? 'number-positive' : 'number-negative')}>
                    {quote.changePercent > 0 ? '+' : ''}{quote.changePercent.toFixed(2)}%
                  </small>
                </span>
              </button>
            ))}
          </div>

          {selected && (
            <div className="border-t border-border bg-background/40 p-3">
              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <span className="block truncate text-xs font-semibold">{selected.symbol} · 3 месяца</span>
                  <span className="mt-0.5 block text-[10px] text-muted-foreground">{formatDateTime(selected.asOf)}</span>
                </div>
                <span className={cn('shrink-0 font-mono text-xs', selected.change >= 0 ? 'number-positive' : 'number-negative')}>
                  {selected.change > 0 ? '+' : ''}{selected.change.toFixed(2)}
                </span>
              </div>
              <div className="mt-3 h-24" role="img" aria-label={`Дневная история цены ${selected.symbol} за три месяца`}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={selected.history} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="etfPriceFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--chart-current)" stopOpacity={0.25} />
                        <stop offset="100%" stopColor="var(--chart-current)" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="date" hide />
                    <YAxis hide domain={['dataMin', 'dataMax']} />
                    <Tooltip
                      contentStyle={{ background: 'var(--popover)', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--foreground)', fontSize: 11 }}
                      labelFormatter={(label) => typeof label === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(label) ? formatDate(label) : ''}
                      formatter={(value) => [`$${Number(value).toFixed(2)}`, 'Закрытие']}
                    />
                    <Area type="monotone" dataKey="close" stroke="var(--chart-current)" strokeWidth={1.8} fill="url(#etfPriceFill)" isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <a className="source-link" href={selected.sourceUrl} target="_blank" rel="noreferrer">
                {data.meta.source.name} <ExternalLink size={12} />
              </a>
            </div>
          )}

          <div className="panel-note">
            {data.meta.partial ? 'Часть тикеров недоступна. ' : ''}Задержанные котировки, не real-time. Обновлено {formatDateTime(data.meta.fetchedAt)}.
          </div>
        </>
      )}
    </section>
  )
}
