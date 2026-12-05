# BattleMetrics backend

GitHub Pages не может безопасно хранить BattleMetrics OAuth token. Используйте отдельный Cloudflare Worker из `worker/battlemetrics-worker.js`.

1. Создайте Worker и вставьте файл как entrypoint.
2. В Worker Secrets добавьте `BATTLEMETRICS_TOKEN`. Не добавляйте его в GitHub, HTML, JavaScript клиента, URL или localStorage.
3. Добавьте переменную `ALLOWED_ORIGIN` со значением Pages-адреса Checushka, например `https://vatrtimur-creator.github.io` или точным адресом проекта.
4. В настройках Checushka укажите URL Worker. Клиент вызовет `GET /players/<steamid64>`.

Ответ Worker возвращает только поля, подтверждённые ответом BattleMetrics. Если токен отсутствует — `not_configured`; если права недостаточны — `forbidden`; если игрок не найден — `not_found`; при лимите — `rate_limited`; при недоступности источника — `source_unavailable`. В этих случаях UI не подставляет имя, аватар, сервер, онлайн или часы.

По официальной документации BattleMetrics поиск по Steam64ID доступен владельцам/администраторам серверов и относится к данным серверов, к которым есть права. Публичный произвольный глобальный поиск не обещается.

Источники:
- https://www.battlemetrics.com/developers/documentation
- https://learn.battlemetrics.com/article/54-how-can-i-search-for-a-player-by-steam64id
