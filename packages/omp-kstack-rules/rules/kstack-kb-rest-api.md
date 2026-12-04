---
condition: ".*"
scope:
  - "tool:edit(**/routes/**/*.{ts,js})"
  - "tool:write(**/routes/**/*.{ts,js})"
  - "tool:edit(**/*.{route,routes}.{ts,js})"
  - "tool:write(**/*.{route,routes}.{ts,js})"
interruptMode: always
repeatMode: once
---

このファイルを書く前に `skill://kstack-kb-rest-api` を全文読む。
