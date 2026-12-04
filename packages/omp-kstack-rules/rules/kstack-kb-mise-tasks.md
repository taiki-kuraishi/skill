---
condition: ".*"
scope:
  - "tool:edit(**/{mise,.mise}.toml)"
  - "tool:write(**/{mise,.mise}.toml)"
  - "tool:edit(**/{mise-tasks,.config/mise/tasks}/**/*)"
  - "tool:write(**/{mise-tasks,.config/mise/tasks}/**/*)"
interruptMode: always
repeatMode: once
---

このファイルを書く前に `skill://kstack-kb-mise-tasks` を全文読む。
