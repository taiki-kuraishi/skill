---
condition: ".*"
scope:
  - "tool:edit(**/*.{tf,tfvars,rego})"
  - "tool:write(**/*.{tf,tfvars,rego})"
  - "tool:edit(**/.tflint.hcl)"
  - "tool:write(**/.tflint.hcl)"
interruptMode: always
repeatMode: once
---

このファイルを書く前に `skill://kstack-kb-terraform` を全文読む。
