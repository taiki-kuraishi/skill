---
name: kstack-dependency-versions
description: package.json（catalog を含む）、mise.toml のツール、Terraform の provider の依存バージョンを指定・更新・レビューするときに使う。
---

# kstack-dependency-versions

## 依存の版は完全一致で書き、更新は Renovate に任せる

`package.json`（catalog を含む）・`mise.toml` の `[tools]`・Terraform の `required_providers` は、`^`・`~`・`>=` などの範囲を付けず、完全な版で書く。版を上げるのは Renovate の PR だけにする。mise は `mise.lock` を commit し、版と同じ commit で更新する。

```jsonc
// Bad
"knip": "^6.49.0"
// Good
"knip": "6.49.0"
```

なぜ: 範囲で書くと、install する時期によって入る版が変わり、CI と手元で動きが変わる。上げるのを Renovate の PR に限れば、版が変わった時点と、その CI の結果が 1 つずつ対応する。
