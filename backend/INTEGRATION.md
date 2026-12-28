# Ubonds — backend integration record

## Идентификаторы и публикация

- Chat ID: `1a2b82e7-9ac2-846f-8000-09a037ddbc85`.
- Contract: `BACKEND_REQUIREMENTS.md`, `openapi.yaml`.
- Client: existing local React/Vite browser app in `../app`.
- Backend access model: user explicitly authorized public read-only API publishing on 2026-12-27; no accounts, Watchlist, keys or user information.
- Saved and published version ID: `1a2b837b-80c2-8f47-8000-00006cff69ef` (`92fbbb8`, bigVersion 1).
- Website/App ID: `1a2b837b-2752-892b-8000-0000e56dd334`.
- Deployment URL: `https://blbqm3ifp6uxs.kimi.place`.
- Published state and `visibility=public` were read back through the platform CLI.
- Remote development checks: 47/47 unit/integration tests and 10/10 live acceptance checks reported passed by the backend developer.

## Независимая проверка deployed API — 2026-12-27

Команда:

```bash
node backend/verify-deployed.mjs "https://blbqm3ifp6uxs.kimi.place"
```

Все 28 контрактных проверок прошли:

- health 200 JSON и CORS;
- Treasury curve 200, 11 точек, числовые значения, `dataMode=official`, дата `asOf=2026-12-24`;
- ETF 200, фактические quote/history, `dataMode=market-delayed`;
- ошибки 400 для некорректного/будущего года и символов;
- OPTIONS 204 с ожидаемыми CORS-заголовками;
- POST 405 с `Allow` и CORS;
- неизвестный API route 404 JSON, не SPA/login page.

Дополнительный preflight с `Origin: http://127.0.0.1:3000` вернул 204, `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods: GET, OPTIONS` и `Access-Control-Allow-Headers: Content-Type`.

## Подключение frontend

- Публичный URL задан как значение по умолчанию и может быть переопределён через `VITE_API_BASE_URL`; секреты отсутствуют.
- Добавлены Zod-валидация контракта, API client и `useMarketData`.
- Верхние US 2Y/10Y/30Y, график, таблица, наклон и аналитический обзор рассчитываются из активной кривой.
- Панель TLT/IEF/SHY/LQD/HYG/BND показывает реальные цены, изменения, дату, источник и интерактивную трёхмесячную историю.
- Live-лента выбирает соответствующий ETF.
- Treasury показывает `OFFICIAL`, ETF — `DELAYED`; отображаются `asOf`, `fetchedAt`, stale/partial-состояния.
- При ошибке Treasury используется явно маркированная `DEMO FALLBACK`; при ошибке ETF демонстрационные цены не подставляются. Повторный запрос восстанавливает live-режим.
- Individual bonds, Watchlist instruments, credit spread map и spread movers остаются отдельным `SIMULATED` слоем.

## Финальная локальная проверка — 2026-12-27

- `npm run lint` — успешно.
- `npm run build` — успешно.
- `node verify-ui.mjs` против production preview — 44/44 проверки.
- Live API responses из браузера: Treasury 200 и ETF 200.
- Проверены live curve/ETF, периоды, выбор ETF из панели и ленты, обзор, bond dialog, скринер, Watchlist persistence, темы и fallback/retry.
- Проверены 375/768/1024/1440 px; горизонтальной прокрутки страницы нет.
- Live-сценарий: 0 console errors, 0 page errors, 0 HTTP 404, 0 failed requests.
- Fallback-сценарий: 0 page errors; демо-подмены ETF нет; retry восстанавливает оба live-источника.
- Снимки `desktop-dark`, `desktop-light`, `mobile-dark`, `bond-dialog` и `fallback` визуально проверены.

## Источники и границы

- Treasury provider: official U.S. Treasury Daily Par Yield Curve CSV.
- ETF provider: Yahoo Finance chart endpoint, marked market-delayed; не real-time.
- Individual corporate bonds: separate frontend demo layer until a licensed provider is configured. Backend не возвращает котировки individual corporate bonds.

Development, saved version, publication, deployed API verification and local frontend integration являются отдельными стадиями; для этой версии все перечисленные стадии выполнены и проверены независимо.
