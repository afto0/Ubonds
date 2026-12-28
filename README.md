# Ubonds

Ubonds — аналитический веб-терминал американского рынка облигаций: кривая U.S. Treasury, задержанные котировки облигационных ETF, fixed-income расчёты, скринер, сравнение, Watchlist и демонстрационный портфель.

## Возможности

- Официальная кривая U.S. Treasury, ключевые ставки US 2Y / 10Y / 30Y и сравнение периодов 1D, 1W, 1M и 1Y.
- Задержанные котировки TLT, IEF, SHY, LQD, HYG и BND с трёхмесячной историей.
- Купонный календарь, НКД, clean/dirty price, YTM/YTW, дюрация Маколея, модифицированная дюрация, convexity и полная доходность 1Y.
- Алгоритмическая сноска по рыночным изменениям и сценарий на пять торговых дней для US 10Y и выбранного ETF.
- Скринер, сравнение до четырёх выпусков, Watchlist и портфель с календарём платежей и стресс-тестом с учётом convexity.
- Тёмная и светлая темы, адаптивный интерфейс и локальное сохранение пользовательских настроек.

## Быстрый старт

```bash
cd app
npm install
npm run dev
```

Адрес и порт можно передать напрямую:

```bash
npm run dev -- --host 0.0.0.0 --port 7100
```

Production-сборка:

```bash
npm run build
```

## Проверки

```bash
npm run lint
npm test
npm run build
```

Для браузерной проверки в отдельном терминале:

```bash
npm run preview -- --host 127.0.0.1 --port 4173
npm run verify:ui
```

Актуальный результат: **19/19 модульных тестов и 127/127 браузерных проверок**.

## Структура

```text
app/
  src/
    components/       # интерфейс терминала
    data/             # отдельный симулированный слой individual bonds
    hooks/            # рыночные данные и локальное состояние
    lib/              # fixedIncome, marketInsight, API и тесты
    types/            # доменные типы TypeScript
  verify-ui.mjs       # end-to-end проверка production-сборки
backend/
  openapi.yaml        # контракт публичного read-only market-data API
  INTEGRATION.md      # журнал интеграции
TECHNICAL_SPEC.md     # структура и техническое задание
```

Подробные инструкции находятся в `app/README.md`, полное техническое задание — в `TECHNICAL_SPEC.md`.

## Market-data API

Публичный read-only backend: `https://blbqm3ifp6uxs.kimi.place`.

- `GET /api/health`
- `GET /api/market/treasury-curve?year=2026`
- `GET /api/market/etfs?symbols=TLT,IEF,SHY,LQD,HYG,BND`

Адрес можно переопределить через `VITE_API_BASE_URL`; пример находится в `app/.env.example`. Секреты в клиентской конфигурации не используются.

## Данные и ограничения

- **Treasury:** официальный Daily Treasury Par Yield Curve.
- **ETF:** задержанные данные Yahoo Finance, не real-time.
- **Individual bonds:** котировки, спреды, денежные потоки и call schedule являются демонстрационными и явно маркируются `SIMULATED`.
- Аналитическая сноска и пятидневный сценарий рассчитываются локально без LLM. Это не инвестиционная рекомендация; модельный коридор не является доверительным интервалом.
- При сбое ETF демонстрационные цены не подставляются. Для кривой существует отдельно маркированный `DEMO FALLBACK`.

## Технологии

React, TypeScript, Vite, Tailwind CSS, shadcn/ui, Recharts, Zod, Lucide React, IBM Plex, Node.js test runner и Playwright.
