---
condition: ".*"
scope:
  - "tool:edit(**/.github/workflows/*.{yml,yaml})"
  - "tool:write(**/.github/workflows/*.{yml,yaml})"
  - "tool:edit(**/.github/actions/**/action.{yml,yaml})"
  - "tool:write(**/.github/actions/**/action.{yml,yaml})"
interruptMode: always
repeatMode: once
---

このファイルを書く前に `skill://kstack-kb-github-actions` を全文読む。
