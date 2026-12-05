# BattleMetrics и Steam backend

GitHub Pages не может безопасно хранить секреты. Используйте отдельный Cloudflare Worker из `worker/battlemetrics-worker.js`.

1. Создайте Worker и вставьте файл как entrypoint.
2. В Worker Secrets добавьте `BATTLEMETRICS_TOKEN`, если у аккаунта есть платный BattleMetrics Personal Access Token. Не добавляйте его в GitHub, HTML, JavaScript клиента, URL или localStorage.
3. Необязательно: добавьте `STEAM_API_KEY`, если хотите получать подтверждённые имя, аватар, статус, часы Rust и Steam-баны. Steam Web API key также хранится только в Worker Secret.
4. Добавьте переменную `ALLOWED_ORIGIN` со значением Pages-адреса Checushka, например `https://vatrtimur-creator.github.io` или точным адресом проекта.
5. В настройках Checushka укажите URL Worker. Клиент вызовет `GET /players/<steamid64>`.

Даже без BattleMetrics token Worker возвращает безопасную публичную ссылку поиска BattleMetrics по SteamID. Это только ссылка на сайт и не является подтверждением существования профиля. Прямая ссылка на профиль BattleMetrics появляется только после подтверждённого ответа API.

Ответ Worker не содержит выдуманных данных. Если Steam secret не задан — `steam_source: not_configured`; если Steam API недоступен — `source_unavailable`. Для BattleMetrics используются состояния `not_configured`, `forbidden`, `not_found`, `rate_limited`, `source_unavailable`, `confirmed`. В этих случаях UI не подставляет имя, аватар, сервер, онлайн, часы или баны.

По официальной документации BattleMetrics поиск по Steam64ID доступен владельцам/администраторам серверов и относится к данным серверов, к которым есть права. Публичный произвольный глобальный поиск не обещается.

Источники:
- https://www.battlemetrics.com/developers/documentation
- https://www.battlemetrics.com/developers
- https://steamcommunity.com/dev/apikey
- https://learn.battlemetrics.com/article/54-how-can-i-search-for-a-player-by-steam64id
