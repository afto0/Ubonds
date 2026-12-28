const baseUrl = process.argv[2]?.replace(/\/$/, '')
if (!baseUrl) {
  console.error('Usage: node verify-deployed.mjs <deployed-backend-url>')
  process.exit(2)
}

const results = []
const assert = (condition, message) => {
  if (!condition) throw new Error(message)
}
const check = (name, condition, detail = '') => {
  results.push({ name, passed: Boolean(condition), detail })
  assert(condition, `${name}: ${detail}`)
}

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { Origin: 'http://localhost:7100', ...options.headers },
  })
  const text = await response.text()
  let body = null
  if (text) {
    try { body = JSON.parse(text) } catch { body = text }
  }
  return { response, text, body }
}

try {
  const health = await request('/api/health')
  check('Health status', health.response.status === 200, `status=${health.response.status}`)
  check('Health JSON', health.body?.status === 'ok' && health.body?.service === 'bondscope-market-data')
  check('Health CORS', health.response.headers.get('access-control-allow-origin') === '*')

  const curve = await request('/api/market/treasury-curve?year=2026')
  check('Treasury curve status', curve.response.status === 200, `status=${curve.response.status} body=${curve.text.slice(0, 300)}`)
  check('Treasury points', curve.body?.data?.points?.length === 11, `points=${curve.body?.data?.points?.length}`)
  check('Treasury official metadata', curve.body?.meta?.dataMode === 'official' && curve.body?.meta?.source?.name?.includes('Treasury'))
  check('Treasury asOf and numeric values', /^\d{4}-\d{2}-\d{2}$/.test(curve.body?.data?.asOf) && curve.body.data.points.every((point) => Number.isFinite(point.yield) && ['1D', '1W', '1M', '1Y'].every((period) => Number.isFinite(point.history?.[period]))))
  check('Treasury CORS', curve.response.headers.get('access-control-allow-origin') === '*')

  const badYear = await request('/api/market/treasury-curve?year=not-a-number')
  check('Invalid year status', badYear.response.status === 400, `status=${badYear.response.status}`)
  check('Invalid year envelope', badYear.body?.error?.code === 'INVALID_YEAR')
  check('Invalid year CORS', badYear.response.headers.get('access-control-allow-origin') === '*')

  const futureYear = await request('/api/market/treasury-curve?year=2100')
  check('Future year rejected', futureYear.response.status === 400 && futureYear.body?.error?.code === 'INVALID_YEAR')

  const etfs = await request('/api/market/etfs?symbols=TLT,LQD')
  check('ETF status', etfs.response.status === 200, `status=${etfs.response.status} body=${etfs.text.slice(0, 300)}`)
  check('ETF quotes', etfs.body?.data?.length === 2 && etfs.body.data.every((quote) => Number.isFinite(quote.price) && Number.isFinite(quote.change) && quote.history?.length > 0 && quote.asOf && quote.sourceUrl))
  check('ETF delayed metadata', etfs.body?.meta?.dataMode === 'market-delayed' && etfs.body?.meta?.source?.name === 'Yahoo Finance')
  check('ETF CORS', etfs.response.headers.get('access-control-allow-origin') === '*')

  const badSymbols = await request('/api/market/etfs?symbols=TLT,INVALID')
  check('Invalid symbols status', badSymbols.response.status === 400, `status=${badSymbols.response.status}`)
  check('Invalid symbols envelope', badSymbols.body?.error?.code === 'INVALID_SYMBOLS')

  const emptySymbols = await request('/api/market/etfs?symbols=')
  check('Empty symbols rejected', emptySymbols.response.status === 400 && emptySymbols.body?.error?.code === 'INVALID_SYMBOLS')

  const preflight = await request('/api/market/etfs', {
    method: 'OPTIONS',
    headers: {
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'content-type',
    },
  })
  check('Preflight status', preflight.response.status === 204, `status=${preflight.response.status}`)
  check('Preflight origin', preflight.response.headers.get('access-control-allow-origin') === '*')
  check('Preflight methods', preflight.response.headers.get('access-control-allow-methods')?.includes('GET'))
  check('Preflight headers', preflight.response.headers.get('access-control-allow-headers')?.toLowerCase().includes('content-type'))

  const post = await request('/api/health', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
  check('POST rejected', post.response.status === 405 && post.body?.error?.code === 'METHOD_NOT_ALLOWED', `status=${post.response.status}`)
  check('POST Allow header', post.response.headers.get('allow')?.includes('GET'))
  check('POST CORS', post.response.headers.get('access-control-allow-origin') === '*')

  const missing = await request('/api/not-found')
  check('Unknown API route', missing.response.status === 404 && missing.body?.error?.code === 'NOT_FOUND', `status=${missing.response.status}`)
  check('Unknown route is JSON', !missing.text.trim().startsWith('<'))

  console.log(JSON.stringify({ baseUrl, checks: results }, null, 2))
} catch (error) {
  console.error(JSON.stringify({ baseUrl, checks: results, failure: error.message }, null, 2))
  process.exit(1)
}
