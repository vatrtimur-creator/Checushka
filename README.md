# Checushka

Статический Rust-инструментарий для GitHub Pages: проверка SteamID64, распознавание ID на скриншоте, локальные заметки, расчёты рейда и переработки. Rust+ pairing, connector и binding не входят в этот репозиторий и остаются отдельной частью RustUtil Tracker.

## Проверка по фото

OCR работает локально в браузере: изображение не отправляется на OCR-сервис. После распознавания ID пользователь может проверить найденный SteamID вручную или через настроенный HTTPS Worker.

## Данные Steam и BattleMetrics

Результат проверки содержит отдельные ссылки на Steam-профиль и BattleMetrics. Без платного BattleMetrics token Worker всё равно может показать безопасную ссылку на поиск BattleMetrics по SteamID, но не выдаёт неподтверждённые имя, сервер или статус. Прямая ссылка на профиль появляется только после подтверждённого ответа BattleMetrics API.

При наличии server-side `STEAM_API_KEY` Worker получает из Steam Web API подтверждённые имя, аватар, статус, часы Rust и Steam-баны. Без этого секрета UI честно показывает `not_configured`; секрет никогда не попадает в GitHub Pages, браузер или localStorage.

Для BattleMetrics используйте [`worker/battlemetrics-worker.js`](worker/battlemetrics-worker.js) и [`docs/BATTLEMETRICS.md`](docs/BATTLEMETRICS.md). BattleMetrics token хранится только в Worker Secret `BATTLEMETRICS_TOKEN`, а Steam key — только в `STEAM_API_KEY`.

Поддерживаемые состояния BattleMetrics: `not_configured`, `forbidden`, `not_found`, `rate_limited`, `source_unavailable`, `confirmed`. Ограничения поиска по Steam64ID определяются правами BattleMetrics владельца/администратора серверов. Имя, аватар, сервер, онлайн, часы и баны не генерируются клиентом.

## Проверки

```sh
npm ci --ignore-scripts
npm run verify
npm run build
```

GitHub Pages можно публиковать из `main` / root. Проект не связан с Valve или Facepunch Studios.
