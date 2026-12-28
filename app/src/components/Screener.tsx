import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, RotateCcw, Search, Star } from 'lucide-react'
import { bonds } from '@/data/market'
import { formatBp, formatDate, formatPercent, yearsToMaturity } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Bond, BondType } from '@/types/bond'

interface ScreenerProps {
  initialQuery: string
  watchlistIds: string[]
  onToggleWatchlist: (id: string) => void
  onSelectBond: (bond: Bond) => void
}

type SortKey = 'issuer' | 'cleanPrice' | 'ytm' | 'duration' | 'maturityDate' | 'spreadBp'
type SortDirection = 'asc' | 'desc'

export function Screener({ initialQuery, watchlistIds, onToggleWatchlist, onSelectBond }: ScreenerProps) {
  const [query, setQuery] = useState(initialQuery)
  const [type, setType] = useState<'all' | BondType>('all')
  const [rating, setRating] = useState('all')
  const [maturity, setMaturity] = useState('all')
  const [minYtm, setMinYtm] = useState(0)
  const [sortKey, setSortKey] = useState<SortKey>('ytm')
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc')

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('ru')
    return bonds
      .filter((bond) => {
        const searchText = `${bond.issuer} ${bond.ticker} ${bond.cusip} ${bond.isin} ${bond.sector}`.toLocaleLowerCase('ru')
        const years = yearsToMaturity(bond.maturityDate)
        const maturityMatch = maturity === 'all' || (maturity === 'short' && years < 3) || (maturity === 'medium' && years >= 3 && years <= 7) || (maturity === 'long' && years > 7)
        return (!normalizedQuery || searchText.includes(normalizedQuery))
          && (type === 'all' || bond.type === type)
          && (rating === 'all' || bond.rating.startsWith(rating))
          && maturityMatch
          && bond.ytm >= minYtm
      })
      .sort((a, b) => {
        const first = a[sortKey]
        const second = b[sortKey]
        const result = typeof first === 'string' ? first.localeCompare(String(second), 'ru') : Number(first) - Number(second)
        return sortDirection === 'asc' ? result : -result
      })
  }, [query, type, rating, maturity, minYtm, sortKey, sortDirection])

  const reset = () => {
    setQuery('')
    setType('all')
    setRating('all')
    setMaturity('all')
    setMinYtm(0)
  }

  const changeSort = (key: SortKey) => {
    if (sortKey === key) setSortDirection((direction) => direction === 'asc' ? 'desc' : 'asc')
    else {
      setSortKey(key)
      setSortDirection(key === 'issuer' || key === 'maturityDate' ? 'asc' : 'desc')
    }
  }

  const renderSortIcon = (column: SortKey) => sortKey !== column
    ? <ArrowUpDown size={12} />
    : sortDirection === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />

  return (
    <section className="terminal-panel overflow-hidden" aria-labelledby="screener-title">
      <div className="border-b border-border p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="eyebrow">US FIXED INCOME · USD</div>
            <h1 id="screener-title" className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">Скринер облигаций</h1>
            <p className="mt-1 text-sm text-muted-foreground">Поиск по демонстрационной базе из {bonds.length} выпусков.</p>
          </div>
          <button type="button" className="button-secondary self-start sm:self-auto" onClick={reset}><RotateCcw size={15} /> Сбросить</button>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="filter-field sm:col-span-2 lg:col-span-1">
            <span>Поиск</span>
            <span className="relative block">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} className="filter-input pl-9" placeholder="Эмитент, ticker, CUSIP" />
            </span>
          </label>
          <label className="filter-field">
            <span>Тип</span>
            <select value={type} onChange={(event) => setType(event.target.value as 'all' | BondType)} className="filter-input">
              <option value="all">Все типы</option>
              <option value="Treasury">Treasury</option>
              <option value="Corporate">Corporate</option>
              <option value="Agency">Agency</option>
              <option value="TIPS">TIPS</option>
            </select>
          </label>
          <label className="filter-field">
            <span>Рейтинг</span>
            <select value={rating} onChange={(event) => setRating(event.target.value)} className="filter-input">
              <option value="all">Любой</option>
              <option value="AAA">AAA</option>
              <option value="AA">AA категория</option>
              <option value="A">A категория</option>
              <option value="BBB">BBB категория</option>
              <option value="BB">BB категория</option>
            </select>
          </label>
          <label className="filter-field">
            <span>До погашения</span>
            <select value={maturity} onChange={(event) => setMaturity(event.target.value)} className="filter-input">
              <option value="all">Любой срок</option>
              <option value="short">До 3 лет</option>
              <option value="medium">3–7 лет</option>
              <option value="long">Более 7 лет</option>
            </select>
          </label>
          <label className="filter-field">
            <span>YTM от</span>
            <select value={minYtm} onChange={(event) => setMinYtm(Number(event.target.value))} className="filter-input">
              <option value={0}>Без ограничения</option>
              <option value={4}>4%</option>
              <option value={4.5}>4,5%</option>
              <option value={5}>5%</option>
              <option value={6}>6%</option>
            </select>
          </label>
        </div>
      </div>

      <div className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-5">
        <span className="text-sm text-muted-foreground">Найдено <strong className="font-mono text-foreground">{filtered.length}</strong></span>
        <span className="demo-badge">SIMULATED</span>
      </div>

      {filtered.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="screener-table">
            <thead>
              <tr>
                <th className="w-10"><span className="sr-only">Наблюдение</span></th>
                <th><button type="button" onClick={() => changeSort('issuer')}>Выпуск {renderSortIcon('issuer')}</button></th>
                <th className="hidden md:table-cell">Рейтинг</th>
                <th><button type="button" onClick={() => changeSort('cleanPrice')}>Цена {renderSortIcon('cleanPrice')}</button></th>
                <th><button type="button" onClick={() => changeSort('ytm')}>YTM {renderSortIcon('ytm')}</button></th>
                <th className="hidden lg:table-cell"><button type="button" onClick={() => changeSort('duration')}>Дюрация {renderSortIcon('duration')}</button></th>
                <th className="hidden sm:table-cell"><button type="button" onClick={() => changeSort('spreadBp')}>Спред {renderSortIcon('spreadBp')}</button></th>
                <th className="hidden xl:table-cell"><button type="button" onClick={() => changeSort('maturityDate')}>Погашение {renderSortIcon('maturityDate')}</button></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((bond) => {
                const saved = watchlistIds.includes(bond.id)
                return (
                  <tr key={bond.id}>
                    <td>
                      <button type="button" className={cn('star-button', saved && 'star-button-active')} onClick={() => onToggleWatchlist(bond.id)} aria-label={saved ? `Удалить ${bond.ticker} из наблюдения` : `Добавить ${bond.ticker} в наблюдение`}>
                        <Star size={16} fill={saved ? 'currentColor' : 'none'} />
                      </button>
                    </td>
                    <td>
                      <button type="button" className="bond-identity" onClick={() => onSelectBond(bond)}>
                        <span className="font-mono text-xs font-semibold text-foreground">{bond.ticker} · {formatPercent(bond.coupon, 3)}</span>
                        <span className="max-w-52 truncate text-xs text-muted-foreground">{bond.issuer}</span>
                      </button>
                    </td>
                    <td className="hidden md:table-cell"><span className="rating-badge">{bond.rating}</span></td>
                    <td className="font-mono">{bond.cleanPrice.toFixed(2)}</td>
                    <td className="font-mono font-semibold">{formatPercent(bond.ytm)}</td>
                    <td className="hidden font-mono lg:table-cell">{bond.modifiedDuration.toFixed(2)}</td>
                    <td className="hidden font-mono sm:table-cell">{formatBp(bond.spreadBp, false)}</td>
                    <td className="hidden font-mono text-xs text-muted-foreground xl:table-cell">{formatDate(bond.maturityDate)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex flex-col items-center px-5 py-16 text-center">
          <Search size={28} className="text-muted-foreground" />
          <h2 className="mt-4 font-semibold">Подходящих выпусков не найдено</h2>
          <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">Измените запрос или сбросьте ограничения по рейтингу, сроку и доходности.</p>
          <button type="button" className="button-primary mt-5" onClick={reset}><RotateCcw size={15} /> Сбросить фильтры</button>
        </div>
      )}
    </section>
  )
}
