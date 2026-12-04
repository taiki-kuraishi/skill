---
condition: ".*"
scope:
  - "tool:edit(**/.github/{actions,workflows}/**/*mise*.{yml,yaml})"
  - "tool:write(**/.github/{actions,workflows}/**/*mise*.{yml,yaml})"
  - "tool:edit(**/.github/actions/**/*mise*/**/action.{yml,yaml})"
  - "tool:write(**/.github/actions/**/*mise*/**/action.{yml,yaml})"
interruptMode: always
repeatMode: once
---

このファイルを書く前に `skill://kstack-kb-mise-actions` を全文読む。
