---
name: kstack-skill-review
description: taiki-kuraishi/skill リポジトリの SKILL（kstack-agent-mode、kstack-kb-agents-md、kstack-autonomy、kstack-kb-better-auth、kstack-kb-better-result、kstack-bot-mode、kstack-browse-check、kstack-browse-subagent、kstack-kb-cloudflare-vite-plugin、kstack-kb-code-comment、kstack-declarative、kstack-dependency-versions、kstack-drift-review、kstack-kb-drizzle-orm、kstack-gcloud、kstack-kb-gcp-service-usage、kstack-kb-gdscript、kstack-git、kstack-kb-github-actions、kstack-handoff、kstack-kb-hono、kstack-kb-layerd-architecture、kstack-kb-lefthook、kstack-kb-mise-actions、kstack-kb-mise-tasks、kstack-kb-monorepo、kstack-kb-nuqs、kstack-playbook-proposal、kstack-playbooks、kstack-kb-playwright、kstack-kb-react、kstack-kb-readme、kstack-kb-rest-api、kstack-review-exemption、kstack-review-request、kstack-kb-tanstack-db、kstack-kb-tanstack-query、kstack-kb-tanstack-router、kstack-kb-terraform、kstack-kb-testing、kstack-kb-typescript、kstack-user-question、kstack-verification-guided-development、kstack-kb-vite、kstack-kb-vite-plus、kstack-worktree-diff）から対象ファイルに当たるものを選んで読み、その規約からズレているコードを指摘するレビュー手順。コードレビュー、diff・PR のレビュー、「SKILL・規約に沿っているか見て」という依頼、実装後の自己レビューで使用すること。
---

# kstack-skill-review

コードを、taiki-kuraishi/skill リポジトリで定義された下記の SKILL の規約と突き合わせてレビューする。指摘の根拠はすべてこれらの規約に置く。根拠が SKILL にあれば、指摘された側は規約を読んで納得でき、合意済みのルールとレビュアーの好みが混ざらない。

- 常時確認する横断規約（どのコード・設定の変更でも開く）: `kstack-kb-code-comment`、`kstack-declarative`
- 対象に応じて選ぶ規約（対象ファイルが当たる分類だけ開く）
  - 言語（拡張子 `.ts`・`.tsx`・`.gd`）: `kstack-kb-typescript`、`kstack-kb-gdscript`
  - FW・ライブラリ（import や設定ファイルに現れる）: `kstack-kb-better-auth`、`kstack-kb-better-result`、`kstack-kb-cloudflare-vite-plugin`、`kstack-kb-drizzle-orm`、`kstack-kb-hono`、`kstack-kb-nuqs`、`kstack-kb-react`、`kstack-kb-rest-api`、`kstack-kb-tanstack-db`、`kstack-kb-tanstack-query`、`kstack-kb-tanstack-router`、`kstack-kb-vite`、`kstack-kb-vite-plus`
  - 構成・依存（層の置き場所、workspace package、`package.json`・`mise.toml` などの版指定）: `kstack-dependency-versions`、`kstack-kb-layerd-architecture`、`kstack-kb-monorepo`
  - インフラ・CI・ツール（`.tf`、workflow YAML、`mise.toml` の task、`lefthook.yml`、GCP）: `kstack-gcloud`、`kstack-kb-gcp-service-usage`、`kstack-kb-github-actions`、`kstack-kb-lefthook`、`kstack-kb-mise-actions`、`kstack-kb-mise-tasks`、`kstack-kb-terraform`
  - テスト（spec・test ファイル、UI の動作確認）: `kstack-browse-check`、`kstack-kb-playwright`、`kstack-kb-testing`
  - 文書（README.md・AGENTS.md・CLAUDE.md）: `kstack-kb-agents-md`、`kstack-kb-readme`
  - 開発フロー（SKILL・playbook・作業手順・git 操作の変更）: `kstack-agent-mode`、`kstack-autonomy`、`kstack-bot-mode`、`kstack-browse-subagent`、`kstack-drift-review`、`kstack-git`、`kstack-handoff`、`kstack-playbook-proposal`、`kstack-playbooks`、`kstack-review-exemption`、`kstack-review-request`、`kstack-user-question`、`kstack-verification-guided-development`、`kstack-worktree-diff`

## 手順

1. **レビュー対象を決める** — user がファイルや範囲を指定したらそれに従う。指定がなければ未コミットの変更（`git diff HEAD` と untracked ファイル）、それも無ければ base branch との差分（`git diff <base>...HEAD`）を対象にする。完了条件: 対象ファイルと変更行の一覧が確定している
2. **SKILL を選んで読む** — 対象ファイルの拡張子・パス・import・変更内容を上の分類と照らし、常時確認する規約、当たる分類の SKILL、当たるか判断に迷う SKILL の `SKILL.md` だけを読む。名前だけで当否が決まらない SKILL は開いて対象を確かめる。依頼が見る観点や比較対象を指定していても、この選択は省かず、指定された観点は規約の突き合わせに足して見る。agent に登録された SKILL にあればそれを読み、無ければ `.claude/skills/<name>/SKILL.md`、`.agents/skills/<name>/SKILL.md`、`~/.claude/skills/<name>/SKILL.md` を探す。SKILL.md が別ファイルを参照していれば、それも読む。どこにも見つからない SKILL は報告の「確認済み」に「未導入」として書く。完了条件: 選んだ全 SKILL が「読んだ」か「未導入」のどちらかになっている
3. **適用する規約を選ぶ** — 読んだ各 SKILL の対象（言語、ライブラリ、層、ファイル種別）を対象ファイルと照らし、当てはまる SKILL の規約を見出し単位で抜き出す。読んだが当てはまらなかった SKILL だけ外した理由を 1 行で残し、読まなかった SKILL は報告に書かない。完了条件: 読んだ全 SKILL が「適用」か「適用外（理由付き）」のどちらかに分かれている
4. **規約ごとに突き合わせる** — 抜き出した規約と対象ファイルのすべての組を確認する。Bad 例と同じ形の箇所に加え、規約の「なぜ」が守ろうとしているものを壊している箇所も違反とする。変更行だけでなく、変更の影響が及ぶ呼び出し元や同じ class の他 method も読む。完了条件: すべての組に「違反あり / なし」が付いている
5. **報告する** — 下の形式で違反を並べる。コードは書き換えず、user が修正を頼んだときだけ直す

SKILL や対象ファイルが多く、subagent が使える環境なら、手順 3 以降を SKILL 単位で分担してよい。

## 報告の形式

違反はファイル順・行順に並べ、1 件ごとに根拠の SKILL 名と規約の見出しを付ける。「確認済み」には読んだ SKILL だけを書く。

```md
## 違反

- `src/client/judge.ts:42` — [kstack-kb-typescript] 制御フローのネストを 2 段までにする
  - ズレ: for の中の if の中にさらに if があり、3 段にネストしている
  - 修正案: 内側の条件をガード句にして `continue` で抜け、2 段に浅くする

## 要確認

- `src/steps/launch.ts:10` — [kstack-kb-layerd-architecture] use case は execute だけを持つ
  - 判断が割れる理由: ...

## 確認済み

- 違反なし: kstack-kb-better-result, kstack-kb-testing
- 適用外: kstack-kb-playwright（開いたが、ブラウザテストが対象に無い）
```

## 判断の目安

- SKILL 内に例外条件が書かれた規約は、その条件に当てはまれば違反にしない
- 規約の文言から白黒を付けられないものは「要確認」に理由付きで分ける。違反に混ぜると、確実な指摘まで疑われる
- SKILL 同士の規約が食い違う箇所は、どちらかを選ばず両方の規約を示して user に判断を仰ぐ
- 変更と無関係な既存コードの違反は、本編と分けて「既存」の見出しにまとめる。今回の変更で直すべきものと、別途直すものを区別するため
