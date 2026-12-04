---
condition: ".*"
scope:
  - "tool:edit(**/{AGENTS,CLAUDE}.md)"
  - "tool:write(**/{AGENTS,CLAUDE}.md)"
interruptMode: always
repeatMode: once
---

このファイルを書く前に `skill://kstack-kb-agents-md` を全文読む。
