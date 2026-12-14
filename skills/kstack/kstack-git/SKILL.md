---
name: kstack-git
description: Git の規約。.gitignore など git の設定ファイルを書く・修正する・レビューするときと、commit・push・PR 作成・PR の merge を行うときに使う。.gitignore を repo root に 1 つだけ置き、サブディレクトリの除外パターンも root の .gitignore に書くこと、その場の検証だけに使った script・診断 SQL を README への貼り付けも含め commit・push に残さないこと、commit message（英語 1 行・prefix・gitmoji）と stage する範囲、共有・チーム repo の PR title・body と commit message には個人のツールや運用の名前を使わず変更内容と技術的な理由を書くこと、push した commit の CI を完了まで監視して結果を報告すること、PR の branch・title・body・draft・assignee、merge は user の明示の指示を待つこと（repo の `.agents/autonomy/<対象>.md` の範囲にある変更は `kstack-autonomy` の「merge の前」を終えてから行い、CI と approve を確かめる）を扱う。Terraform・Node.js などの stack や package を足して除外したいファイル（.terraform/、state、build 成果物、node_modules など）が増えたとき、サブディレクトリに .gitignore を作りたくなったとき、ツールが .gitignore を生成したとき、検証用の script・診断 SQL を残すか判断するとき、変更を commit・push するとき、PR を作成するとき、repo の `.agents/autonomy/` の範囲で merge してよいかを決めるとき、PR を merge するか迷ったとき・merge を指示されたとき、開発フローのフェーズ承認後に commit するとき、レビュー指摘への対応でも発火させる。
---

# kstack-git

[Git](https://git-scm.com/docs/gitignore) の設定ファイルと、commit・PR の作り方と merge の規約。理由を理解した上で適用すること。

## .gitignore は repo root に 1 つだけ置く

サブディレクトリ用の除外も、そのディレクトリに `.gitignore` を作らず root の `.gitignore` に書く。スラッシュを末尾にしか含まないパターン（`.terraform/`、`*.tfstate`）はどの階層にも効く。特定のディレクトリだけに効かせるときは `infra/**/.terraform/` のようにパスを付ける。

```text
# Bad: stack ごとに .gitignore が散らばる
infra/aws/.gitignore          # .terraform/
infra/cloudflare/.gitignore   # .terraform/ と *.tfstate*

# Good: root の .gitignore にまとめる
# .gitignore
.terraform/
*.tfstate
*.tfstate.*
```

なぜ: 除外のルールが 1 ファイルで読め、あるファイルがなぜ追跡されないかを探して回らなくて済む。ディレクトリの改名・削除で .gitignore を取りこぼしたり、同じパターンが複数のファイルで重複・食い違ったりしない。

サブディレクトリの `.gitignore` を root に移したら、`git check-ignore -v <path>` で、除外したいファイルが root のパターンで除外され、lock ファイルなど追跡したいファイルが除外されていないことを確かめる。

## その場の検証だけに使った script・診断 SQL を commit・push に含めない

その場の検証だけに使った script・診断 SQL は、commit・push の対象に含めない。README に貼り付ける形でも残さない。依頼された恒常運用用の script や手順は対象外。

```text
Bad: 一時検証の check-data.ts を commit する / 手動診断 SQL を README に貼り付けて push する
Good: 一時検証は /tmp で実行して結果を報告し、script・診断 SQL を commit・push に残さない
```

なぜ: その場の確認だけに使ったものを残すと、保守対象の script や恒常的な運用手順と区別できなくなる。

## commit の書き方

1. `git status --short` と `git diff --stat` で変更を把握する。`git log --oneline -10` で既存 message の prefix の流儀を確かめ、合わせる
2. 関係する変更だけ stage する。`git add -A` で丸ごと stage せず、無関係な変更は含めない。ファイル全体が今回の変更なら `git add <paths>`、同じファイルに作業前からある差分や別の作業の変更が混ざるなら、今回の hunk だけの patch を `git apply --cached` で index に当てる。作業前から stage されている変更は、勝手に unstage・変更しない
3. commit の前に `git diff --cached --stat` と `git diff --cached` で、stage した内容が今回の変更だけかを確かめる。作業前の stage や同じファイルの混在を分けられなければ、commit せずに止まり、呼び出し元（user や root）に状況を伝える
4. message は英語 1 行だけにし、`<emoji> <prefix>: <summary>` の形にする。emoji は gitmoji で、呼び出し元の指示に emoji 不要（`--no-emoji` 相当）とあれば付けず `<prefix>: <summary>` にする。prefix は feat / fix / refactor / docs / chore / test などから diff に合うものを選ぶ。body（description）は書かない。内容のヒントが指示に無ければ diff から推測する。共有・チーム repo では、下の「PR の作り方」手順 4 に沿って summary を書いたか、commit 前に確かめる
5. `git commit -m "<message>"` を 1 回だけ実行する。`Co-authored-by` を含めない

```text
Bad: git add -A && git commit -m "update" -m "詳細..." （無関係な変更を含み、prefix が無く、body がある）
Good: git add README.md && git commit -m "📝 docs: explain how to restore a backup"
```

なぜ: 1 行の message は `git log --oneline` で一覧でき、prefix と emoji で変更の種類が見て分かる。`git commit` は stage 済みのものをすべて含み、`git add <path>` はファイル内の作業前の差分も含むので、stage を絞って commit 前に確かめないと、作業前からある差分や別の作業の変更が紛れる。

## push した commit の CI を完了まで監視する

push のたびに、merge の指示や PR の有無にかかわらず、push した commit の CI を完了まで監視し、結果と実行 URL を user（子なら root）に報告する。PR 作成を伴う場合は、PR を作成してから監視する。

GitHub Actions は `gh run list --commit <push した SHA> --branch <push 先 branch>` で対象の run を特定し、各 run を `gh run watch <run-id> --exit-status` で監視する。古い commit の成功や、push 直後に run がまだ無いことを成功扱いしない。実行対象が無い・監視できない場合は、その状態を報告する。失敗したら原因と修正案を報告し、指示なしに修正・再 push しない。

```text
Bad: push の成功だけを報告して終わる / merge を頼まれるまで CI を確認しない
Good: push した SHA の CI を完了まで監視し、成功・失敗と実行 URL を報告する
```

なぜ: push の成功は CI の成功を意味しない。merge する段階まで確認を遅らせると、失敗した変更が放置される。

## PR の作り方

1. `git status --short` で PR に含める未 commit の変更があれば、先に commit する。現在の branch が default branch（`gh repo view --json defaultBranchRef --jq .defaultBranchRef.name`）なら、変更内容を表す kebab-case の branch を `git switch -c <topic>` で作ってから commit する。commit は上の「commit の書き方」に従う（emoji の有無は PR の指示と同じにする）。commit の後、`git fetch origin <default branch>` で最新の default branch を取り込む。まだ push していない branch は `git rebase --autostash origin/<default branch>`、push 済みの branch は force push を避けて `git merge --autostash origin/<default branch>` のあと `git push` する。conflict が出たら直してから次へ進む。gh stack に積む branch は、この取り込みをせず下の「stack に積む」に従う
2. `git log --oneline @{u}..HEAD`（upstream が無ければ `git log --oneline -10`）と `git diff @{u}...HEAD --stat` で内容を把握する。未 push なら先に `git push -u origin HEAD` する
3. title は英語 1 行で `<emoji> <prefix>: <summary>`（emoji 不要の指示があれば `<prefix>: <summary>`）。prefix は commit と同じ選び方にする
4. body は日本語で書く。repo の `AGENTS.md` などに PR の言語の指定があればそちらに従う。`pull_request_template.md`・`PULL_REQUEST_TEMPLATE.md`・`.github/pull_request_template.md`・`.github/PULL_REQUEST_TEMPLATE/` 配下のテンプレートがあればその構成に従い、無ければ「概要 / 変更内容 / 確認方法」の 3 節にする。内容のヒントが指示に無ければ diff から推測する。自分だけで管理・運用していない共有・チーム repo では、PR の title・body と commit message に個人の SKILL 名（kstack など）・ルール名・内部 bot 名・個人ツール名を書かない。title と commit の summary は変更内容が伝わる 1 行にし、body では変更内容と技術的な理由を repo の用語で書く。他の手順が内部ルール名を body に求める場合も、名前ではなく判断の根拠を書く。PR を作る前に title と body がこの規約に沿っているか確かめる
5. `gh pr create --draft --assignee @me --title "<title>" --body "<body>"` で作る。指示に ready（`--ready`・`--no-draft` 相当）とあるときだけ `--draft` を外す
6. 作った本人が `gh pr view <URL> --json title,body,assignees,isDraft,baseRefName` を 1 回実行し、(1) assignee に自分（@me）が入っている (2) template の節（無ければ「概要 / 変更内容 / 確認方法」）がすべて埋まっている (3) title が手順 3 の形の英語 1 行で、body が手順 4 の言語。共有・チーム repo では title・body が手順 4 の文面の規約にも沿っている (4) draft かどうかが指示どおり (5) stack なら base が 1 つ下の層の branch、を確かめる。ずれは title・body・assignee を `gh pr edit <URL>`、draft を `gh pr ready <URL>`（戻すなら `--undo`）で直す

```text
Bad: 共有 repo の PR に「個人用のレビュー bot の指摘に従った」と、bot の名前や内部ルール名を添える
Good: title は "🐛 fix: prevent duplicate imports"、body には「再試行時に同じ行が二重登録されるため、取り込み済みの行を除外する」と書く
```

なぜ: draft で作ると、CI と自分の確認が済む前に review を頼まずに済む。default branch で直接 commit しないので、PR の差分が topic branch に閉じる。共有 repo では、変更と理由を repo の用語で書くと、個人の運用を公開せず、他のメンバーも判断の根拠を読める。agent は `gh pr create` の引数や template を取りこぼしやすいので、作成の後に実際の PR の状態を読み直す。commit・PR の作成は文脈を持つ作業した agent が行い、subagent に任せない。

### stack に積む

フェーズごとの PR（`kstack-bot-mode`）は gh stack で積む。手順 1・2・5 の代わりに次を行い、手順 3・4・6 はそのまま使う。

1. フェーズの実装を始める前に branch を作る。最初のフェーズは `git fetch origin <default branch>` のあと `git switch <default branch>` と `git merge --ff-only origin/<default branch>` で手元を進めてから `gh stack init <topic>`、2 つ目からは `gh stack sync` のあと `gh stack add <topic>`（`-m`・`-A` を付けない）。`<topic>` はフェーズの成果を表す kebab-case にする。既に PR のある branch から始めるときは `gh stack init --base <default branch> <その branch>` で取り込み、`gh stack sync` してから `gh stack add` する
2. 現在のフェーズの変更だけを stage し、上の「commit の書き方」で commit して、`gh stack sync` で default branch を取り込む（conflict すると sync は全 branch を戻して止まるので、`gh stack rebase` で解く）。`gh stack submit --auto` で push して draft PR を作り、`gh pr edit <URL>` で手順 3・4 の title と body にし、`--add-assignee @me` を付けてから手順 6 で確かめる。CI は上の「push した commit の CI を完了まで監視する」を background job で行い、終わるのを待たずに次のフェーズへ進む
3. 出した PR を直すときは、`gh stack checkout <PR URL>` で移って直し、上の「commit の書き方」で commit して、`gh stack rebase --upstack` で上の層に伝えて `gh stack push` する（conflict は上の層で解き、`gh stack rebase --continue`）。指摘の PR に直したことを返信し、上の層の PR の説明が古くなったら body に追記する

`gh stack sync` は stack の branch をすべて rebase して force push する（`--force-with-lease --atomic`）。自分の stack では、原則「戻せる作業は止まらない」の force-push の例外として指示を待たずに行う。

```text
Bad: gh stack submit の自動の title・空の body のまま通知する / 指摘を最上段の branch で直す / 直した branch だけ push し、上の層を古い base のままにする
Good: submit 後に title・body・assignee を直してから URL を伝える。指摘された PR の branch で直し、--upstack で上の層に伝えてから gh stack push する
```

なぜ: `--auto` の PR は title が branch 名、body が空で、user が一覧から内容を読めない。指摘されたフェーズ以外で直すと、その PR の差分に修正が現れず、上の層に伝えないと上の PR に古い差分が混ざる。

## PR を merge する

PR を作った後は merge しない。merge するかどうかとそのタイミングは user に聞き、明示の指示があってから行う（root の配下の子は、user の指示を root から受け取ったときだけ行う）。変えた path が repo の `.agents/autonomy/<対象>.md` の対象に入り、そのファイルの「承認なしで進める範囲」に merge までが書かれているときは、指示を待たずに `skill://kstack-autonomy` の「merge の前」を終えてから merge する。当たるファイルが無いとき、「merge の前」手順 1 の判定に「止まって聞く」があるとき、`kstack-autonomy` の決まり 2・3 を満たさないときは、これまでどおり指示を待つ。root の配下の子は、autonomy の範囲でも root の指示を待つ。merge の指示（承認）は、そのとき示した差分にだけ効く。承認の後に PR の差分を変えたら（commit の追加・修正、`update-branch` などの branch 更新を含む）、user の指示で進むときは変わった差分と PR の URL を示して改めて merge の承認を取り、autonomy で進むときは `kstack-autonomy` の「merge の前」を手順 1 からやり直し、どちらも新しい head commit で下の手順 2・3 を確かめてから merge する。

1. draft なら `gh pr ready <URL>` で ready にする
2. `gh pr checks <URL> --watch` で CI が通ることを確かめる。落ちたら直さずに、原因と修正案を指示した相手に伝える
3. `gh pr view <URL> --json reviewDecision,mergeStateStatus` で、required review の approve がそろい（`reviewDecision` が `REVIEW_REQUIRED`・`CHANGES_REQUESTED` でない）、merge できる状態（`mergeStateStatus` が `CLEAN` など）かを確かめる
4. そろっていれば `gh pr merge <URL> --squash`（repo が squash を許していなければ、許されている方法）で merge し、PR の URL と merge commit を伝える。そろっていなければ merge せず、PR の URL・`reviewDecision`・`mergeStateStatus` を伝える。`--admin` などで branch protection を迂回しない

stack は、merge する PR（指示があればその PR、autonomy で進むときは範囲に入る最も上の層の PR）とその下の層のすべてで手順 1〜3 を確かめ（autonomy で進むときは全層が範囲に入ることも）、`gh stack merge <merge する PR 番号> --squash --yes` で下の層からまとめて入れる。1 つでも確かめられない層（user review を待つ層を含む）があれば、その層の上で止める。`gh stack merge` は draft でないことしか確かめず、指定した PR より下の層をすべて一度に merge するので、上だけを入れる手段が無い。

```text
Bad: user review が承認された / PR を作ってと言われた → そのまま gh pr merge / autonomy の範囲なので、書いた本人が範囲を判定し動作確認を流して merge / merge の承認の後に commit を足して push し、そのまま merge / update-branch の直後、新しい commit の CI を待たずに merge
Good: PR の URL を伝えて merge の指示を待ち、指示が来たら CI と approve を確かめてから merge。autonomy の範囲にある PR は、書いていない agent の範囲の判定と動作確認を受けてから merge。承認の後に差分を変えたら、user の指示で進むときは変わった差分と PR の URL を示して承認を取り直し、autonomy で進むときは「merge の前」を手順 1 からやり直し、新しい commit の CI と approve を確かめてから merge
```

なぜ: repo によっては merge の前に approve が要る。review の承認や PR 作成の指示は merge の許可ではなく、確かめずに merge すると branch protection を迂回するか、user が merge のタイミングを選べなくなる。承認は見せた差分に対するもので、後から変えた差分は誰も確かめていない。autonomy ファイルは、user がタイミングを選ぶ代わりに「どこまでなら進めてよいか」を先に決めたもので、動作確認と rollback が書かれているファイルでだけ使う。
