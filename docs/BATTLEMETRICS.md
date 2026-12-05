# Steam и BattleMetrics Worker

Checushka использует два независимых server-side источника:

- существующий Steam Worker: `https://rust-steam-api.vatrtimur.workers.dev`;
- отдельный BattleMetrics Worker из `worker/battlemetrics-worker.js`.

Steam Worker уже возвращает подтверждённые Steam-поля по `GET /players/<steamid64>`: ник, аватар, статус, возраст и Steam-баны. Его секреты не нужно переносить в Checushka и не нужно присылать в чат.

Для BattleMetrics:

1. Создайте отдельный Cloudflare Worker из `worker/battlemetrics-worker.js`.
2. Добавьте в Worker Secret `BATTLEMETRICS_TOKEN`, если у аккаунта есть Personal Access Token.
3. Добавьте переменную `ALLOWED_ORIGIN` со значением Pages-адреса Checushka.
4. В настройках Checushka укажите URL BattleMetrics Worker в поле **BattleMetrics Worker URL**.
5. Поле **Steam Worker URL** оставьте равным `https://rust-steam-api.vatrtimur.workers.dev`.

Без BattleMetrics token сайт всё равно может открыть безопасную ссылку поиска BattleMetrics по SteamID. Прямая ссылка на профиль появляется только после подтверждённого ответа API. Имя, аватар, сервер, онлайн, часы и баны не придумываются клиентом.

BattleMetrics состояния: `not_configured`, `forbidden`, `not_found`, `rate_limited`, `source_unavailable`, `confirmed`. Ограничения поиска по Steam64ID определяются правами владельца/администратора серверов.

Источники:
- https://www.battlemetrics.com/developers/documentation
- https://www.battlemetrics.com/developers
