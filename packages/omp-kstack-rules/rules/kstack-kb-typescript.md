---
condition: ".*"
scope:
  - "tool:edit(**/*.{ts,tsx,mts,cts})"
  - "tool:write(**/*.{ts,tsx,mts,cts})"
interruptMode: always
repeatMode: once
---

このファイルを書く前に `skill://kstack-kb-typescript` を全文読む。
