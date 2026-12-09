# notify-bot

社内の通知を Discord に流す bot。

- Discord の application: `notify-bot`（application id `1489801501307310202`）
- token は Cloudflare Workers の secret `DISCORD_TOKEN` に入れる（`bunx wrangler secret put DISCORD_TOKEN`）

旧版の `notify-bot-legacy`（application id `1457921221051023361`）は 2026-10 に止めた。application は Developer Portal に残っている。
