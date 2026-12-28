import { chromium } from 'playwright-core'
import { bonds, defaultComparison, defaultPortfolio, treasuryCurve } from './src/data/market'
import { approximateStressedPrice, calculateBondMetrics, calculateTotalReturn } from './src/lib/fixedIncome'
import { buildMarketInsight } from './src/lib/marketInsight'
import fs from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const baseUrl = 'https://blbqm3ifp6uxs.kimi.place'
const [curveResponse, etfResponse] = await Promise.all([
  fetch(`${baseUrl}/api/market/treasury-curve?year=${new Date().getUTCFullYear()}`),
  fetch(`${baseUrl}/api/market/etfs?symbols=TLT,IEF,SHY,LQD,HYG,BND`),
])
if (!curveResponse.ok || !etfResponse.ok) throw new Error('Live API is unavailable before browser verification')
const curvePayload = await curveResponse.json()
const etfPayload = await etfResponse.json()
const expectedCurve = curvePayload.data.points
const expectedEtfs = etfPayload.data
const expectedChange = (point, period) => Math.round((point.yield - point.history[period]) * 100)
const signedBp = (value) => `${value > 0 ? '+' : ''}${value} bp`
const demoHistoryChange = (seed, base) => {
  const history = Array.from({ length: 24 }, (_, index) => Number((base + Math.sin(index * 0.62 + seed) * 0.7 + Math.cos(index * 0.21 + seed) * 0.35 - (23 - index) * 0.012).toFixed(2)))
  return ((history.at(-1) - history[0]) / history[0]) * 100
}
const usdDigits = (value, digits = 2) => new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)
const usd = (value) => usdDigits(value)
const portfolioBonds = defaultPortfolio.map((position) => {
  const bond = bonds.find((item) => item.id === position.bondId)
  if (!bond) throw new Error(`Unknown portfolio bond: ${position.bondId}`)
  return {
    bond,
    ticker: bond.ticker,
    quantity: position.quantity,
    price: bond.cleanPrice,
    coupon: bond.coupon,
    credit: bond.type === 'Corporate' || bond.type === 'Agency',
  }
})
const portfolioTotals = (rateShock = 0, spreadShock = 0) => {
  const marketValue = portfolioBonds.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const accruedValue = portfolioBonds.reduce((sum, item) => sum + item.bond.accruedInterest * item.quantity, 0)
  const dirtyValue = portfolioBonds.reduce((sum, item) => sum + item.bond.dirtyPrice * item.quantity, 0)
  const weightedTotalReturn = marketValue > 0 ? portfolioBonds.reduce((sum, item) => {
    const result = calculateTotalReturn(item.bond, item.bond.settlementDate)
    return sum + (result?.totalReturnPercent ?? 0) * item.price * item.quantity
  }, 0) / marketValue : 0
  const stressedValue = portfolioBonds.reduce((sum, item) => {
    const shock = rateShock + (item.credit ? spreadShock : 0)
    return sum + approximateStressedPrice(item.price, item.bond.modifiedDuration, item.bond.convexity, shock) * item.quantity
  }, 0)
  return { marketValue, accruedValue, dirtyValue, weightedTotalReturn, stressedValue, pnl: stressedValue - marketValue }
}

const outputDir = fileURLToPath(new URL('./verification/', import.meta.url))
await fs.mkdir(outputDir, { recursive: true })
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true })
const checks = []
const check = (name, condition, detail = '') => {
  checks.push({ name, passed: Boolean(condition), detail })
  if (!condition) throw new Error(`Check failed: ${name} ${detail}`)
}

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1050 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  const consoleErrors = []
  const pageErrors = []
  const notFound = []
  const failedRequests = []
  const apiResponses = []
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()) })
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('response', (response) => {
    if (response.status() === 404) notFound.push(response.url())
    if (response.url().startsWith(baseUrl)) apiResponses.push({ url: response.url(), status: response.status() })
  })
  page.on('requestfailed', (request) => failedRequests.push(`${request.url()} ${request.failure()?.errorText}`))

  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' })
  await page.getByText('OFFICIAL + MARKET-DELAYED', { exact: true }).waitFor()
  check('Заголовок приложения', (await page.title()) === 'Ubonds')
  check('Оба live-источника загружены', apiResponses.some((item) => item.url.includes('treasury-curve') && item.status === 200) && apiResponses.some((item) => item.url.includes('/etfs') && item.status === 200), JSON.stringify(apiResponses))
  check('Официальная кривая отображается', await page.getByText('OFFICIAL', { exact: true }).isVisible())
  check('Официальная дата отображается', (await page.locator('.curve-source').innerText()).includes(curvePayload.data.asOf.split('-').reverse().join('.')) || (await page.locator('.curve-source').innerText()).includes('24 дек.'))

  const tenYear = expectedCurve.find((point) => point.maturity === '10Y')
  const twoYear = expectedCurve.find((point) => point.maturity === '2Y')
  const thirtyYear = expectedCurve.find((point) => point.maturity === '30Y')
  const keyRates = await page.locator('.key-rate strong').allInnerTexts()
  check('Верхние ставки соответствуют API', JSON.stringify(keyRates) === JSON.stringify([twoYear, tenYear, thirtyYear].map((point) => `${point.yield.toFixed(2)}%`)), JSON.stringify(keyRates))
  check('Кривая содержит 11 сроков', (await page.locator('.curve-table thead th').count()) === 12)
  const slope = Math.round((tenYear.yield - twoYear.yield) * 100)
  check('Наклон рассчитан из live-ответа', (await page.locator('.metric-strip').first().innerText()).includes(signedBp(slope)))

  await page.getByRole('button', { name: '1W', exact: true }).click()
  check('Период 1W пересчитывает US 10Y по API', (await page.locator('.key-rate').nth(1).innerText()).includes(signedBp(expectedChange(tenYear, '1W'))))
  await page.getByRole('button', { name: '1D', exact: true }).click()

  check('Отображаются шесть ETF', (await page.locator('.etf-row').count()) === expectedEtfs.length && expectedEtfs.length === 6)
  const tlt = expectedEtfs.find((quote) => quote.symbol === 'TLT')
  check('Цена TLT соответствует API', (await page.locator('.etf-row').first().innerText()).includes(tlt.price.toFixed(2)))
  await page.locator('.etf-row').filter({ hasText: /^LQD/ }).click()
  check('Выбор ETF меняет график', await page.getByText('LQD · 3 месяца', { exact: true }).isVisible())
  check('ETF помечен задержанным', (await page.locator('#bond-etf-panel').innerText()).includes('Задержанные котировки, не real-time'))
  await page.screenshot({ path: `${outputDir}desktop-dark.png`, fullPage: true })

  await page.getByRole('button', { name: 'Остановить ленту' }).click()
  check('Пауза ленты', await page.getByRole('button', { name: 'Запустить ленту' }).isVisible())
  await page.getByRole('button', { name: 'Показать ETF IEF', exact: true }).click()
  check('Live-лента выбирает ETF', await page.getByText('IEF · 3 месяца', { exact: true }).isVisible())
  await page.getByRole('button', { name: 'Запустить ленту' }).click()

  const ief = expectedEtfs.find((quote) => quote.symbol === 'IEF')
  const initialInsight = buildMarketInsight({ points: expectedCurve, curveAsOf: curvePayload.data.asOf, period: '1D', etf: ief })
  const initialBrief = await page.locator('#market-insight-text').innerText()
  check('Сноска рассчитана по live-кривой и выбранному ETF', initialBrief === initialInsight.summary, initialBrief)
  check('Сноска содержит фактические изменения без вымышленной причины', initialBrief.includes('US 10Y') && initialBrief.includes('IEF') && initialBrief.includes('не доказыва'), initialBrief)

  await page.getByRole('tab', { name: 'Прогноз', exact: true }).click()
  check('Вкладка прогноза открывается', await page.locator('#market-forecast').isVisible())
  check('Прогноз US 10Y совпадает с расчётным ядром', (await page.locator('#forecast-us10-target').innerText()) === `${initialInsight.forecast.tenYear.target.toFixed(2)}%`)
  check('Коридор US 10Y совпадает с расчётным ядром', (await page.locator('#forecast-us10-range').innerText()) === `${initialInsight.forecast.tenYear.lower.toFixed(2)}% — ${initialInsight.forecast.tenYear.upper.toFixed(2)}%`)
  check('Прогноз выбранного ETF совпадает с расчётным ядром', (await page.locator('#forecast-etf-symbol').innerText()) === 'IEF' && (await page.locator('#forecast-etf-target').innerText()) === `$${initialInsight.forecast.etf.target.toFixed(2)}`)
  check('Коридор ETF совпадает с расчётным ядром', (await page.locator('#forecast-etf-range').innerText()) === `$${initialInsight.forecast.etf.lower.toFixed(2)} — $${initialInsight.forecast.etf.upper.toFixed(2)}`)
  const forecastText = await page.locator('#market-forecast').innerText()
  check('Прогноз раскрывает предпосылки и условие пересчёта', forecastText.toLowerCase().includes('предпосылки') && forecastText.includes('Условие пересчёта') && forecastText.includes('±2 б.п.'), forecastText)
  check('Прогноз явно отделён от LLM и инвестиционных рекомендаций', (await page.locator('[role="tabpanel"]').innerText()).includes('не LLM и не инвестиционная рекомендация'))
  check('Прогноз не использует симулированные individual bonds', !/AAPL|MSFT|JPM|Ford Motor/.test(forecastText), forecastText)
  await page.locator('#market-forecast').screenshot({ path: `${outputDir}forecast-desktop-dark.png` })

  const tltInsight = buildMarketInsight({ points: expectedCurve, curveAsOf: curvePayload.data.asOf, period: '1D', etf: tlt })
  await page.locator('.etf-row').filter({ hasText: /^TLT/ }).click()
  check('Смена ETF обновляет прогноз', (await page.locator('#forecast-etf-symbol').innerText()) === 'TLT' && (await page.locator('#forecast-etf-target').innerText()) === `$${tltInsight.forecast.etf.target.toFixed(2)}`)
  await page.getByRole('button', { name: '1W', exact: true }).click()
  await page.getByRole('tab', { name: 'Обзор', exact: true }).click()
  const weeklyInsight = buildMarketInsight({ points: expectedCurve, curveAsOf: curvePayload.data.asOf, period: '1W', etf: tlt })
  check('Смена периода обновляет сноску', (await page.locator('#market-insight-text').innerText()) === weeklyInsight.summary)
  await page.getByRole('button', { name: '1D', exact: true }).click()
  const liveBrief = await page.locator('#market-insight-text').innerText()
  await page.getByRole('button', { name: 'Другой вариант' }).click()
  check('Обновление аналитического обзора', (await page.locator('#market-insight-text').innerText()) !== liveBrief)
  await page.getByRole('tab', { name: 'Риски' }).click()
  const riskText = await page.locator('[role="tabpanel"]').innerText()
  check('Вкладка рисков без вымышленных котировок', /Процентный риск|Для callable/.test(riskText), riskText)

  await page.getByRole('button', { name: /AAPL 101\.24 Apple/ }).click()
  check('Карточка AAPL открылась', await page.getByRole('dialog').isVisible())
  check('Демо-статус выпуска виден', (await page.getByRole('dialog').innerText()).includes('SIMULATED'))
  check('Параметры выпуска отображаются', await page.getByText('037833EX42', { exact: true }).isVisible())
  const aapl = bonds.find((bond) => bond.id === 'aapl31')
  if (!aapl) throw new Error('AAPL demo bond is missing')
  check('YTM карточки рассчитана по денежным потокам', (await page.locator('#bond-ytm').innerText()) === `${aapl.ytm.toFixed(2)}%`)
  check('YTW использует явный fixed-call сценарий', (await page.locator('#bond-ytw').innerText()) === `${aapl.ytw?.toFixed(2)}%`)
  check('НКД соответствует 30/360 US', (await page.locator('#bond-accrued').innerText()) === usdDigits(aapl.accruedInterest, 4))
  check('Dirty price равна clean price плюс НКД', (await page.locator('#bond-dirty').innerText()) === usdDigits(aapl.cleanPrice + aapl.accruedInterest, 4))
  check('Карточка использует полный график купонов', (await page.getByRole('dialog').innerText()).includes(`из ${aapl.cashFlows.length} потоков`))
  const initialReturn = calculateTotalReturn(aapl, aapl.settlementDate, 1, Number(aapl.ytm.toFixed(2)), aapl.ytm)
  check('Полная доходность карточки рассчитана', initialReturn !== null && (await page.locator('#total-return-value').innerText()) === `${initialReturn.totalReturnPercent.toFixed(2)}%`)
  await page.waitForTimeout(250)
  await page.screenshot({ path: `${outputDir}bond-dialog.png`, fullPage: false })
  await page.setViewportSize({ width: 375, height: 812 })
  const dialogMobile = await page.locator('.terminal-dialog').evaluate((element) => ({ scrollWidth: element.scrollWidth, clientWidth: element.clientWidth }))
  check('Карточка не имеет горизонтальной прокрутки на 375 px', dialogMobile.scrollWidth <= dialogMobile.clientWidth + 1, JSON.stringify(dialogMobile))
  await page.screenshot({ path: `${outputDir}bond-dialog-mobile.png`, fullPage: false })
  await page.setViewportSize({ width: 1440, height: 1050 })
  await page.locator('#reinvestment-yield').fill('7')
  const changedReturn = calculateTotalReturn(aapl, aapl.settlementDate, 1, 7, aapl.ytm)
  check('Ставка реинвестирования пересчитывает доход', changedReturn !== null && (await page.locator('#reinvestment-income').innerText()) === usdDigits(changedReturn.reinvestmentIncome, 3))
  check('Ставка реинвестирования пересчитывает полную доходность', changedReturn !== null && (await page.locator('#total-return-value').innerText()) === `${changedReturn.totalReturnPercent.toFixed(2)}%`)
  await page.locator('#settlement-date').fill('2027-01-15')
  const changedSettlement = calculateBondMetrics(aapl, '2027-01-15')
  check('Дата расчёта пересчитывает НКД', (await page.locator('#bond-accrued').innerText()) === usdDigits(changedSettlement.accruedInterest, 4))
  check('Дата расчёта пересчитывает YTM', (await page.locator('#bond-ytm').innerText()) === `${changedSettlement.ytm?.toFixed(2)}%`)
  check('Расчёт не содержит NaN', !(await page.getByRole('dialog').innerText()).includes('NaN'))
  await page.locator('.terminal-dialog').evaluate((element) => { element.scrollTop = element.scrollHeight })
  await page.waitForTimeout(150)
  await page.screenshot({ path: `${outputDir}bond-dialog-return.png`, fullPage: false })
  await page.keyboard.press('Escape')
  check('Карточка закрывается Escape', (await page.getByRole('dialog').count()) === 0)

  await page.getByRole('button', { name: /Технологии 72/ }).click()
  check('Секторная карта открывает скринер', await page.getByRole('heading', { name: 'Скринер облигаций' }).isVisible())
  check('Фильтр сектора передан', (await page.locator('.screener-table tbody tr').count()) === 2)
  const screenerSearch = page.getByPlaceholder('Эмитент, ticker, CUSIP', { exact: true })
  await screenerSearch.fill('MSFT')
  check('Поиск оставляет один выпуск', (await page.locator('.screener-table tbody tr').count()) === 1)
  await page.getByRole('button', { name: 'Добавить MSFT в наблюдение' }).click()
  check('Счётчик наблюдения увеличился', (await page.getByRole('button', { name: /Наблюдение 5/ }).locator('.nav-count').innerText()) === '5')
  await screenerSearch.fill('не существует')
  check('Пустое состояние скринера', await page.getByText('Подходящих выпусков не найдено').isVisible())
  await page.getByRole('button', { name: 'Сбросить фильтры' }).click()
  check('Сброс восстанавливает результаты', (await page.locator('.screener-table tbody tr').count()) === 12)
  await page.getByRole('button', { name: /YTM/ }).click()
  const lowestYtmBond = bonds.reduce((lowest, bond) => bond.ytm < lowest.ytm ? bond : lowest)
  check('Сортировка YTM по возрастанию', (await page.locator('.screener-table tbody tr').first().innerText()).includes(lowestYtmBond.ticker))

  await page.getByRole('button', { name: /Наблюдение 5/ }).click()
  check('MSFT в списке наблюдения', await page.getByText(/MSFT · 3\.950%/).isVisible())
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /Наблюдение 5/ }).click()
  check('Watchlist сохраняется после перезагрузки', await page.getByText(/MSFT · 3\.950%/).isVisible())

  await page.getByRole('button', { name: /Сравнение 3/ }).click()
  check('Раздел сравнения открывается', await page.getByRole('heading', { name: 'Сравнение выпусков' }).isVisible())
  check('Сравнение содержит три исходных выпуска', (await page.locator('.comparison-table tbody tr').count()) === 3)
  for (const id of defaultComparison) {
    const bond = bonds.find((item) => item.id === id)
    const result = bond ? calculateTotalReturn(bond, bond.settlementDate) : null
    const row = page.locator('.comparison-table tbody tr').filter({ hasText: bond?.ticker })
    check(`Сравнение показывает полную доходность ${bond?.ticker}`, result !== null && (await row.locator('.comparison-total-return').innerText()) === `${result.totalReturnPercent.toFixed(2)}%`)
  }
  check('Общий график содержит три серии', (await page.locator('#comparison-chart .recharts-line-curve').count()) === 3)
  const expectedUs10Change = demoHistoryChange(2, 99.12)
  const us10ChangeText = await page.locator('.comparison-table tbody tr').filter({ hasText: 'US 10Y' }).locator('.comparison-change').innerText()
  check('Изменение цены рассчитано по демо-истории', us10ChangeText === `${expectedUs10Change > 0 ? '+' : ''}${expectedUs10Change.toFixed(2)}%`, us10ChangeText)
  check('Начальный режим графика — база 100', (await page.locator('#comparison-chart').getAttribute('data-mode')) === 'indexed')
  const indexedPath = await page.locator('#comparison-chart .recharts-line-curve').first().getAttribute('d')
  await page.getByRole('button', { name: 'Чистая цена', exact: true }).click()
  check('Переключение режима перестраивает график', (await page.locator('#comparison-chart').getAttribute('data-mode')) === 'price' && (await page.locator('#comparison-chart .recharts-line-curve').first().getAttribute('d')) !== indexedPath)
  await page.getByRole('button', { name: 'База 100', exact: true }).click()

  await page.getByLabel('Выпуск для сравнения').selectOption('msft35')
  await page.getByRole('button', { name: 'Добавить', exact: true }).click()
  check('Четвёртый выпуск добавлен на график', (await page.locator('.comparison-table tbody tr').count()) === 4 && (await page.locator('#comparison-chart .recharts-line-curve').count()) === 4)
  check('Лимит четырёх выпусков блокирует добавление', await page.getByRole('button', { name: 'Добавить', exact: true }).isDisabled() && await page.getByText('Достигнут лимит: 4 выпуска. Удалите один, чтобы добавить другой.', { exact: true }).isVisible())
  await page.locator('.comparison-table .bond-identity').filter({ hasText: 'AAPL' }).click()
  check('Карточка выбранного выпуска ведёт в сравнение', await page.getByRole('button', { name: 'Открыть сравнение', exact: true }).isVisible())
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Удалить MSFT из сравнения' }).click()
  check('Удаление выпуска из сравнения работает', (await page.locator('.comparison-table tbody tr').count()) === 3)

  await page.getByRole('button', { name: 'Скринер', exact: true }).click()
  await page.getByPlaceholder('Эмитент, ticker, CUSIP', { exact: true }).fill('MSFT')
  await page.locator('.bond-identity').filter({ hasText: 'MSFT' }).click()
  check('Без fixed call schedule YTW не подменяется YTM', (await page.locator('#bond-ytw').innerText()) === '—')
  await page.getByRole('button', { name: 'Добавить к сравнению', exact: true }).click()
  check('Карточка подтверждает добавление к сравнению', await page.getByRole('button', { name: 'Открыть сравнение', exact: true }).isVisible())
  await page.getByRole('button', { name: 'Открыть сравнение', exact: true }).click()
  check('Переход из карточки открывает обновлённое сравнение', (await page.locator('.comparison-table tbody tr').count()) === 4 && (await page.locator('.comparison-table').innerText()).includes('MSFT'))
  const storedComparison = await page.evaluate(() => JSON.parse(window.localStorage.getItem('bondscope-comparison') || '[]'))
  check('Набор сравнения записан в localStorage', JSON.stringify(storedComparison) === JSON.stringify(['ust10', 'aapl31', 'jpm34', 'msft35']), JSON.stringify(storedComparison))
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /Сравнение 4/ }).click()
  check('Набор сравнения сохраняется после перезагрузки', (await page.locator('.comparison-table tbody tr').count()) === 4 && (await page.locator('.comparison-table').innerText()).includes('MSFT'))
  await page.screenshot({ path: `${outputDir}comparison-desktop.png`, fullPage: true })

  for (const ticker of ['US 10Y', 'AAPL', 'JPM', 'MSFT']) await page.getByRole('button', { name: `Удалить ${ticker} из сравнения` }).click()
  check('Пустое сравнение имеет понятное состояние', await page.getByText('Нет выпусков для сравнения', { exact: true }).isVisible())
  check('Пустое сравнение не строит фиктивный график', (await page.locator('#comparison-chart').count()) === 0)
  await page.getByRole('button', { name: 'Восстановить набор', exact: true }).click()
  check('Восстановление возвращает исходные три выпуска', (await page.locator('.comparison-table tbody tr').count()) === 3)

  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 1050 })
    await page.waitForTimeout(200)
    if (width === 375) await page.screenshot({ path: `${outputDir}comparison-mobile.png`, fullPage: true })
    const comparisonViewport = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }))
    check(`Сравнение не имеет горизонтальной прокрутки на ${width} px`, comparisonViewport.scrollWidth <= comparisonViewport.innerWidth, JSON.stringify(comparisonViewport))
  }

  await page.getByRole('button', { name: /Портфель 4/ }).click()
  check('Раздел портфеля открывается', await page.getByRole('heading', { name: 'Портфель облигаций' }).isVisible())
  check('Портфель содержит четыре позиции', (await page.locator('.portfolio-table tbody tr').count()) === 4)
  const initialPortfolio = portfolioTotals()
  check('Рыночная стоимость портфеля рассчитана', (await page.locator('#portfolio-value').innerText()) === usd(initialPortfolio.marketValue), await page.locator('#portfolio-value').innerText())
  check('НКД портфеля рассчитан', (await page.locator('#portfolio-accrued').innerText()) === usd(initialPortfolio.accruedValue))
  check('Dirty стоимость портфеля рассчитана', (await page.locator('#portfolio-dirty').innerText()) === usd(initialPortfolio.dirtyValue))
  check('Полная доходность портфеля рассчитана', (await page.locator('#portfolio-total-return').innerText()) === `${initialPortfolio.weightedTotalReturn.toFixed(2)}%`)
  check('Портфель показывает convexity', Number.isFinite(Number((await page.locator('#portfolio-convexity').innerText()).replace(',', '.'))))
  const annualCoupon = portfolioBonds.reduce((sum, bond) => sum + bond.coupon * bond.quantity, 0)
  check('Годовой купон рассчитан', (await page.locator('.portfolio-metric').filter({ hasText: 'Годовой купон' }).innerText()).includes(usd(annualCoupon)))
  check('Календарь содержит двенадцать месяцев', (await page.locator('.recharts-xAxis .recharts-cartesian-axis-tick').count()) === 12)
  check('Ближайший платёж рассчитан по количеству', (await page.locator('.upcoming-flow-row').first().innerText()).includes('F · Купон') && (await page.locator('.upcoming-flow-row').first().innerText()).includes(usd(122)))

  await page.getByRole('spinbutton', { name: 'Количество US 10Y' }).fill('100')
  portfolioBonds[0].quantity = 100
  check('Изменение количества пересчитывает стоимость', (await page.locator('#portfolio-value').innerText()) === usd(portfolioTotals().marketValue))

  await page.getByRole('button', { name: 'Ставки +100', exact: true }).click()
  const rateStress = portfolioTotals(100, 0)
  check('Сценарий +100 bp рассчитывает новую стоимость', (await page.locator('#stressed-value').innerText()) === usd(rateStress.stressedValue), await page.locator('#stressed-value').innerText())
  check('Сценарий +100 bp рассчитывает отрицательный P&L', (await page.locator('#stress-pnl').innerText()).includes(usd(rateStress.pnl)) && rateStress.pnl < 0)
  check('Стресс-тест раскрывает формулу с convexity', (await page.locator('#stress-title').locator('xpath=ancestor::section').innerText()).includes('convexity × Δy²'))
  await page.getByRole('button', { name: 'Risk-off', exact: true }).click()
  const riskOff = portfolioTotals(50, 150)
  check('Risk-off учитывает отдельный кредитный шок', (await page.locator('#stressed-value').innerText()) === usd(riskOff.stressedValue) && riskOff.stressedValue < rateStress.stressedValue)
  await page.getByRole('button', { name: 'Сбросить стресс-сценарий' }).click()
  check('Сброс сценария возвращает нулевой P&L', (await page.locator('#stress-pnl').innerText()).includes(usd(0)))
  await page.getByRole('slider', { name: 'Сдвиг ставок в базисных пунктах' }).focus()
  await page.keyboard.press('End')
  check('Пользовательский сдвиг ставок работает с клавиатуры', (await page.locator('.scenario-field').first().innerText()).includes('+300 bp'))
  await page.getByRole('button', { name: 'Сбросить стресс-сценарий' }).click()

  await page.getByRole('button', { name: 'Добавить выпуск', exact: true }).click()
  await page.getByPlaceholder('Эмитент, ticker, CUSIP', { exact: true }).fill('MSFT')
  await page.locator('.bond-identity').filter({ hasText: 'MSFT' }).click()
  await page.getByRole('button', { name: 'Добавить в портфель', exact: true }).click()
  check('Карточка подтверждает добавление в портфель', await page.getByRole('button', { name: 'В портфеле · 100 шт.', exact: true }).isVisible())
  await page.getByRole('button', { name: 'В портфеле · 100 шт.', exact: true }).click()
  check('Новый выпуск появляется в портфеле', (await page.locator('.portfolio-table tbody tr').count()) === 5 && (await page.locator('.portfolio-table').innerText()).includes('MSFT'))
  await page.getByRole('button', { name: 'Удалить MSFT из портфеля' }).click()
  check('Удаление позиции работает', (await page.locator('.portfolio-table tbody tr').count()) === 4)
  await page.screenshot({ path: `${outputDir}portfolio-desktop.png`, fullPage: true })

  await page.reload({ waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /Портфель 4/ }).click()
  check('Количество позиции сохраняется после перезагрузки', (await page.getByRole('spinbutton', { name: 'Количество US 10Y' }).inputValue()) === '100')
  await page.setViewportSize({ width: 375, height: 812 })
  await page.waitForTimeout(200)
  await page.screenshot({ path: `${outputDir}portfolio-mobile.png`, fullPage: true })
  const portfolioMobile = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }))
  check('Портфель не имеет горизонтальной прокрутки на 375 px', portfolioMobile.scrollWidth <= portfolioMobile.innerWidth, JSON.stringify(portfolioMobile))
  for (const width of [768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 1050 })
    const portfolioViewport = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }))
    check(`Портфель не имеет горизонтальной прокрутки на ${width} px`, portfolioViewport.scrollWidth <= portfolioViewport.innerWidth, JSON.stringify(portfolioViewport))
  }

  await page.getByRole('button', { name: 'Включить светлую тему', exact: true }).click()
  check('Светлая тема применяется', !(await page.locator('html').getAttribute('class'))?.includes('dark'))
  await page.waitForTimeout(250)
  await page.screenshot({ path: `${outputDir}portfolio-light.png`, fullPage: true })
  await page.getByRole('button', { name: /Сравнение 3/ }).click()
  await page.locator('#comparison-chart .recharts-line-curve').first().waitFor()
  check('Сравнение отображается в светлой теме', await page.getByRole('heading', { name: 'Сравнение выпусков' }).isVisible() && (await page.locator('#comparison-chart .recharts-line-curve').count()) === 3)
  await page.screenshot({ path: `${outputDir}comparison-light.png`, fullPage: true })
  await page.locator('.comparison-table .bond-identity').filter({ hasText: 'AAPL' }).click()
  check('Карточка отображается в светлой теме', await page.getByRole('dialog').isVisible())
  await page.waitForTimeout(250)
  await page.screenshot({ path: `${outputDir}bond-dialog-light.png`, fullPage: false })
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Рынок', exact: true }).click()
  await page.getByRole('tab', { name: 'Прогноз', exact: true }).click()
  check('Прогноз отображается в светлой теме', await page.locator('#market-forecast').isVisible())
  await page.waitForTimeout(250)
  await page.locator('#market-forecast').screenshot({ path: `${outputDir}forecast-desktop-light.png` })
  await page.screenshot({ path: `${outputDir}desktop-light.png`, fullPage: true })
  await page.getByRole('button', { name: 'Включить тёмную тему' }).click()

  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 })
    await page.waitForTimeout(150)
    if (width === 375) {
      await page.screenshot({ path: `${outputDir}mobile-dark.png`, fullPage: true })
      await page.locator('#market-forecast').screenshot({ path: `${outputDir}forecast-mobile-dark.png` })
    }
    const dimensions = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }))
    check(`Нет горизонтальной прокрутки на ${width} px`, dimensions.scrollWidth <= dimensions.innerWidth, JSON.stringify(dimensions))
  }

  const performance = await page.evaluate(() => {
    const resources = window.performance.getEntriesByType('resource')
    return {
      resourceCount: resources.length,
      encodedBytes: resources.reduce((sum, entry) => sum + (entry.encodedBodySize || 0), 0),
      domContentLoadedMs: Math.round(window.performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd || 0),
    }
  })
  check('Нет console errors в live-сценарии', consoleErrors.length === 0, consoleErrors.join('\n'))
  check('Нет page errors в live-сценарии', pageErrors.length === 0, pageErrors.join('\n'))
  check('Нет 404 в live-сценарии', notFound.length === 0, notFound.join('\n'))
  check('Нет failed requests в live-сценарии', failedRequests.length === 0, failedRequests.join('\n'))

  const emptyContext = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  await emptyContext.addInitScript(() => window.localStorage.setItem('bondscope-portfolio', '[]'))
  const emptyPage = await emptyContext.newPage()
  const emptyPageErrors = []
  emptyPage.on('pageerror', (error) => emptyPageErrors.push(error.message))
  await emptyPage.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' })
  await emptyPage.getByRole('button', { name: /Портфель 0/ }).click()
  check('Пустой портфель имеет понятное состояние', await emptyPage.getByText('Портфель пока пуст', { exact: true }).isVisible())
  check('Пустой портфель не строит фиктивный график', await emptyPage.getByText('Добавьте позиции, чтобы построить календарь платежей.', { exact: true }).isVisible())
  await emptyPage.getByRole('button', { name: 'Открыть скринер', exact: true }).click()
  check('Пустой портфель ведёт в скринер', await emptyPage.getByRole('heading', { name: 'Скринер облигаций' }).isVisible())
  check('Нет page errors в пустом портфеле', emptyPageErrors.length === 0, emptyPageErrors.join('\n'))

  const fallbackContext = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const fallback = await fallbackContext.newPage()
  const fallbackPageErrors = []
  fallback.on('pageerror', (error) => fallbackPageErrors.push(error.message))
  await fallback.route(`${baseUrl}/api/market/**`, (route) => route.fulfill({
    status: 502,
    contentType: 'application/json',
    headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({ error: { code: 'UPSTREAM_UNAVAILABLE', message: 'Test upstream outage' } }),
  }))
  await fallback.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' })
  await fallback.getByText('DEMO FALLBACK', { exact: true }).first().waitFor()
  check('Сбой API явно включает DEMO FALLBACK', await fallback.getByText('DEMO FALLBACK', { exact: true }).first().isVisible())
  check('Ошибка ETF не подменяется демо-ценами', await fallback.getByText('Котировки ETF недоступны', { exact: true }).isVisible() && (await fallback.locator('.etf-row').count()) === 0)
  check('Демо-кривая остаётся доступной при сбое', (await fallback.locator('.curve-table thead th').count()) === 12)
  await fallback.getByRole('tab', { name: 'Прогноз', exact: true }).click()
  check('Сбой ETF отключает ценовой прогноз без демо-подстановки', await fallback.locator('#forecast-etf-unavailable').isVisible() && (await fallback.locator('#forecast-etf-target').count()) === 0)
  const fallbackInsight = buildMarketInsight({ points: treasuryCurve, curveAsOf: null, period: '1D', etf: null })
  check('Fallback-прогноз US 10Y явно использует демо-кривую', (await fallback.locator('#forecast-us10-target').innerText()) === `${fallbackInsight.forecast.tenYear.target.toFixed(2)}%` && (await fallback.locator('#market-forecast').innerText()).includes('DEMO FALLBACK'))
  check('Прогноз не содержит NaN или Infinity', !/NaN|Infinity/.test(await fallback.locator('[role="tabpanel"]').innerText()))
  await fallback.screenshot({ path: `${outputDir}fallback.png`, fullPage: true })
  await fallback.unroute(`${baseUrl}/api/market/**`)
  await fallback.getByRole('button', { name: 'Повторить загрузку' }).click()
  await fallback.getByText('OFFICIAL + MARKET-DELAYED', { exact: true }).waitFor()
  check('Повторный запрос восстанавливает live-режим', (await fallback.locator('.etf-row').count()) === 6)
  check('Нет page errors в fallback-сценарии', fallbackPageErrors.length === 0, fallbackPageErrors.join('\n'))

  const result = { checks, consoleErrors, pageErrors, notFound, failedRequests, apiResponses, performance }
  await fs.writeFile(`${outputDir}results.json`, JSON.stringify(result, null, 2))
  console.log(JSON.stringify(result, null, 2))
} finally {
  await browser.close()
}
