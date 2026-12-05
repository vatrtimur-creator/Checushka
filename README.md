# Checushka

Статический Rust-инструментарий для GitHub Pages: проверка SteamID64, распознавание ID на скриншоте, локальные заметки, расчёты рейда и переработки. Rust+ pairing, connector и binding не входят в этот репозиторий и остаются отдельной частью RustUtil Tracker.

## Проверка по фото

OCR работает локально в браузере: изображение не отправляется на OCR-сервис. После распознавания ID Checushka одновременно использует два источника: существующий Steam Worker и отдельный BattleMetrics Worker.

## Данные Steam и BattleMetrics

Steam Worker по умолчанию: `https://rust-steam-api.vatrtimur.workers.dev`. Его ключи не хранятся в этом репозитории и не переносятся в браузер. BattleMetrics Worker настраивается отдельно в компактной панели **BattleMetrics proxy**.

Результат содержит ссылки на Steam-профиль и BattleMetrics. Без платного BattleMetrics token будет доступна ссылка поиска по SteamID, но не неподтверждённые имя, сервер или статус. Прямая ссылка на профиль появляется только после подтверждённого ответа BattleMetrics API.

Поддерживаемые состояния BattleMetrics: `not_configured`, `forbidden`, `not_found`, `rate_limited`, `source_unavailable`, `confirmed`. Ограничения поиска по Steam64ID определяются правами владельца/администратора серверов. Имя, аватар, сервер, онлайн, часы и баны не генерируются клиентом.

Инструкция: [`docs/BATTLEMETRICS.md`](docs/BATTLEMETRICS.md). Worker: [`worker/battlemetrics-worker.js`](worker/battlemetrics-worker.js).

## Проверки

```sh
npm ci --ignore-scripts
npm run verify
npm run build
```

GitHub Pages можно публиковать из `main` / root. Проект не связан с Valve или Facepunch Studios.
