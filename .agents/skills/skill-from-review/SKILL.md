---
name: skill-from-review
description: "コードレビューの指摘（Crit のレビュー結果・コメント JSON、または file:line + コメント）をライブラリ単位の規約の md（kstack-playbooks の references）に変換して、skills 配布リポジトリに蓄積するための運用手順。レビュー指摘のリストを添付されたとき、コーディング規約を SKILL 化してほしいと言われたときに必ず使用すること。このリポジトリでの SKILL・規約の作成・追記・分類の依頼全般で、skill-creator より先に発火させる（作成・追記はここから skill-creator を呼び出し、書いた規約の linter 化は skill-to-linter を呼び出す）。"
metadata:
  internal: true
---

# skill-from-review

コードレビューの指摘を、ライブラリ単位の規約の md として SKILL 配布リポジトリに蓄積する手順。md を書く作業は skill-creator に、規約の linter 化は skill-to-linter に任せ、この SKILL はその前後（指摘の分類、リポジトリ規約の受け渡し、一覧への登録、検証）を受け持つ。

このリポジトリは vercel-labs/skills 互換の SKILL 配布リポジトリで、ライブラリ単位の規約は `skills/kstack/kstack-playbooks/references/<name>.md` に置く。レビュー指摘は「特定ライブラリ・言語を書くときに今後も効く規約」に変換して蓄える。1 回限りの修正指示は規約にしない。

## 手順

1. **指摘を分類する** — Crit の結果は下の「Crit の指摘を読む」で読み、指摘を 1 件ずつ「どのライブラリ / 言語 / ツールを書くときに効く規約か」で分類する。同じ対象に属する指摘は 1 つの md にまとめる。例: 「関数の返型を書かない」「早期 return」→ `kstack-typescript`、「Result.gen の書き方」→ `kstack-better-result`
2. **追記 or 新規作成を決める** — `skills/kstack/kstack-playbooks/references/<対象ライブラリ名>.md` があれば追記、なければ新規作成にする
3. **skill-creator で書く** — skill-creator を読み込み、対象の md ごとにその手順を回して md を書く（SKILL.md と frontmatter は作らず、下の「リポジトリ規約」の形の md だけを書く）。新規作成は「Creating a skill」、追記は「Improving the skill」（baseline は追記前の snapshot）として進め、各段階に下の「skill-creator への渡し方」を適用する。完了条件: md が書き上がり、テストを回したなら user が結果に満足している。skill-creator の手順を終えたら手順 4 に戻る
4. **一覧に登録する** — 新規作成したら `skills/kstack/kstack-skill-review/SKILL.md` の SKILL 一覧と `description` に名前を追記する。一覧に無い規約はレビューで読まれない
5. **linter 化する** — 作成・追記した規約について `skill-to-linter` を読み込み、その手順を回して規約を oxlint / oxfmt のルール・設定に写す。完了条件: `skill-to-linter` の手順をすべて終え、package の README の対応表にその規約がすべて載っている
6. **検証する** — ユーザーの agent 環境を変えないよう `/tmp` 下の作業ディレクトリで `bunx skills add <repo-path> --agent claude-code -y` を実行し、対象の md が `kstack-playbooks/references/` に入ることを確認する。リポジトリ本体は stage / commit しない（user の指示があるまで）
7. **user review に回す** — 変更ファイルと検証証拠を示し、`skill://kstack-review-request` に従って user にレビューを依頼する

## Crit の指摘を読む

- user が渡した review 結果・JSON を読む。session を指定された場合は `crit comments --session <id> --all --json` で取得する。session が複数あるなら `crit status --json` で対象と照合し、推測で選ばない
- `review-inbox` が保存した JSON（crit のフックの payload）では、コメントは `comments_json`（全件）から読む。`comments_unresolved_json` もあるが、approve では空になる。対象コードは `repo_root` の repo で読み、`repo_root` が無ければ user に対象 repo を確認する。approve された review は crit が review ファイルを消すので、`crit comments --session` で取り直さない
- review JSON では `review_comments` と、`files` の各ファイルの `comments` を両方読む。CLI の一覧 JSON と `comments_json` なら各コメントを読む。review 全体やファイル全体の指摘も、行番号が無いだけで規約にできる
- 規約の根拠は `body` と対象コード、返信で合意した内容に置く。`quote` があれば選択された範囲に絞り、位置は `anchor` で探す。`drifted` があれば古い `start_line` を現在の位置だと思わない。`resolved` や `approved` は規約本文ではない

```text
Bad: 古い start_line の現在のコードを見て、その書き方を規約にする
Good: quote・anchor が指すコードと body・返信の合意を読み、他のプロジェクトでも効く規約だけを抜き出す
```

なぜ: 修正で行番号が動くと、指摘とは別のコードを規約にしてしまう。返信を読まないと、最初の案を user の最終判断だと思って蓄積する。

## skill-creator への渡し方

skill-creator の既定と食い違うところは、ここと「リポジトリ規約」を優先する。

- **Capture Intent / Interview** — 何をする SKILL か・いつ発火するかは、手順 1 で分類した指摘から埋める。user に聞くのは指摘から読み取れない点だけにする
- **Write the md** — 「リポジトリ規約」に従って書く
- **Test Cases** — テストを回すかは、新規作成・追記とも user に確認する。回すなら、指摘されたコードを書いた場面を再現する依頼をテストプロンプトにする。baseline で指摘どおりの Bad が出るプロンプトでないと、規約が挙動を変えたか判定できない。repo に残して繰り返し測るテストは、skill-creator の `evals.json` ではなく `evals/<skill>/tests.yaml`（promptfoo の形、`evals/README.md`）に書き、`mise run skill-bench -- <skill>` で今の版と比べる。tests.yaml には実際の事案（指摘・item・PR・trace）から作った test だけを足し、test の前の comment に出どころを書く。agent に見えるもの（依頼文、fixture のファイル名とディレクトリ名）には、eval・test・judge・experiment・rubric・score・compare・benchmark・candidate・arena の言葉を入れない
- **workspace** — skill ディレクトリの隣ではなく `/tmp/<skill-name>-workspace/` に置き、`evals/evals.json` もそこに置く。skill ディレクトリ内のファイルは `bunx skills add` で SKILL.md と一緒に配布先へコピーされ、`skills/` 配下の作業ファイルはリポジトリの変更に紛れ込む

## リポジトリ規約

- 置き場所: `skills/kstack/kstack-playbooks/references/<library-name>.md`（`<library-name>` は lowercase、hyphen 区切り）。1 つのライブラリの規約を分けるときは `<library-name>-<topic>.md` にする（例: `mise-actions.md`）
- 1 行目は `# kstack-<library-name>` の見出し、空行の次に「使う場面:」の 1 行を置き、frontmatter は書かない。mode は「使う場面:」の行で編集の前に開く md を選ぶので、ライブラリ名・ファイル・依存の名前と、書く・直す場面を入れる。追記で扱う場面が増えたら「使う場面:」にも足す
- 各規約に Bad / Good のコード例と「なぜ」を 1〜2 文添える
- 対象リポジトリ固有の文脈（ファイル名や専用のドメイン語）を書かない。規約は他のプロジェクトでも使える形に一般化する
- 追記は既存の md のスタイルと構成を踏襲する
- md は短く保つ（目安 100 行以下）

## 判断の目安

- 指摘が「このコードのこの箇所だけ」の修正 → SKILL 化しない。ただし一般化できる指摘（「返型は書かない」など）はその限りでない
- 対象がどのライブラリに属するか曖昧なら、ユーザーに 1 回質問する
- 既存 SKILL の規約と矛盾する指摘が来たら、追記ではなく既存規約の修正案として提示する
