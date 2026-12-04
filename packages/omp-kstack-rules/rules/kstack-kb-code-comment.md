---
condition: ".*"
scope:
  - "tool:edit(**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs,py,go,rs,rb,java,kt,sh,bash,zsh,yml,yaml,toml,json,jsonc,tf,hcl,rego,gd,godot,sql})"
  - "tool:write(**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs,py,go,rs,rb,java,kt,sh,bash,zsh,yml,yaml,toml,json,jsonc,tf,hcl,rego,gd,godot,sql})"
  - "tool:edit(**/{Dockerfile,Makefile})"
  - "tool:write(**/{Dockerfile,Makefile})"
interruptMode: always
repeatMode: once
---

このファイルを書く前に `skill://kstack-kb-code-comment` を全文読む。
