---
name: kstack-browse-check
description: 実装・修正した UI の振る舞いを、browse（opencode-browse、mcp__browse_*）の subagent に頼んで本物の画面を開いて確かめる動作確認の手順。Orca の terminal での dev server の起動と停止、表示・操作の結果・console・request の確かめ方、user に開いてもらうときの案内、結果と証拠の残し方を扱う。user の承認を取る review（kstack-review-request）では使わない。
---

# kstack-browse-check

使う場面: 実装・修正した UI の振る舞いを、browse で開いて確かめるとき。user の承認を取る review は `kstack-review-request` で行う。.env・DB・seed・認証の設定のような app 固有のことは、repo の README と AGENTS.md に従う。

1. 確かめる振る舞いと期待する結果を、先に 1 行ずつ書く。完了条件: 振る舞いごとに期待する結果が 1 行ある
2. 作業中の worktree で、repo の task のとおりに dev server を Orca の terminal で起動し、返る terminal の handle を控える（`orca terminal create --worktree path:<wt> --keep-open --json --command "<task>"`）。完了条件: `orca ports --worktree path:<wt>` に port が match=cwd で出る
3. browse の操作は `kstack-browse-subagent` のとおり browse の subagent に頼む。依頼には手順 1 の行と URL を渡し、tab を開き、console と network の capture を始めてから画面を開いて操作させる（どちらも start より前は記録しない）。手順 1 で決めたもの（表示・操作の結果・console の error・失敗した request）を確かめさせ、行ごとの結果と証拠（console の error、失敗した request、screenshot の path）を返させ、tab を閉じさせる。ログインが要るときは subagent に browse の handoff で user に頼ませる。完了条件: 手順 1 の行ごとに、期待どおりか違ったかが分かる
4. review ではなく user に自分で開いてもらうときは、Orca アプリの Ports パネルから開くよう案内する。port-forward は頼まない（Ports パネルなら URL が `http://localhost:<port>` のままなので、localhost にしか redirect を許さない認証も通る）
5. 結果を残す。期待どおりだったか、違ったものは何かを書き、証拠は確かめたものに合わせる（subagent が返した screenshot の path、console、request）。PR があれば本文の「確認方法」に書き、画像は `gh pr edit --attach` で添付する
6. 控えた handle の terminal を `orca terminal close --terminal <handle>` で止める（handle を省くと active terminal が閉じる）。続けて live review に出すときは、review が終わってから止める。完了条件: 手順 2 の port が `orca ports` から消えている

```text
Bad: スクショを 1 枚撮って「表示されました」と報告し、dev server を起動したままにする
Good: 「保存を押すと一覧に 1 行増え、console に error が無い」と先に書き、操作・console・request で確かめて結果を残し、dev server を止める
```

なぜ: 期待を先に書かないと、開いた画面が何であっても「動いた」と言えてしまう。証拠を確かめたものに合わせれば、読む人は何が確かめられて何が確かめられていないかを区別できる。止め忘れた dev server は port を占め、次の起動が別の port にずれる。
