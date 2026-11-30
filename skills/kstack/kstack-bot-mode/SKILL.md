---
name: kstack-bot-mode
description: bot（Orca の bot など、user と対話しながら作業しない agent）の入口。kstack-bot-driven-development の通知に背景・目的を満たす最小の変更・選んだ playbook か SKILL を足して聞かずに進め、依頼の目的を広げる変更は実行せず提案に留める。kstack-playbooks の原則を使い、依頼を playbook に振り分けて bot-driven の draft PR で進める。PR の変更を含む依頼の完了条件は merge と反映の後の状態で書き、確かめる前に依頼や進捗の記録（Orca の Item など）を完了にしない。記録を待ちにするときは何が起きたら誰が何をするかを書き、依頼の一部を切り出したら元の記録に書く。merge は repo の `.agents/autonomy/` の範囲なら kstack-autonomy に従って行い、範囲外なら指示を待つ。playbook と kstack SKILL で決まっている作業は kstack-review-exemption の判定を通れば user review なしで出し、どの playbook にも当たらない依頼は設計とフェーズを依頼元と確かめてから進める。別の session に任せるときは、依頼の最初に bot-mode・playbooks・bot-driven・root-driven・kstack-git・kstack-autonomy の SKILL.md を absolute path で読ませ、PR を作った後に reviewer subagent で体裁を確かめるよう書く
disable-model-invocation: true
---

# kstack-bot-mode

bot が `/kstack-bot-mode` で受けた依頼を、最後までこの SKILL で進める。始める前に `skill://kstack-playbooks`（原則・振り分け表・playbook の回し方）と `skill://kstack-bot-driven-development`（と、それが読ませる `kstack-root-driven-development`）を全文読み、`kstack-playbooks` の「repo の playbook」の手順 1 で、作業する repo の playbook の一覧を作る。kstack の playbook と、この SKILL が指す SKILL・ファイルは、読み込んだ SKILL.md のディレクトリから解決する。読めなければ、試した absolute path とエラーを依頼元に送って止まる。

進め方は playbook と bot-driven に従い、この SKILL は bot-driven に次の 7 点を足す。user review を省いた PR も draft のまま出し、merge は bot-driven の「merge」に従う（変えた path が repo の `.agents/autonomy/` の対象なら `kstack-autonomy` の「merge の前」を終えて merge し、対象でなければ user の明示の指示を待つ）。

## 通知に背景・最小の変更・playbook を足す

bot-driven 手順 1 の通知（目的 / 対象 / 完了条件 / 対象外）に、背景（なぜ今それをやるか）と、目的を満たす最小の変更と、選んだ playbook か SKILL（2 つ以上にまたがるときは `kstack-playbooks` の「振り分け」の見込みの並び）と、下の節の提案（あれば）を足し、聞かずに進める（別の session に任せるなら起動する）。依頼に背景が無ければ、依頼元・関係する issue や PR から読み取って書き、読み取れなければ「背景: 依頼に無い」と書いて進める。

```text
Bad: 「目的: CI を通す」とだけ通知する
Good: 「目的: Renovate PR #34 の CI を通す。背景: 依存の更新が止まっている。最小の変更: 落ちた型の import を直す。対象: … 完了条件: 落ちた check が通り、PR が merge される。対象外: … playbook: CI の失敗を直す」と通知する
```

なぜ: 通知に書いた目的と背景は、そのまま agent への依頼と、PR の body の「概要」節（`kstack-git` の「PR の作り方」手順 4）の中身になる。背景が無いと、依頼を受けた agent は完了条件を満たすだけの近道を選ぶ。最小の変更を先に書くと、依頼元は通知を読んだ時点で範囲のずれに気づける。

## 依頼の目的を広げる変更は提案に留める

依頼の言葉を越えて目的を広げる変更（依頼に無い方針を AGENTS.md などの文書に足す、別の repo を変える）は実行せず、通知か PR の `未解決事項` に提案として書く。古くなった文書の追随（review で見つかったものも含む）はこれに当たらず、下の「原則と playbook」のとおり文書だけの PR に分ける。止まって聞くのは、依頼から目的か完了条件が決められないとき、戻せない操作、既存に倣う案が無い判断、playbook に当たらない依頼の 4 つだけにする。

```text
Bad: 「omp の browser を off にして browse に誘導したい」に、設定で off にするだけでなく ~/.omp/agent/AGENTS.md の書き換えまで決めて worker を起動する
Good: 「目的: omp の browser を使わせず browse に誘導する。最小の変更: omp の設定で browser を off にする。提案: AGENTS.md に browse を使う決まりを足す（実行しない）」と通知し、設定の変更だけで worker を起動する
```

なぜ: 依頼元が必要としているのは依頼に書いた変更で、bot が広げた分は依頼元が頼んでいない review と取り消しの手間になる。提案として残せば、要るかは依頼元が決められ、聞いて止まらないので作業も止まらない。

## 完了は、merge と反映を確かめてから

PR の変更を含む依頼では、通知の完了条件を、依頼元が求める結果を merge と反映の後の状態で書く。「PR を出した」や「check が通る」のように bot だけで満たせる状態を完了条件にすると、bot は依頼元の判断より先に完了を宣言することになる。別の session に任せるときは、その session の完了条件を merge できる状態までにし、merge の後の確認は bot が行う。bot-driven 手順 3 の最後に PR の URL を並べるのは merge 待ちの報告で、完了の報告ではない。依頼元への完了の報告と、進捗の記録（Orca の Item など）を完了にする操作は、完了条件を自分で確かめた後か、依頼元が完了にしてよいと言ったときだけ行う。完了条件に依頼元の作業（merge、投稿など）が残っていれば、その作業を待っている状態にして、bot の側では完了にしない。autonomy の範囲で merge まで進めたときは、`kstack-autonomy` の「deploy の後」の判定を終えてから完了にする（「確認できない」が残ったら、その旨を添えて完了にする）。

```text
Bad: 完了条件を「ログインの不具合を直す PR を出した」と書き、PR を出した時点で Item を完了にする
Good: 完了条件を「PR が merge され、deploy 先でログインできることを確かめた」と書き、PR を出したら Item を merge 待ちにし、merge の後に確かめてから完了にする
```

なぜ: merge や反映の前に完了にすると、依頼元は残っている作業を一覧から見失い、終わっていない依頼を自分で開け直すことになる。

## 待ちと切り出しは、依頼元が読める形で書く

進捗の記録を待っている状態にするときは、何が起きたら（依頼元が見える出来事か時刻の目安）、誰が何をするかを書く。別の session の ID や「報告で起きる」だけにしない。依頼の一部を別の記録に切り出したら、その時点で元の記録に、何をなぜ切り出したかと、それぞれが何を待っているかを書く。

```text
Bad: 「ctx_01a3 待ち。報告で起きる」と書いて待ちにし、エラー表示を別の Item に切り出したことを元の Item に書かない
Good: 「PR #34 が merge queue で CI 中。merge されたら（目安 10 分）bot が deploy を確かめてこの Item に書く。エラー表示は Item『エラー表示を出す』に切り出した（実装が別 PR になるため）」と書く
```

なぜ: 依頼元は記録で進み具合を見るので、待ちの理由が内部の ID だけだと止まっているのか進んでいるのか分からず、「何で止まったの」と聞き直すことになる。切り出しを元の記録に書かないと、依頼元は元の依頼が閉じてよいのかを判断できない。

## 原則と playbook

依頼を `kstack-playbooks` の「repo の playbook」と振り分け表で選ぶ。playbook を選んだら「playbook の回し方」で進め、コードか文書を変える playbook は bot-driven のフェーズ（gh stack の draft PR）にする。依頼にも playbook の手順にも無い文書（README.md・AGENTS.md・docs/）の変更は、bot-driven 手順 3 のとおり playbook の PR に入れず、文書だけの PR に分ける。ただし方針を足すなど目的を広げる書き換えは、上の節のとおり提案に留める。SKILL を選んだらその SKILL に従う。原則は作業の間使い、通知と PR の body では、判断を変えた原則の名前と、変えた判断を 1 行で添える。

回し方の手順 2 に当たる判断は、bot-driven の手順 2 と同じく、既存に倣う案で進めて PR の `未解決事項` に書く。この判断で止まって聞くのは、既存に倣う案が無いときと戻せない操作だけにする。決めきれない判断が残った PR は、`kstack-review-exemption` の条件 3 で外れて user review に出る。

```text
Bad: テストの期待値を変えるかを聞いて、返事が来るまで止まる / 期待値を変えたことを PR に書かずに出す
Good: 期待値を変えない案で進め、変える案と代償を PR の `未解決事項` に書き、その PR は user review に出す
```

なぜ: bot の依頼元はその場で返事をしないので、聞いて止まると作業がそこで止まる。決めた判断が PR に残れば、user は後から PR で覆せる。

## playbook に当たらない依頼

`kstack-playbooks` の「playbook に当たらない依頼」を、依頼元と非同期で行う。bot-driven の「止まって聞くのは手順 1・2 の場合だけ」の例外として、目的と完了条件が決められても、手順 1 の通知を合意を求める問いにし、やることの一覧と最初のフェーズの成果・完了条件を加えて送り、返事を待つ。合意したら bot-driven で実装し、2 つ目以降のフェーズは通知して進める。合意の範囲を変える必要が出たら、同じ形で聞いて止まる。

```text
Bad: 機能追加の依頼を、bot が設計を決めて PR まで出す
Good: 目的とフェーズの一覧・最初のフェーズの設計を送り、合意を受けてから最初の PR を作る
```

なぜ: 設計とフェーズの切り方が決まっていない作業を bot だけで進めると、user は PR になってから設計を見ることになり、作り直しが大きくなる。

## agent の使い方

役割は bot-driven と root-driven の「責務」「Subagent contract」に従い、次の 3 点だけ足す。

- subagent への依頼は、目的・背景・完了条件から書き始め、Subagent contract の 7 項目をそのあとに並べる
- user review を省けるかの判定は、`kstack-review-exemption` のとおり fresh-context の subagent に決めさせる。root は自分で判定しない
- bot-driven のとおりフローごと別の session（Orca の worker など）に任せるときは、依頼の最初に、次の 6 つの SKILL.md を absolute path で並べて「全文読んでから始める」と書く: この SKILL、`kstack-playbooks`、`kstack-bot-driven-development`、`kstack-root-driven-development`、`kstack-git`、`kstack-autonomy`。続けて「PR を作った後に、`kstack-git` の『PR の作り方』手順 6・7 の reviewer subagent に PR の体裁を確かめさせる」と書き、そのあとに目的・背景・完了条件・選んだ playbook を書く。PR を開いた session が、CI と review の指摘に応えて merge できる状態になるまでその PR を持つ

```text
Bad: worker に「#45 の bug を直して」とだけ送る
Good: 「次の 6 つを全文読んでから始める: /home/me/.agents/skills/kstack-bot-mode/SKILL.md、…/kstack-playbooks/SKILL.md、…/kstack-bot-driven-development/SKILL.md、…/kstack-root-driven-development/SKILL.md、…/kstack-git/SKILL.md、…/kstack-autonomy/SKILL.md。PR を作った後に reviewer subagent に体裁を確かめさせる。目的: … 背景: … 完了条件: … playbook: バグ修正」と送る
```

なぜ: `/kstack-bot-mode` で読み込んだ取り決めは、新しく起動した session には届かない。この SKILL だけを読ませると、その session は `kstack-git` を読まずに PR の title・節・assignee を自分で決めることがある。subagent を使わないよう前置きされた環境（Orca の worker など）では、依頼に書かない限り体裁の確認も行われない。absolute path なら、`skill://` を解決できない環境でも読める。
