---
condition: ".*"
scope:
  - "tool:edit(**/{client,clients,repository,repositories,use-cases,services,service,lib,libs,utils}/**/*.{ts,tsx})"
  - "tool:write(**/{client,clients,repository,repositories,use-cases,services,service,lib,libs,utils}/**/*.{ts,tsx})"
interruptMode: always
repeatMode: once
---

このファイルを書く前に `skill://kstack-kb-layerd-architecture` を全文読む。
