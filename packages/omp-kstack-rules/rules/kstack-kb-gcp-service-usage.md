---
condition: ".*"
scope:
  - "tool:edit(**/{services,service-usage,service_usage,project-services,project_services,apis}.tf)"
  - "tool:write(**/{services,service-usage,service_usage,project-services,project_services,apis}.tf)"
interruptMode: always
repeatMode: once
---

このファイルを書く前に `skill://kstack-kb-gcp-service-usage` を全文読む。
