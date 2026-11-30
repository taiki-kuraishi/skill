---
name: kstack-playbooks
description: kstack の playbook（playbooks/<名前>.md）の置き場と、kstack と repo の `.agents/playbooks/` の playbook の書き方。playbook を足す・直すとき（kstack-playbook-proposal の下書きを含む）に読む。依頼の振り分けと回し方は kstack-agent-mode・kstack-bot-mode にある
disable-model-invocation: true
---

# kstack-playbooks

kstack の playbook は、この SKILL.md と同じディレクトリの `playbooks/<名前>.md` にある。作業する repo の `.agents/playbooks/*.md` は repo の playbook で、同じ名前の kstack の playbook の代わりに使う。振り分けと回し方は `kstack-agent-mode`・`kstack-bot-mode` に従う。

## 書くもの・書かないもの

repo の playbook は、手順の中で kstack の SKILL と playbook を参照してよい。AGENTS.md には規約と承認が要る操作を短く書き（`kstack-agents-md`）、repo の playbook には、それを使って繰り返す作業の手順と完了条件を書く。repo の playbook を足す・変える依頼は、どの playbook にも当たらない依頼として扱い、`kstack-user-question` の「何を作るかの承認は、中身を見せて取る」で下書きを見せてから書く。

kstack と repo の playbook は、形（持つもの / 使う場面 / 手順と完了条件 / Bad・Good / なぜ / 報告）を変えず、手順の本文をこの中身で書く。「使う場面:」の行は、mode が振り分けに読む 1 行である。

- 書くもの: 手順ごとのやること 1 文と完了条件、止まって承認を取る場所、判断の分岐、知らないと必ずはまる落とし穴（1 行）
- 書かないもの: repo を読めば分かる事実（path・task 名・設定の値・env の名前）、複数行のシェル断片やオプションを並べたコマンドの全文と jq の式（毎回同じなら mise task か script にし、その名前だけを書く）、AGENTS.md や README に既にあること、版・件数・SHA・経緯
- 長さ: 30 行以内。超えたら、playbook を分けるか、書かないものが混ざっていないかを見直す

```text
Bad: 接続情報の取り方として、fnox の呼び出しと env の export を並べたシェル断片 11 行を手順に貼る
Good: 接続情報は `fnox get` で 1 つずつ取る（`fnox exec` は無関係な secret 1 つで落ちる）。完了条件: URL と token がある
```

なぜ: playbook は作業のたびに全文読まれる。repo を読めば分かる事実やコマンドの全文は、repo が変わると黙って古くなり、読む量だけが増えて手順と判断が埋もれる。
