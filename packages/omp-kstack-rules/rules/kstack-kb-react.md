---
condition: ".*"
scope:
  - "tool:edit(**/*.{tsx,jsx})"
  - "tool:write(**/*.{tsx,jsx})"
  - "tool:edit(**/{use[A-Z]*,use-*}.{ts,js})"
  - "tool:write(**/{use[A-Z]*,use-*}.{ts,js})"
interruptMode: always
repeatMode: once
---

このファイルを書く前に `skill://kstack-kb-react` を全文読む。
