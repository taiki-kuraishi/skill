---
condition: "--status needs-you|--ask "
scope:
  - "tool:bash"
interruptMode: always
repeatMode: after-gap
---

user に聞く前に `skill://kstack-user-question` を全文読み、質問の文章をその形で書き直す。
