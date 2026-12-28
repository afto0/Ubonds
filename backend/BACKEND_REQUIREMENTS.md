# Ubonds — требования к публичному market-data backend

## Назначение

Разработать отдельный deployable backend/API для существующего локального React-приложения Ubonds. Не пересоздавать UI и не менять frontend в удалённом чате. Backend предоставляет только публичные read-only рыночные данные. Аккаунты, Watchlist, пользовательские данные, платежи и торговые операции отсутствуют.

## Источники и честность данных

### Treasury

Официальный CSV U.S. Department of the Treasury:

```text
https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/{year}/all?type=daily_treasury_yield_curve&field_tdr_date_value={year}&page&_format=csv
```

Пример проверенного ответа 2026: колонки `Date`, `1 Mo`, `1.5 Month`, `2 Mo`, `3 Mo`, `4 Mo`, `6 Mo`, `1 Yr`, `2 Yr`, `3 Yr`, `5 Yr`, `7 Yr`, `10 Yr`, `20 Yr`, `30 Yr`. Строки идут от новых к старым.

Использовать для клиента сроки `1M`, `3M`, `6M`, `1Y`, `2Y`, `3Y`, `5Y`, `7Y`, `10Y`, `20Y`, `30Y`. Не выдавать отсутствующие данные за нули. Если официальный источник недоступен и нет кэша, вернуть 502/504, а не симулированные значения.

### Bond ETF

Публичный chart endpoint Yahoo Finance, изолированный в provider-адаптере:

```text
https://query1.finance.yahoo.com/v8/finance/chart/{SYMBOL}?range=3mo&interval=1d
```

Проверенный формат: `chart.result[0].meta` содержит currency, symbol, exchangeName, instrumentType, regularMarketPrice, chartPreviousClose, regularMarketDayHigh/Low, regularMarketVolume, fiftyTwoWeekHigh/Low, regularMarketTime; timestamps и indicators.quote[0].close содержат историю.

Endpoint не является гарантированным официальным API. В metadata явно указать `Yahoo Finance`, `market-delayed`, время котировки и source URL. Не обещать real-time. Ошибки провайдера не маскировать mock-данными.

### Индивидуальные корпоративные облигации

Не реализовывать фиктивный провайдер. Для TRACE требуется отдельный доступ и соблюдение лицензий. Этот backend не возвращает individual corporate bond quotes. Существующий demo-слой frontend останется отдельным и будет визуально маркирован.

## HTTP API

Обязательно сохранить пути, методы, статусы, поля и error envelope из прилагаемого `openapi.yaml`.

### GET /api/health

Проверка работоспособности. Не зависит от upstream. 200 JSON:

```json
{
  "status": "ok",
  "service": "bondscope-market-data",
  "version": "1.0.0",
  "time": "2026-12-27T15:00:00.000Z"
}
```

### GET /api/market/treasury-curve?year=2026

- `year` необязателен, по умолчанию текущий UTC year.
- Разрешены целые годы 1990–текущий UTC year.
- Некорректный/будущий год: 400 `INVALID_YEAR`.
- Получить нужный год и предыдущий, чтобы корректно рассчитать историю 1Y.
- `asOf`: дата последней доступной официальной строки, YYYY-MM-DD.
- `points`: 11 сроков в порядке возрастания срока, yield в процентах.
- `history.1D`: предыдущий доступный рабочий день.
- `history.1W`: последняя доступная дата не позже asOf минус 7 календарных дней; если точной нет, ближайшая более ранняя.
- `history.1M`: последняя доступная дата не позже asOf минус 1 календарный месяц.
- `history.1Y`: последняя доступная дата не позже asOf минус 1 календарный год.
- Если для какого-то старого года срок официально отсутствует, не добавлять этот point; для 2026 должны быть все 11.
- `meta`: `dataMode=official`, `fetchedAt`, `cacheTtlSeconds=21600`, `stale`, `source`.
- Серверный кэш 6 часов. При upstream-сбое разрешено вернуть ранее кэшированный ответ с `meta.stale=true` и warning. Без кэша — 502 `UPSTREAM_UNAVAILABLE` либо 504 `UPSTREAM_TIMEOUT`.
- HTTP `Cache-Control: public, max-age=300`.

Пример успешного фрагмента:

```json
{
  "data": {
    "asOf": "2026-12-03",
    "unit": "percent",
    "points": [
      {
        "maturity": "10Y",
        "years": 10,
        "yield": 5.08,
        "history": { "1D": 5.07, "1W": 4.93, "1M": 5.05, "1Y": 4.4 }
      }
    ]
  },
  "meta": {
    "dataMode": "official",
    "fetchedAt": "2026-12-27T15:00:00.000Z",
    "cacheTtlSeconds": 21600,
    "stale": false,
    "source": {
      "name": "U.S. Department of the Treasury",
      "url": "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve",
      "description": "Daily Treasury Par Yield Curve Rates"
    }
  }
}
```

Числа выше являются примером формата; сервер обязан возвращать фактически полученные значения.

### GET /api/market/etfs?symbols=TLT,LQD

- `symbols` необязателен; default `TLT,IEF,SHY,LQD,HYG,BND`.
- Whitelist: `TLT,IEF,SHY,LQD,HYG,BND,AGG,GOVT,VCIT,VCSH`.
- Максимум 10 символов за запрос.
- Неизвестный символ, пустой элемент, дубликаты после нормализации или >10: 400 `INVALID_SYMBOLS`.
- Нормализовать к uppercase.
- Для каждого symbol вернуть фактические meta и до 63 последних дневных наблюдений close с датой YYYY-MM-DD.
- `change = regularMarketPrice - chartPreviousClose`, `changePercent = change / chartPreviousClose * 100`.
- `asOf` получать из `regularMarketTime`, не из времени сервера.
- `meta.dataMode=market-delayed`, `meta.partial=false`, cache TTL 60 секунд.
- Если часть символов не удалась, но хотя бы один успешен: 200, успешные данные, `meta.partial=true`, `meta.failures=[{symbol,code,message}]`.
- Если все upstream не удались: 502/504 без mock fallback.
- HTTP `Cache-Control: public, max-age=30`.

### Несуществующий маршрут и методы

- Неизвестный API path: 404 `NOT_FOUND`, JSON error envelope.
- Неподдерживаемый method на существующем path: 405 `METHOD_NOT_ALLOWED`, JSON и `Allow: GET, OPTIONS`.
- OPTIONS на API paths: 204 без тела.

## CORS

API публичный, без cookies и авторизации. Для GET и OPTIONS:

```text
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET, OPTIONS
Access-Control-Allow-Headers: Content-Type
Access-Control-Max-Age: 86400
Vary: Origin
```

CORS-заголовки обязаны быть и на успешных, и на error responses. Не использовать credentials. Обязательно проверить preflight с `Origin: http://localhost:7100` и `Origin: http://127.0.0.1:3000`.

## Ошибки

Единый envelope:

```json
{
  "error": {
    "code": "INVALID_SYMBOLS",
    "message": "Human-readable message",
    "details": {}
  }
}
```

Не возвращать HTML login/SPA fallback на `/api/*`. Не раскрывать stack traces или секреты. `details` можно опускать, если нечего передать.

## Технические требования

- TypeScript предпочтителен, но использовать поддерживаемый платформой runtime.
- Реальные server-side outbound fetch с таймаутом 8 секунд на upstream.
- Валидация и безопасное ограничение входных параметров.
- Нет arbitrary proxy: только два фиксированных provider-адаптера и whitelist символов.
- Нет cookies, auth, durable DB, секретов или приватных ключей.
- Нет пользовательских логов с чувствительными данными.
- Кэширование разрешено in-memory или поддерживаемым платформой механизмом; durable persistence не требуется.
- Небольшие JSON responses; ETF history ограничена 63 точками на symbol.
- Все ответы UTF-8 JSON с правильным Content-Type.

## Приёмочные проверки перед сохранением версии

1. `GET /api/health` → 200 JSON и `status=ok`.
2. `GET /api/market/treasury-curve?year=2026` → 200, 11 points, последний `asOf`, числовые yield/history, source Treasury.
3. `GET /api/market/treasury-curve?year=not-a-number` → 400 `INVALID_YEAR`.
4. `GET /api/market/treasury-curve?year=2100` → 400 `INVALID_YEAR`.
5. `GET /api/market/etfs?symbols=TLT,LQD` → 200, два фактических quote, numeric price/change/history, разные asOf/source fields заполнены.
6. `GET /api/market/etfs?symbols=TLT,INVALID` → 400 `INVALID_SYMBOLS`.
7. `GET /api/market/etfs?symbols=` → 400 `INVALID_SYMBOLS`.
8. `OPTIONS /api/market/etfs` с Origin localhost:7100 → 204 и корректные CORS headers.
9. `POST /api/health` → 405 `METHOD_NOT_ALLOWED` и CORS.
10. `GET /api/not-found` → 404 `NOT_FOUND` и JSON, не SPA.
11. Unit tests parser Treasury CSV, date/period selection, Yahoo JSON mapping и validation.
12. Проверить поведение upstream timeout/failure в unit/integration test без подмены production responses mock-данными.

## Результат удалённой разработки

Запустить acceptance tests, сохранить publishable website version и вернуть version info, фактические API paths, результаты тестов и любые ограничения. Не публиковать версию и не утверждать, что она deployed: публикацию и deployed verification выполнит локальный agent после явного разрешения пользователя на public backend.
