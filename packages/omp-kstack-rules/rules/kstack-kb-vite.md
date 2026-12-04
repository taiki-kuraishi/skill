---
condition: ".*"
scope:
  - "tool:edit(**/vite.config.{ts,js,mts,mjs})"
  - "tool:write(**/vite.config.{ts,js,mts,mjs})"
  - "tool:edit(**/vite-env.d.ts)"
  - "tool:write(**/vite-env.d.ts)"
interruptMode: always
repeatMode: once
---

このファイルを書く前に `skill://kstack-kb-vite` を全文読む。
