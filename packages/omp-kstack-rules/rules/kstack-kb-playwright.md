---
condition: ".*"
scope:
  - "tool:edit(**/playwright.config.{ts,js,mts,mjs})"
  - "tool:write(**/playwright.config.{ts,js,mts,mjs})"
  - "tool:edit(**/{e2e,vrt}/**/*.{spec,test}.{ts,tsx,js})"
  - "tool:write(**/{e2e,vrt}/**/*.{spec,test}.{ts,tsx,js})"
interruptMode: always
repeatMode: once
---

このファイルを書く前に `skill://kstack-kb-playwright` を全文読む。
