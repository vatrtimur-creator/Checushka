# Rust+ tracker research

Дата: 2026-12-03

## Вывод

Официальный Rust+ Companion Hub предоставляет real-time updates по счётчику игроков, игровому времени сервера и онлайн-товарищам. Он не описывает публичный endpoint для произвольного списка игроков сервера.

Для подключения к серверу нужен Rust Companion Server. Официальная документация указывает, что серверный companion-порт должен быть доступен из интернета; по умолчанию это game/RCon port + 67, а `app.info` показывает фактический порт. Rust+ можно отключить через `app.port` = -1. Поэтому GitHub Pages не может напрямую подключаться к серверному Rust+ WebSocket: нужен серверный процесс/прокси, который хранит токены и отдаёт фронтенду безопасный JSON.

В `rustplus.js` документированы companion endpoints и push notification channels, включая PlayerLoggedIn (1002), но библиотека прямо называет API unofficial, а документированные endpoints не дают готового публичного endpoint для общего списка игроков на сервере. История companion API содержит события, связанные с player/server, но для устойчивого трекера нужен backend state store.

RustPlusBot отдельно описывает tracking joined/left через BattleMetrics ID и прямо отмечает, что отслеживается BattleMetrics ID, а не SteamID. Это подтверждает, что трекер сервера должен иметь источник серверной телеметрии (BattleMetrics, серверный плагин или Rust+ backend), а одного Steam Web API недостаточно.

## Источники

- https://rust.facepunch.com/companion — официальный Rust+ Companion: player counts, current game time, online teammates, push notifications.
- https://wiki.facepunch.com/rust/rust-companion-server — официальный Rust Wiki: companion server port, `app.info`, `app.port`, отключение Rust+ и connectivity test.
- https://github.com/liamcottle/rustplus.js/blob/master/docs/API.md — unofficial Rust Companion API docs: history and push channels, including PlayerLoggedIn.
- https://bot.rustplus.io/help/documentation.html — RustPlusBot docs: tracking joined/left through BattleMetrics IDs; not Steam IDs.

## Решение для Checushka

Frontend should consume a backend contract such as:

GET /tracker/players -> { source, connected, updated_at, players[] }
GET /tracker/events -> { source, connected, events[] }

Player fields: steamid, nickname, avatar_url, status, server {name, ip?, port?}, session_started_at, last_seen_at, source, confidence.
Event fields: id, steamid, type (joined|left|server_changed), server, at, source.

No fake online/server data should be shown when `connected=false` or the server has Rust+ disabled.
