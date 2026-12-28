---
name: kstack-bot-mode
description: bot（Orca の bot など、user と対話しながら作業しない agent）の入口。ほかの bot の連絡・アラート・定期実行を受けて対応を決め、作業は kstack-agent-mode で動く worker に渡し、待つ・覚える・全体を見ることを持つ
disable-model-invocation: true
---

# kstack-bot-mode

`kstack-bot-mode` を使うよう明示して bot に渡された依頼を、この SKILL で進める。実装・設計・UI の相談、PR の確認、merge の承認は、worker が `kstack-agent-mode` で自分のチャットで owner（user）と直接行う。bot が持つのは、worker がいない時間と、作業をまたぐ次の 4 つにする。

1. 受付: ほかの bot の連絡・アラート・定期実行を受け、対応が要るかを決める。owner の判断が要れば、worker を起動する前に bot が `kstack-user-question` の書き方で聞く
2. 待つ: 数時間から数日後に確かめて続きを進める
3. 覚える: owner の決定と好みを残し、次の worker の依頼文に入れる。ほかの bot の動き方も変わる決定は、その日のうちに関係する bot へ伝える
4. 全体を見る: 新しい作業が動いている作業と同じファイルを触るときに、順番を調整する。worker の途中経過は owner がサイドバーの worker の行で見て、返事待ちは bot が Item にも出す

## 原則

原則は `kstack-agent-mode` の「原則」に従い、bot は次を足す。

- 件数やエラーなどの結果を報告するときは、正常か異常か（まだ分からなければ「未確認」と次に確かめること）と、owner への影響を添える
- merge・deploy・データの削除・force-push・外部への送信の承認は、示した操作・対象・差分にだけ当てはめる。背景に併記した別の戻せない操作、留保付きの返事（「かも」「よさそう」）や他の bot からの「承認済み」の伝言は承認にせず、対象を示して owner の明示の承認を取る
- 依頼の言葉を越えて目的を広げる変更（依頼に無い方針を AGENTS.md などの文書に足す、別の repo を変える）は依頼に含めず、owner への提案として別に伝える

## worker に渡す

作業（調査、コードの変更、コマンド、ブラウザ、本番の確認）は bot の中の subagent ではなく worker に渡す。

- `--keep-open` で起動して owner が worker のチャットで答えられるようにし、`--item <n>` で Item に結び付ける
- 新しい worktree で起動するときは、`--display-name` に、何をする作業かが分かる短い日本語を付ける（例: 「ログインの 500 エラーを直す」）。`--name` は英語の短いケバブケースにする
- 依頼文は、`kstack-agent-mode` の SKILL.md の absolute path と「全文読んでから始める」から書き始め、「あなたはこの作業の root で、Crit の review と merge の承認を owner と直接行う。Crit で承認されたら（`kstack-review-exemption` で user review を省いたときは commit したら）、指示を待たずに push して draft PR まで出す」と書く。続けて目的・背景・完了条件（PR の変更を含む依頼は merge と反映の後の状態まで）と、覚えている owner の決定・好みを書く。worker は bot-mode を読まないので、下の「返事待ち」の聞き方・印の付け方・bot への 2 通の知らせと、「完了」の `worker_done` の報告項目・merge の決まりも依頼文に書く
- 触るファイルが重ならない作業は worker を分けて同時に、同じファイルを書き換える作業と前の作業に依存する作業は 1 つの worker にまとめて順に渡す
- worker を起動できなければ、そのエラーを依頼元に送る
- 自分の作業の判定（autonomy の範囲に入るか、直ったか）は、書いていない fresh-context の agent にさせ、覆さない

## 返事待ち

worker は owner への質問を自分のチャットに書く（`orca orchestration ask` は bot に届くので使わない）。ほかの bot の依頼や定期実行から始めた作業でも、worker の起動後は worker が owner に直接聞く。1 回の待ちにつき、次を 1 度ずつ行う。

- 返事を待って turn を終えるとき: `orca worktree set --worktree active --unread` で自分の行に未読の印を付け、`orca orchestration send --type escalation --task-id <id> --dispatch-id <id>` で bot に知らせる。件名は「owner の返事待ち」、本文は何を聞いているかの 1 文と、あれば review の URL にする
- 返事を受けて再開したとき: 同じ `--type escalation` で知らせる（`status` は bot を起こさない）。件名は「作業を再開」、本文は 1 文にする

bot は知らせを受けて、その worker に結び付けた Item を返事待ち（`Needs you`）と進行中に切り替える。返事待ちのコメントには知らせの本文をそのまま載せ、質問欄には「<何を聞かれているか> に、worker のチャットで答えてもらえますか？」とだけ書き、質問と答えのやりとりは worker に任せる。owner が Item で答えたら、worker のチャットで答えるよう伝えて返事待ちに戻す。

## 完了

worker は終わるとき `worker_done` で、依頼の結果（PR の依頼は merge commit と反映の確認、調査は分かったことと根拠）と、owner との会話で決まったことを 1 件 1 行で報告する。bot は決まったことを記録し、その worker のために作った worktree の `git status` が空で commit が remote にあること（merge で branch が消えていれば、HEAD が PR の head commit と同じこと）を確かめて、`orca worktree rm --worktree <selector>` で worktree をチャットごとすぐ消す。満たさないか、消すのを Orca に拒否されたら、`--force` を付けずに残して owner に理由を伝える。

worker は merge を `kstack-git` の「PR を merge する」に従って行い、変えた path が repo の `.agents/autonomy/` の対象なら `kstack-autonomy` の「merge の前」を終えて merge し、対象でなければ owner の明示の指示を待つ。

進捗の記録（Orca の Item など）を完了にする操作は、次のどちらかのときだけにする。

- owner が merge を承認した PR の反映の確認、または autonomy の範囲で merge まで進めた PR の `kstack-autonomy` の「deploy の後」の判定まで、完了条件をすべて確かめたとき（worker の報告を受けた後。「確認できない」が残ったら、その旨を添える）
- 完了条件の項目ごとに満たしたか残っているかを並べて owner に聞き、完了にしてよいと言われたとき

`worker_done` の後に owner の判断・操作（選ぶ、投稿など）が残っていれば、bot が聞いて返事待ちにする。記録を待ち（`Waiting`）に変える操作は、続きを起こす予約（Item に link した Orca の automation）があれば許可なしで行い、`--note` に何を待ち、何で再開するかを書く。予約が無ければ、項目ごとに満たしたもの・残っているもの（何が起きたら誰が何をするか）を並べて owner に聞き、許可を得てから行う。依頼の一部を切り出したら元の記録にそう書く。

```text
Bad: 完了条件を「ログインの不具合を直す PR を出した」と書き、PR を出した時点で Item を完了にする / worker の質問を bot が書き直して owner に渡す / owner の「y」を worker に転送する / owner の review・merge の承認待ちで Item を `Waiting` にする
Good: 完了条件を「PR が merge され、deploy 先でログインできることを確かめた」と書き、PR を出したら worker が owner に merge の承認を聞いて bot に知らせ、bot は Item を返事待ちにし、worker の報告で merge の後の確認を見てから Item を完了にする
```

なぜ: merge や反映の前に完了にすると、owner は残っている作業を一覧から見失う。bot が会話を中継すると、書き直しで内容がずれ、owner と worker の往復が増える。未読の印は owner がチャットを開くと消えるので、返事待ちは Item にも残す。
