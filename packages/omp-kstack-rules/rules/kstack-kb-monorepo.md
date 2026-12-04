---
condition: ".*"
scope:
  - "tool:edit(**/{apps,packages}/*/package.json)"
  - "tool:write(**/{apps,packages}/*/package.json)"
  - "tool:edit(**/{pnpm-workspace.yaml,lerna.json})"
  - "tool:write(**/{pnpm-workspace.yaml,lerna.json})"
interruptMode: always
repeatMode: once
---

このファイルを書く前に `skill://kstack-kb-monorepo` を全文読む。
