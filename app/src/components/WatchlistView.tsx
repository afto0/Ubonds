import { useMemo, useState } from 'react'
import { ArrowRight, Search, Star, Trash2 } from 'lucide-react'
import { bonds } from '@/data/market'
import { formatBp, formatDate, formatPercent } from '@/lib/format'
import type { Bond } from '@/types/bond'

interface WatchlistViewProps {
  watchlistIds: string[]
  onToggleWatchlist: (id: string) => void
  onSelectBond: (bond: Bond) => void
  onOpenScreener: () => void
}

export function WatchlistView({ watchlistIds, onToggleWatchlist, onSelectBond, onOpenScreener }: WatchlistViewProps) {
  const [query, setQuery] = useState('')
  const savedBonds = useMemo(() => watchlistIds
    .map((id) => bonds.find((bond) => bond.id === id))
    .filter((bond): bond is Bond => Boolean(bond))
    .filter((bond) => `${bond.issuer} ${bond.ticker}`.toLocaleLowerCase('ru').includes(query.toLocaleLowerCase('ru'))), [watchlistIds, query])

  return (
    <section className="terminal-panel overflow-hidden" aria-labelledby="watchlist-title">
      <div className="border-b border-border p-4 sm:p-5">
        <div className="eyebrow">СОХРАНЁННЫЕ ВЫПУСКИ</div>
        <div className="mt-1 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 id="watchlist-title" className="text-xl font-semibold tracking-tight sm:text-2xl">Список наблюдения</h1>
            <p className="mt-1 text-sm text-muted-foreground">Сохраняется локально в этом браузере.</p>
          </div>
          {watchlistIds.length > 0 && (
            <label className="relative block sm:w-72">
              <span className="sr-only">Поиск в списке наблюдения</span>
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} className="filter-input pl-9" placeholder="Найти выпуск" />
            </label>
          )}
        </div>
      </div>

      {watchlistIds.length === 0 ? (
        <div className="flex flex-col items-center px-5 py-20 text-center">
          <span className="empty-icon"><Star size={28} /></span>
          <h2 className="mt-5 text-lg font-semibold">Добавьте первый выпуск</h2>
          <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">Сохраняйте облигации из скринера, чтобы следить за ценой, доходностью и спредом в одном месте.</p>
          <button type="button" className="button-primary mt-6" onClick={onOpenScreener}>Открыть скринер <ArrowRight size={16} /></button>
        </div>
      ) : savedBonds.length === 0 ? (
        <div className="px-5 py-16 text-center">
          <p className="font-medium">В сохранённом списке ничего не найдено</p>
          <button type="button" className="button-secondary mt-4" onClick={() => setQuery('')}>Очистить поиск</button>
        </div>
      ) : (
        <div className="divide-y divide-border">
          <div className="watchlist-header hidden md:grid">
            <span>Выпуск</span><span>Цена</span><span>YTM</span><span>Дюрация</span><span>Спред</span><span>Погашение</span><span />
          </div>
          {savedBonds.map((bond) => (
            <div key={bond.id} className="watchlist-item">
              <button type="button" className="bond-identity min-w-0" onClick={() => onSelectBond(bond)}>
                <span className="font-mono text-sm font-semibold">{bond.ticker} · {formatPercent(bond.coupon, 3)}</span>
                <span className="truncate text-xs text-muted-foreground">{bond.issuer} · {bond.rating}</span>
              </button>
              <div className="watchlist-mobile-stat"><span>Цена</span><strong>{bond.cleanPrice.toFixed(2)}</strong></div>
              <div className="watchlist-mobile-stat"><span>YTM</span><strong>{formatPercent(bond.ytm)}</strong></div>
              <div className="watchlist-mobile-stat"><span>Mod. дюрация</span><strong>{bond.modifiedDuration.toFixed(2)}</strong></div>
              <div className="watchlist-mobile-stat"><span>Спред</span><strong>{formatBp(bond.spreadBp, false)}</strong></div>
              <div className="watchlist-mobile-stat"><span>Погашение</span><strong>{formatDate(bond.maturityDate)}</strong></div>
              <button type="button" className="icon-button justify-self-end text-muted-foreground hover:text-negative" onClick={() => onToggleWatchlist(bond.id)} aria-label={`Удалить ${bond.ticker}`}><Trash2 size={17} /></button>
            </div>
          ))}
          <button type="button" className="panel-footer-button w-full" onClick={onOpenScreener}>Добавить ещё облигации <ArrowRight size={15} /></button>
        </div>
      )}
    </section>
  )
}
