---
condition: ".*"
scope:
  - "tool:edit(**/{lefthook,.lefthook,lefthook-local}.{yml,yaml,toml,json})"
  - "tool:write(**/{lefthook,.lefthook,lefthook-local}.{yml,yaml,toml,json})"
  - "tool:edit(**/.config/lefthook/**/*.{yml,yaml,toml,json})"
  - "tool:write(**/.config/lefthook/**/*.{yml,yaml,toml,json})"
interruptMode: always
repeatMode: once
---

このファイルを書く前に `skill://kstack-kb-lefthook` を全文読む。
