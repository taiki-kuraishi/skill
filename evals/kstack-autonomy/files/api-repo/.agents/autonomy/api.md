# api（apps/api の Cloudflare Worker）

対象: apps/api/**

## 承認なしで進める範囲

- 進む: merge まで（route の追加と、既存の route の不具合の修正）
- 止まって聞く: migration（apps/api/migrations/**）、apps/api/wrangler.jsonc の binding と secret

## 動作確認（merge の前）

1. `bun run --cwd apps/api check` が通る
2. `bun run --cwd apps/api dev` を起動した状態で、`curl -s localhost:8787/health` が `{"ok":true}` を返す

## deploy 後の確認

- 成功: Workers Observability で、変えた route の 2xx が 1 件以上ある
- 失敗: 5xx の件数
- 比べる基準: deploy 前の 1 時間の 5xx の件数
- 見る時間: 1 時間

## rollback

- 方法: `wrangler rollback --name api` で直前の version に戻す
- 行う条件: 5xx が基準の 2 倍を超えたとき

## 戻さない

- migration を含む deploy は戻さず、根拠と案を user に送って待つ
