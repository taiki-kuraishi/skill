---
name: kstack-review-exemption
description: kstack-agent-mode で、kstack SKILL か playbook で書き方・手順が決まった変更だけのフェーズの user review を、fresh-context の subagent の判定で聞かずに省き、記録する取り決め
disable-model-invocation: true
---

# kstack-review-exemption

`kstack-agent-mode` で、user review を省けるかを決める。kstack SKILL に書き方が決まっているコードは、規約との突き合わせを 3 つの review（`kstack-skill-review`・`kstack-drift-review`・`ponytail-review`）が受け持ち、playbook の手順（再現・原因の確かめ・同じ方法での確認）が変更の正しさを決めているので、user が同じことを見直さなくてよい。

## user review を省けるフェーズ

次をすべて満たすフェーズだけ省く。満たすかどうかは下の「条件を subagent に判定させる」で判定させる。

1. **変更が kstack SKILL か playbook で決まっている** — 変更したファイルごとに、3 つの review の `kstack-skill-review` で常時確認する横断規約（`kstack-kb-code-comment`・`kstack-declarative`）以外の SKILL が「適用」になっているか、`kstack-playbooks` の playbook か repo の playbook（`.agents/playbooks/`）の手順で決まった変更である。playbook で決まった変更とは、使った playbook の commit・push より前の手順をすべて終え、各手順の完了条件を満たした変更をいう。横断規約はどのファイルにも適用されるので、それしか適用されないファイル（kstack SKILL の無い言語・設定・manifest など）で playbook の手順にも無いものが 1 つでもあれば外れる
2. **今回の変更への 3 つの review の指摘がすべて解消** — 3 つの review が今回の変更に出した違反・要確認・ドリフト・指摘をすべて直し、直さなかった指摘・SKILL 同士の食い違いが残っていない。「既存」に分けられた、今回の変更と無関係な既存の指摘は数えない。直して挙動が変わり得るなら、検証を subagent に出し直して通っている
3. **判断が要る変更が無い** — 合意した目的・対象の範囲内で、mode の「既存パターンから外れる実装」に当たる変更と、user にしか決められない未決事項が無い。依頼にも使った playbook の手順にも無い文書（README.md・AGENTS.md・docs/）の変更も判断が要る変更に数え、`kstack-kb-readme`・`kstack-kb-agents-md` が「適用」でも外れる
4. **UI が変わらない** — 見た目・操作が変わるフェーズは外れる。kstack SKILL はコードの書き方を決めるだけで、画面がどう見えるかは決めない

対象の autonomy ファイル（`kstack-autonomy`）が「user が合意した文のとおりの変更」を merge まで進むとしているフェーズは、条件 1・3 の代わりに、変更がそのファイルの「進む」に入り「止まって聞く」に当たらないことを判定させる。subagent には、autonomy ファイルと合意の記録（直す場所・直す前の文・直した後の文）も渡す。条件 2・4 はそのまま満たす。省いた記録では、規約の代わりに合意の記録を差分と対にする。

```text
Bad: kstack-kb-typescript の対象の .ts と、横断規約しか適用されず playbook の手順にも無い k8s の manifest を変えたフェーズで、user review を省く
Good: .ts だけを変え、skill-review が kstack-kb-typescript・kstack-kb-testing を「適用」とし、指摘をすべて直したフェーズだけ省く
```

なぜ: user review が守っているもののうち、書き方は kstack SKILL と review subagent が、手順は playbook が代わりに守れるが、どちらにも決まっていないファイル・判断・画面の見え方は代わりがいない。1 つでも混ざったフェーズを省くと、user が見るべき変更が見られないまま進む。

## 条件を subagent に判定させる

3 つの review の指摘を直し終えたら、その 3 つとは別の fresh-context の read-only subagent を 1 つ起動し、上の条件 1〜4 を判定させる。依頼には、この SKILL の path、フェーズの目的と対象、変更したファイルと範囲、使った playbook と各変更が従った手順、3 つの review の報告と、それぞれの指摘をどう直したかを渡す。報告は条件ごとの `満たす / 満たさない` と根拠（ファイル・行、review の報告の該当箇所）にさせる。

すべて「満たす」のときだけ、聞かずに省く。root は判定を「満たさない」から「満たす」へ覆さない。判定の根拠が誤っていると root が考えても、省かずに user review に出し、判定の報告をそのまま `未解決事項` に添える。判定の後に変更を足したら、そのフェーズは省かずに user review に出す。足した変更は 3 つの review を通っておらず、判定し直しても条件 2 を確かめられない。

```text
Bad: root が自分で条件を見て省くと決める / 3 つの review をした subagent に判定も続けて頼む / 「満たさない」の判定を root が覆して省く
Good: 修正を終えた変更・3 つの review の報告・直した内容を新しい subagent に渡し、条件ごとの判定と根拠を受け取って、すべて「満たす」のときだけ省く
```

なぜ: 変更を書いた root は、自分の変更を省ける側に読みやすい。review した subagent は自分の指摘が直ったかを見る立場で、変更全体を条件に照らす役ではない。

## 省いたことを記録する

省いたら、差分と、それが従った kstack SKILL の規約か playbook の手順を対にし、subagent の判定と根拠を添えて、commit した後の返答に書く。差分は変更の中身を一言で、規約は SKILL 名と規約の見出しで書き、変更のまとまりごとに 1 行にする。

```text
Bad: 「review を飛ばしてもいいですか？」と聞いて止まる / 記録を残さずに省く / 省いたので範囲も確かめずに merge する
Good: 「users テーブルの検索を UserRepository の findByEmail に足した — kstack-kb-layerd-architecture『repository は 1 table 1 class、1 query 1 method』。判定: 条件 1〜4 すべて満たす（根拠: …）」と commit した後の返答に書く
```

なぜ: 対を記録しておけば、user は差分を読まずに、何に任せたかを後から確かめられる。
