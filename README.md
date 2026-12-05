# Checushka

Статический Rust-инструментарий для GitHub Pages: проверка SteamID64, распознавание ID на скриншоте, локальные заметки, расчёты рейда и переработки. Rust+ pairing, connector и binding не входят в этот репозиторий и остаются отдельной частью RustUtil Tracker.

## Проверка по фото

OCR работает локально в браузере: изображение не отправляется на OCR-сервис. После распознавания ID пользователь может проверить найденный SteamID вручную или через настроенный HTTPS Worker. Результат из BattleMetrics показывается только при подтверждённом ответе backend; имя, аватар, сервер, онлайн, часы и баны не генерируются клиентом.

## BattleMetrics

Для server-side proxy используйте [`worker/battlemetrics-worker.js`](worker/battlemetrics-worker.js) и инструкцию [`docs/BATTLEMETRICS.md`](docs/BATTLEMETRICS.md). BattleMetrics token хранится только в Worker Secret `BATTLEMETRICS_TOKEN`. Публичная GitHub Pages-страница не должна содержать этот token.

Поддерживаемые состояния: `not_configured`, `forbidden`, `not_found`, `rate_limited`, `source_unavailable`, `confirmed`. Ограничения поиска по Steam64ID определяются правами BattleMetrics владельца/администратора серверов.

## Проверки

```sh
npm ci --ignore-scripts
npm run verify
npm run build
```

GitHub Pages можно публиковать из `main` / root. Проект не связан с Valve или Facepunch Studios.
