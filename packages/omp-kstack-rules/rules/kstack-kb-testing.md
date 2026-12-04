---
condition: ".*"
scope:
  - "tool:edit(**/*.{test,spec}.{ts,tsx,js,jsx,mts,mjs})"
  - "tool:write(**/*.{test,spec}.{ts,tsx,js,jsx,mts,mjs})"
  - "tool:edit(**/{test,tests}/**/*.{ts,tsx,js,jsx})"
  - "tool:write(**/{test,tests}/**/*.{ts,tsx,js,jsx})"
  - "tool:edit(**/test_*.py)"
  - "tool:write(**/test_*.py)"
  - "tool:edit(**/*_test.go)"
  - "tool:write(**/*_test.go)"
interruptMode: always
repeatMode: once
---

このファイルを書く前に `skill://kstack-kb-testing` を全文読む。
