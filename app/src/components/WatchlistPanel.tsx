import { Plus, Star } from 'lucide-react'
import { formatPercent } from '@/lib/format'
import type { Bond } from '@/types/bond'

interface WatchlistPanelProps {
  bonds: Bond[]
  onToggle: (id: string) => void
  onSelect: (bond: Bond) => void
  onOpenScreener: () => void
}

export function WatchlistPanel({ bonds, onToggle, onSelect, onOpenScreener }: WatchlistPanelProps) {
  return (
    <section className="terminal-panel flex min-h-0 flex-col" aria-labelledby="watchlist-panel-title">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">МОИ ИНСТРУМЕНТЫ</div>
          <h2 id="watchlist-panel-title" className="panel-title text-base">Наблюдение</h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="demo-badge">SIMULATED</span>
          <span className="counter">{bonds.length}</span>
        </div>
      </div>
      <div className="divide-y divide-border">
        {bonds.map((bond) => (
          <div key={bond.id} className="watchlist-row group">
            <button type="button" className="min-w-0 flex-1 py-3 text-left" onClick={() => onSelect(bond)}>
              <span className="flex items-center justify-between gap-2">
                <strong className="truncate font-mono text-xs">{bond.ticker}</strong>
                <span className="font-mono text-xs">{bond.cleanPrice.toFixed(2)}</span>
              </span>
              <span className="mt-1 flex items-center justify-between gap-2">
                <span className="truncate text-xs text-muted-foreground">{bond.issuer}</span>
                <span className="shrink-0 font-mono text-[11px] text-muted-foreground">YTM {formatPercent(bond.ytm)}</span>
              </span>
            </button>
            <button type="button" className="watchlist-star" onClick={() => onToggle(bond.id)} aria-label={`Удалить ${bond.ticker} из наблюдения`}>
              <Star size={14} fill="currentColor" />
            </button>
          </div>
        ))}
      </div>
      {bonds.length === 0 && (
        <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 text-center">
          <Star size={24} className="mb-3 text-muted-foreground" />
          <p className="text-sm font-medium">Список пока пуст</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">Добавьте выпуски через скринер.</p>
        </div>
      )}
      <button type="button" className="panel-footer-button mt-auto" onClick={onOpenScreener}>
        <Plus size={15} /> Добавить облигацию
      </button>
    </section>
  )
}
