---
name: kstack-autonomy
description: merge・deploy・deploy 後の rollback を、どこまで承認なしに進めてよいかを repo の `.agents/autonomy/<対象>.md` に書いた範囲で決める。kstack-git の「PR を merge する」、kstack-bot-driven-development の「merge」、kstack-playbooks の playbooks/post-deploy-watch.md、kstack-bot-mode・kstack-agent-mode から読み、対象のファイルを集め、変更が範囲に入るかを変更を書いていない subagent に判定させて、範囲・動作確認・deploy 後の確認・rollback のとおりに進める。ファイルが無い対象と、範囲を広げる変更は、これまでどおり user の承認を待つ
disable-model-invocation: true
---

# kstack-autonomy

merge・deploy・deploy 後の rollback を、どこまで承認なしに進めてよいかを、repo の `.agents/autonomy/<対象>.md` に書いた範囲で決める。読むのは merge の段（`kstack-git` の「PR を merge する」、`kstack-bot-driven-development` の「merge」）と、deploy 後の段（`playbooks/post-deploy-watch.md`）、その手前の `kstack-bot-mode`・`kstack-agent-mode` である。

autonomy ファイルは playbook ではない。playbook は作業の種類ごとの手順（CI を直す、Worker を足す）で、autonomy ファイルは deploy の単位ごとの、任せてよい範囲と安全の確かめ方である。playbook の merge と deploy 後の手順は、対象の autonomy ファイルの中身を実行する。

## ファイルの形

`<repo>/.agents/autonomy/<対象>.md` に、1 つの deploy の単位（merge したら 1 つの deploy が動く範囲。Worker 1 つ、ArgoCD の app 1 つ）ごとに 1 ファイル置く。次の 6 節をこの順で書く。

```markdown
# <対象>（<repo の何か>）

対象: <glob>, <glob>

## 承認なしで進める範囲

- 進む: ...
- 止まって聞く: ...

## 動作確認（merge の前）

1. ...

## deploy 後の確認

- 成功: ...
- 失敗: ...
- 比べる基準: ...
- 見る時間: ...

## rollback

- 方法: ...
- 行う条件: ...

## 戻さない

- ...
```

1. **対象** — このファイルが扱う path の glob。作業の最初に「対象:」の行だけを読む
2. **承認なしで進める範囲** — どこまで進むか（PR まで・merge まで）と、止まって聞く変更（migration・secret・binding・共有 package など、戻せないか他の deploy にも波及するもの）
3. **動作確認（merge の前）** — 書いていない agent が、変えた振る舞いを本物で動かして確かめるコマンドと、期待する出力。CI と review はここに書かない（`kstack-review-exemption` と `kstack-git` が受け持つ）
4. **deploy 後の確認** — 成功と失敗のシグナル、比べる基準（deploy 前の同じ長さの期間の件数）、見る時間
5. **rollback** — 戻す方法（コマンドか手順）と、戻す条件（件数で書く）
6. **戻さない** — 戻さない変更（migration を含む deploy など）と、そのときに何をするか

節は空欄にしない。やらない節は「やらない」と理由を書く。空欄と「なし」だけの節は、書かれていないものとして扱う。「動作確認（merge の前）」と「rollback」は「やらない」と書いても、決まり 3 では書かれていないものとして扱う。

```text
Bad: 「動作確認: テストが通る」「rollback: 必要なら戻す」と書く
Good: 「動作確認: 1. `mise run //<package>:test` が通る 2. 変えた route が `{"items":[]}` を返す」「rollback: `wrangler rollback --name <worker>` で直前の version に戻す。条件: 5xx が基準の 2 倍を超えたとき」
```

なぜ: 確認と rollback は、どのコマンドで何を見るかまで決まっていないと、読んだ agent がその場で選ぶ。条件を件数で書いておけば、戻すかどうかを感覚で決めずに済む。

## 対象の選び方

1. 作業の最初、playbook を選ぶ前に `.agents/autonomy/*.md` をファイル名の順に開き、「対象:」の行だけを読む。完了条件: 各ファイルの名前と glob の一覧ができている（ディレクトリが無ければ一覧は空）
2. 今回変える path を一覧の glob に照らし、当たったファイルを全文読む。完了条件: 当たったファイルと、それぞれの「承認なしで進める範囲」がある
3. 当たったファイルが 2 つ以上なら、すべての「承認なしで進める範囲」に共通して書かれている範囲だけを使う。変更がその範囲に入るかは root が決めず、「merge の前」手順 1 の判定に従う

deploy の単位は、repo の deploy の仕組み（Worker の `wrangler.jsonc` と deploy の workflow、ArgoCD の app）から決める。共有 package を範囲に書くと、その変更で deploy される Worker がすべて対象になるので、共有 package は「止まって聞く」に置く。

```text
Bad: 1 repo に 1 ファイル置き、その中で app ごとに節を分ける
Good: deploy の単位ごとに 1 ファイル置き、共有 package を変える PR は「止まって聞く」にする
```

なぜ: 見るログも戻し方も deploy の単位でしか決まらない。1 repo 1 ファイルだと、app が増えるたびにファイルが長くなり、どの節が今回の変更に効くかを毎回読み分けることになる。共有 package を範囲に入れると、その変更で動くほかの Worker まで承認なしに deploy される。

## 決まり

1. **ファイルが無い対象は、PR で止まる** — 当たるファイルが 1 つも無い変更は、draft の PR を出して user の指示を待つ。merge・deploy 後の確認・rollback をしない
2. **このファイルの変更は、人が承認する** — `.agents/autonomy/**` を変える PR は、agent が自分で merge しない。広げる・狭めるにかかわらず承認を待つ。範囲を広げる、確認を減らす、rollback の条件を緩める変更は、加えて、書いていない agent に「緩めていないか」を確かめさせ、その報告を承認の依頼に添える
3. **動作確認と rollback が無いファイルでは、merge しない** — 「動作確認（merge の前）」と「rollback」（方法と条件）の両方が書かれているファイルだけを使う。空欄と「なし」だけの節は、書かれていないものとして扱う

repo の `AGENTS.md` と playbook が、この SKILL か autonomy ファイルより厳しい手順を求めていれば、厳しい方に従う（merge queue を通す、`ci-ok` を必須にする など）。

```text
Bad: 自分の PR が「止まって聞く」に当たったので、autonomy ファイルから migration を外して merge する / ファイルの無い Worker を、CI が緑なので merge する / 「rollback: 必要なら戻す」だけのファイルで merge する
Good: 範囲を変える PR を分けて出し、承認を待つ。ファイルが無い対象は draft のまま置き、対象と、ファイルを足すかの判断を user に送る
```

なぜ: 範囲を決めるファイルを、範囲を使う agent が変えられるなら、範囲は無いのと同じ。ファイルが無い対象を「PR まで」に固定しておけば、承認なしで進める範囲は repo に足した分だけ増え、user は差分で増えた分を読める。動作確認と rollback の無いファイルで merge すると、壊れたことに気づく方法も、戻す方法も無いまま本番に出る。

## merge の前

1. 対象のファイルの「進む」が PR までなら、そこで止まって user の指示を待つ。merge までなら、変更を書いていない fresh-context の read-only subagent に、その merge で入る PR すべて（stack なら下の層も）の diff と当たった autonomy ファイルをすべて渡し、変更ごとに「範囲に入る / 止まって聞く」を根拠（diff の箇所と、ファイルの該当する行）つきで判定させる。この判定は `kstack-review-exemption` の「条件を subagent に判定させる」と同じく Subagent contract の例外として subagent に決めさせ、依頼の形もそこに合わせる。root は「止まって聞く」を「範囲に入る」へ覆さない。「止まって聞く」の変更があれば、その変更を別の PR に分けるか、PR を draft のまま置いて、判定の報告を user に送る。完了条件: すべての変更が「範囲に入る」の判定か、分けた PR の一覧と判定の報告がある
2. 「動作確認（merge の前）」を、変更を書いていない agent に実行させる（`kstack-root-driven-development` の Subagent contract、no-edit、コマンドの実行を許す）。コマンドと、返った出力（JSON・件数・終了コード）をそのまま受け取る。完了条件: 節の各項目に、実行したコマンドと出力がある
3. `kstack-review-exemption` の判定と、`kstack-git` の「PR を merge する」手順 2・3（CI、approve、merge できる状態）を確かめる。完了条件: 判定が「満たす」か、user review が済んでいる。CI が緑で、merge できる状態である
4. 1〜3 がそろい、手順 1 の判定の後に commit を足していなければ merge する（足したら手順 1 からやり直す）。方法は repo の `AGENTS.md` と playbook に従う（merge queue を使う repo は queue に投入し、`MERGED` と merge commit を確かめる）。完了条件: merge commit の SHA と、deploy の記録（workflow の run の URL、ArgoCD なら同期した revision）がある

手順 1・2 を任せる agent を用意できないときは、その旨を user に送って止まる。

```text
Bad: 変更を書いた agent が、自分で範囲に入ると決め、自分の動作確認を通して merge する / CI が緑なので merge する
Good: 書いていない agent に範囲の判定と「動作確認」をさせ、判定の根拠とコマンドと出力を受け取ってから merge する
```

なぜ: 書いた agent は、自分の変更を範囲に入る側に読みやすい。自分が意図した動きしか見ないので、確かめたつもりで抜けた経路が残る。CI は「壊れていない」ことしか示さず、変えた振る舞いが本番で要る形になっているかは示さない。

## deploy の後

1. merge した commit が本番の版に入ったことを確かめる（`playbooks/post-deploy-watch.md` 手順 2）。入っていなければ監視を始めず、deploy の記録と版を示して user に送る。完了条件: 本番の版と、merge の commit を含む根拠がある
2. 失敗のシグナルを、deploy 前の同じ長さの期間で数えて基準にする。完了条件: シグナルごとに deploy 前の件数がある
3. 監視を subagent に任せる（`post-deploy-watch` 手順 3）。終わるのは、成功のシグナルをすべて見たとき、失敗が基準を超えたとき、ファイルの「見る時間」が来たときのどれか早いもの。完了条件: 件数・ログの ID・時刻の報告がある
4. 判定する。成功のシグナルをすべて見たら報告して終わる。失敗が基準を超えたら「rollback」に進む。呼ばれなかった処理は「確認できない」として報告に書き、成功にも失敗にも数えない

```text
Bad: 見る時間が来たので、成功のシグナルを 1 つも見ないまま「異常はありません」と報告する
Good: 変えた処理の成功のシグナルが件数で出たことを示し、出なかった処理は「確認できない」と書いて報告する
```

なぜ: 見る時間は、判定を先延ばしにしないための上限である。呼ばれなかった処理を成功に数えると、壊れたまま次の変更へ進む。

## rollback

1. 「rollback」の条件に当たるかを件数で確かめる。件数で言えないときは、戻さずに根拠と案を user に送る。完了条件: 条件に当たるかと、その根拠の件数がある
2. 当たるなら、「rollback」に書いてある方法をそのまま実行する。完了条件: 戻した版（version・revision）と時刻がある
3. 戻したら、同じ変更が次の deploy でまた出ないよう revert PR を出す。revert PR の merge は、このファイルの「進む」に merge までが入っているときだけ行う。完了条件: revert PR の URL と、merge したかどうか
4. 何を戻したか（版・時刻・根拠の件数）と revert PR を user に送る。「戻さない」に当たる deploy は、戻さずに根拠と案を送って待つ

```text
Bad: エラーが増えた気がするので、条件と件数を見ずに戻す / 条件に当たっているのに、聞いて待つ
Good: 5xx が基準の 2 倍を超えたことを件数で示し、ファイルの方法で戻して revert PR と根拠を送る
```

なぜ: 戻すのも本番を変える操作で、古い版には別の壊れ方が残っている。条件を件数で書いておけば、agent は「増えた気がする」で往復せず、user は後から判定を確かめられる。戻したままにすると、次の push で同じ変更がまた deploy されるので、revert までを 1 組にする。
