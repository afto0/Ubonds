import { useEffect, useState } from 'react'
import { Activity, BarChart3, BriefcaseBusiness, GitCompareArrows, ListFilter, Moon, Pause, Play, Search, Star, Sun } from 'lucide-react'
import { BondDialog } from '@/components/BondDialog'
import { CompareView } from '@/components/CompareView'
import { MarketDashboard } from '@/components/MarketDashboard'
import { PortfolioView } from '@/components/PortfolioView'
import { Screener } from '@/components/Screener'
import { WatchlistView } from '@/components/WatchlistView'
import { bonds, defaultComparison, defaultPortfolio, defaultWatchlist, getChangeBp, treasuryCurve } from '@/data/market'
import { useLocalStorage } from '@/hooks/useLocalStorage'
import { useMarketData } from '@/hooks/useMarketData'
import { formatBp, formatPercent } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Bond, Period, PortfolioPosition, TreasuryPoint, View } from '@/types/bond'

const navigation: Array<{ id: View; label: string; icon: typeof BarChart3 }> = [
  { id: 'market', label: 'Рынок', icon: BarChart3 },
  { id: 'screener', label: 'Скринер', icon: ListFilter },
  { id: 'compare', label: 'Сравнение', icon: GitCompareArrows },
  { id: 'portfolio', label: 'Портфель', icon: BriefcaseBusiness },
  { id: 'watchlist', label: 'Наблюдение', icon: Star },
]

export default function App() {
  const [view, setView] = useState<View>('market')
  const [period, setPeriod] = useState<Period>('1D')
  const [selectedMaturity, setSelectedMaturity] = useState('10Y')
  const [selectedBond, setSelectedBond] = useState<Bond | null>(null)
  const [selectedEtf, setSelectedEtf] = useState('TLT')
  const [watchlistIds, setWatchlistIds] = useLocalStorage<string[]>('bondscope-watchlist', defaultWatchlist)
  const [comparisonIds, setComparisonIds] = useLocalStorage<string[]>('bondscope-comparison', defaultComparison)
  const [portfolioPositions, setPortfolioPositions] = useLocalStorage<PortfolioPosition[]>('bondscope-portfolio', defaultPortfolio)
  const [theme, setTheme] = useLocalStorage<'dark' | 'light'>('bondscope-theme', 'dark')
  const [tapePaused, setTapePaused] = useState(false)
  const [globalQuery, setGlobalQuery] = useState('')
  const [screenerQuery, setScreenerQuery] = useState('')
  const market = useMarketData()

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    document.documentElement.style.colorScheme = theme
  }, [theme])

  const toggleWatchlist = (id: string) => {
    setWatchlistIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  }

  const updatePortfolioQuantity = (bondId: string, quantity: number) => {
    if (!Number.isFinite(quantity)) return
    const normalized = Math.min(1000000, Math.max(1, Math.round(quantity)))
    setPortfolioPositions((current) => current.map((position) => position.bondId === bondId ? { ...position, quantity: normalized } : position))
  }

  const removePortfolioPosition = (bondId: string) => {
    setPortfolioPositions((current) => current.filter((position) => position.bondId !== bondId))
  }

  const portfolioAction = (bondId: string) => {
    if (portfolioPositions.some((position) => position.bondId === bondId)) {
      setSelectedBond(null)
      setView('portfolio')
      return
    }
    setPortfolioPositions((current) => [...current, { bondId, quantity: 100 }])
  }

  const comparisonAction = (bondId: string) => {
    if (comparisonIds.includes(bondId)) {
      setSelectedBond(null)
      setView('compare')
      return
    }
    if (comparisonIds.length >= 4) return
    setComparisonIds((current) => [...current, bondId])
  }

  const openScreener = (query = '') => {
    setScreenerQuery(query)
    setGlobalQuery(query)
    setView('screener')
  }

  const submitGlobalSearch = (event: React.FormEvent) => {
    event.preventDefault()
    openScreener(globalQuery.trim())
  }

  const selectMaturity = (maturity: string) => {
    setSelectedMaturity(maturity)
    if (view !== 'market') setView('market')
  }

  const selectEtf = (symbol: string, scroll = false) => {
    setSelectedEtf(symbol)
    setView('market')
    if (scroll) {
      window.requestAnimationFrame(() => document.getElementById('bond-etf-panel')?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'center',
      }))
    }
  }

  const curve = market.curve.data?.data.points ?? treasuryCurve
  const keyRates = ['2Y', '10Y', '30Y']
    .map((maturity) => curve.find((point) => point.maturity === maturity))
    .filter((point): point is TreasuryPoint => Boolean(point))
  const etfTape = market.etfs.data?.data ?? []
  const isConnecting = market.curve.loading || market.etfs.loading
  const feedLabel = isConnecting && !market.curve.data && !market.etfs.data
    ? 'CONNECTING TO MARKET DATA'
    : market.curve.data && market.etfs.data
      ? 'OFFICIAL + MARKET-DELAYED'
      : market.curve.data
        ? 'OFFICIAL · ETF UNAVAILABLE'
        : market.etfs.data
          ? 'CURVE DEMO · ETF DELAYED'
          : 'DEMO FALLBACK'

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <a href="#main-content" className="skip-link">Перейти к содержимому</a>
      <header className="app-header">
        <div className="header-main">
          <button type="button" className="brand" onClick={() => setView('market')} aria-label="Ubonds — на главную">
            <span className="brand-mark"><Activity size={20} strokeWidth={2.2} /></span>
            <span>
              <strong><span className="text-primary">U</span>bonds</strong>
              <small>FIXED INCOME TERMINAL</small>
            </span>
          </button>

          <form className="global-search" onSubmit={submitGlobalSearch} role="search">
            <Search size={16} className="pointer-events-none absolute left-3 text-muted-foreground" />
            <input value={globalQuery} onChange={(event) => setGlobalQuery(event.target.value)} placeholder="Эмитент, ticker, CUSIP или ISIN" aria-label="Поиск облигаций" />
            <button type="submit">Найти</button>
          </form>

          <div className="header-actions">
            <span className="feed-status" aria-live="polite" title={market.curve.data ? `Официальная кривая на ${market.curve.data.data.asOf}` : 'Режим рыночных данных'}>
              <span className={cn('status-dot', !isConnecting && !market.curve.data && !market.etfs.data && 'status-dot-warning')} /> {feedLabel}
            </span>
            <button type="button" className="icon-button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}>
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </div>

        <div className="key-rate-grid">
          {keyRates.map((point) => {
            const change = getChangeBp(point, period)
            return (
              <button type="button" key={point.maturity} className={cn('key-rate', selectedMaturity === point.maturity && view === 'market' && 'key-rate-active')} onClick={() => selectMaturity(point.maturity)} aria-pressed={selectedMaturity === point.maturity && view === 'market'}>
                <span>US {point.maturity}</span>
                <strong>{formatPercent(point.yield)}</strong>
                <small className={change > 0 ? 'number-negative' : change < 0 ? 'number-positive' : ''}>{formatBp(change)} <span className="text-muted-foreground">/ {period}</span></small>
              </button>
            )
          })}
        </div>

        <div className="ticker-bar">
          <div className="ticker-viewport">
            <div className={cn('ticker-track', tapePaused && 'ticker-paused')}>
              {[0, 1].map((group) => (
                <div className="ticker-group" key={group} aria-hidden={group === 1}>
                  {etfTape.length > 0 ? etfTape.map((quote) => (
                    <button type="button" key={`${group}-${quote.symbol}`} className="ticker-item" onClick={() => selectEtf(quote.symbol, true)} tabIndex={group === 1 ? -1 : 0} aria-label={`Показать ETF ${quote.symbol}`}>
                      <strong>{quote.symbol}</strong>
                      <span>{quote.price.toFixed(2)}</span>
                      <small className={quote.changePercent >= 0 ? 'number-positive' : 'number-negative'}>{quote.changePercent > 0 ? '+' : ''}{quote.changePercent.toFixed(2)}%</small>
                    </button>
                  )) : bonds.map((bond) => (
                    <button type="button" key={`${group}-${bond.id}`} className="ticker-item" onClick={() => setSelectedBond(bond)} tabIndex={group === 1 ? -1 : 0}>
                      <strong>{bond.ticker} <span className="text-muted-foreground">DEMO</span></strong>
                      <span>{bond.cleanPrice.toFixed(2)}</span>
                      <small className={bond.priceChange >= 0 ? 'number-positive' : 'number-negative'}>{bond.priceChange > 0 ? '+' : ''}{bond.priceChange.toFixed(2)}</small>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <button type="button" className="tape-control" onClick={() => setTapePaused((paused) => !paused)} aria-label={tapePaused ? 'Запустить ленту' : 'Остановить ленту'}>
            {tapePaused ? <Play size={14} /> : <Pause size={14} />}
            <span className="hidden sm:inline">{tapePaused ? 'Запустить' : 'Пауза'}</span>
          </button>
        </div>

        <nav className="main-nav" aria-label="Основные разделы">
          {navigation.map((item) => {
            const Icon = item.icon
            return (
              <button type="button" key={item.id} className={cn('nav-button', view === item.id && 'nav-button-active')} onClick={() => setView(item.id)} aria-current={view === item.id ? 'page' : undefined}>
                <Icon size={16} />
                {item.label}
                {item.id === 'watchlist' && <span className="nav-count">{watchlistIds.length}</span>}
                {item.id === 'compare' && <span className="nav-count">{comparisonIds.length}</span>}
                {item.id === 'portfolio' && <span className="nav-count">{portfolioPositions.length}</span>}
              </button>
            )
          })}
          <span className="ml-auto hidden items-center gap-2 px-4 text-[10px] text-muted-foreground md:flex">TREASURY: OFFICIAL · ETF: DELAYED · BONDS: SIMULATED</span>
        </nav>
      </header>

      <main id="main-content" className="app-main">
        {view === 'market' && (
          <MarketDashboard
            watchlistIds={watchlistIds}
            onToggleWatchlist={toggleWatchlist}
            onSelectBond={setSelectedBond}
            onOpenScreener={openScreener}
            period={period}
            onPeriodChange={setPeriod}
            selectedMaturity={selectedMaturity}
            onSelectMaturity={setSelectedMaturity}
            selectedEtf={selectedEtf}
            onSelectEtf={selectEtf}
            market={market}
          />
        )}
        {view === 'screener' && <Screener key={screenerQuery} initialQuery={screenerQuery} watchlistIds={watchlistIds} onToggleWatchlist={toggleWatchlist} onSelectBond={setSelectedBond} />}
        {view === 'compare' && <CompareView selectedIds={comparisonIds} onSelectedIdsChange={setComparisonIds} onSelectBond={setSelectedBond} />}
        {view === 'portfolio' && <PortfolioView positions={portfolioPositions} onQuantityChange={updatePortfolioQuantity} onRemove={removePortfolioPosition} onSelectBond={setSelectedBond} onOpenScreener={() => openScreener()} />}
        {view === 'watchlist' && <WatchlistView watchlistIds={watchlistIds} onToggleWatchlist={toggleWatchlist} onSelectBond={setSelectedBond} onOpenScreener={() => openScreener()} />}
      </main>

      <footer className="app-footer">
        <span>Ubonds · Аналитический терминал · Не инвестиционная рекомендация</span>
        <span>Treasury — официальные данные; ETF — задержанные котировки. Индивидуальные выпуски и спреды симулированы.</span>
      </footer>

      <BondDialog
        key={selectedBond?.id ?? 'closed'}
        bond={selectedBond}
        inWatchlist={selectedBond ? watchlistIds.includes(selectedBond.id) : false}
        inComparison={selectedBond ? comparisonIds.includes(selectedBond.id) : false}
        comparisonFull={comparisonIds.length >= 4}
        portfolioQuantity={selectedBond ? portfolioPositions.find((position) => position.bondId === selectedBond.id)?.quantity ?? 0 : 0}
        onToggleWatchlist={toggleWatchlist}
        onPortfolioAction={portfolioAction}
        onCompareAction={comparisonAction}
        onClose={() => setSelectedBond(null)}
      />
    </div>
  )
}
