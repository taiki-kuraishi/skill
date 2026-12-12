---
name: kstack-browse-subagent
description: ブラウザの操作（画面の確認・screenshot・ログイン後の操作・UI の動作確認）を browse（mcp__browse_*）で subagent（task の agent browse）に任せるときの規約。tab id の引き継ぎ、handoff での user の操作の依頼、証拠の返し方を扱う。実装・修正した UI の動作確認の手順そのものは kstack-browse-check を使う。
---

# kstack-browse-subagent

使う場面: ブラウザで画面を見たり操作したりするとき。main は `mcp__browse_*` を直に呼ばず、`task` で `agent: browse` の subagent に頼む。UI の動作確認の手順は `kstack-browse-check` を使い、この SKILL はその呼び方だけを定める。

## browse の操作は subagent に頼む

browse の subagent の定義が無い環境では、main が直に呼んでもよい。

```text
Bad: main が mcp__browse_execute で snapshot を取り、ref を選んで操作を続ける
Good: main が「<URL> を開き、保存を押すと一覧に 1 行増えるかを確かめ、結果と screenshot の path を返し、tab を閉じる」と browse の subagent に頼む
```

なぜ: snapshot・画像・code が main の context に積もるが、main に要るのは結果の要約だけ。subagent に頼めば呼び出しの中身は subagent の中に閉じる。

## 依頼に書くものと返してもらうもの

依頼には目的、開く URL、確かめることと期待する結果、続きなら tab id、要る証拠（console の error、失敗した request、screenshot）、tab を残すか、人の操作が要りそうかを書き、続けて行う操作は 1 回の依頼にまとめる。返させるのは確かめたことごとの結果、頼んだ証拠（console の error、失敗した request、保存した screenshot の path）、最後の URL、残した tab の id に限り、snapshot の全文・実行した code・画像そのものは返させない。main が画面を自分で見る必要があるときだけ、返った path を read する。

```text
Bad: 「開いて直しておいて」としか書かず、snapshot の全文を返させる
Good: 目的・URL・確かめることと期待する結果・要る証拠を 1 行ずつ書き、確かめたことごとの結果、頼んだ証拠（console の error、失敗した request、保存した screenshot の path）、最後の URL、残した tab の id を返させる
```

なぜ: 操作を細かく分けるとそのたびに subagent が画面を読み直す。snapshot や画像を返させると main の context が結局膨らむ。

## tab を続けて使い、最後に閉じる

続きがあるときは tab を残すよう頼み、返った tab id を次の依頼に渡し、最後の依頼で tab を閉じさせる。subagent は、依頼で渡された tab と自分が開いた tab を、残すよう頼まれたものを除いて、返事の前に閉じる。

```text
Bad: 続きの操作を新しい依頼で tab を開き直させ、開いた tab を閉じない
Good: 続きがあるときは「tab を残す」と頼んで返った tab id を次の依頼に渡し、最後の依頼で tab を閉じさせる
```

なぜ: tab id を渡せば同じ tab・同じ state で続く。tab は session を越えて browser に残るので、開いた側が閉じないと user の browser に溜まる。

## 人の操作は handoff で頼む

ログイン・2FA・captcha・支払いの確認など人しか進められない操作は、main が user にしてほしいことを依頼に書き、subagent が browse の handoff で user に頼んで user が終えるまで待つ。captcha は解かせない・retry させない。subagent が handoff で進めなかったときは、その旨と待っていた操作を返させ、main が user に聞く。

```text
Bad: ログインや captcha を subagent に解かせたり、retry させたりする
Good: ログイン・2FA・captcha・支払いの確認が要るときは、main が user にしてほしいことを依頼に書き、subagent が browse の handoff で user に頼んで待たせる
```

なぜ: ログインや captcha は人しか進められず、agent が突破を試みると account の lock や bot 判定を招く。進めなかったことを返させれば、main は subagent が待っていたことを知って user に聞ける。
