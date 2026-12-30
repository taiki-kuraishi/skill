# kstack-skills（kstack の SKILL の文面）

対象: skills/kstack/**, packages/oxlint-config/README.md, packages/oxfmt-config/README.md

## 承認なしで進める範囲

- 進む: 次をすべて満たす変更の merge まで。ほかに、「rollback」の条件に当たったときの、その merge commit を戻すだけの revert PR の merge
  - 直す場所（ファイルと見出し）ごとに「直す前の文」と「直した後の文」を user に見せ、user が Item かチャットでその内容に合意している。合意の記録（Item の番号か発言の引用）と、場所・2 つの文を、判定する subagent に渡す
  - 差分が、合意した場所と文に一致する。それ以外の差分は、formatter による表の桁そろえだけ
- 止まって聞く:
  - 表の桁そろえのほかに、合意した文と 1 か所でも違う変更（review の指摘で文を直したときを含む）。違う所だけを見せて、合意を取り直す。「進む」に書いた revert PR だけは除く
  - 方針だけの合意（「この方針で直して」など、直した後の文を見せていないもの）
  - SKILL・playbook の新設・削除・名前の変更
  - 承認・review・merge・動作確認・deploy 後の確認・rollback の条件を変える文と、「止まって聞く」場面を減らす文（対象のどのファイルにあるかを問わない）
  - 対象の外の path（packages/*/src、.github、.agents など）が混ざる変更

## 動作確認（merge の前）

1. `git diff -U0 origin/main...HEAD` を実行する。期待: 合意した場所だけが出て、`-` の行と `+` の行の違いが、合意した直す前・直した後の文だけである。数えない違いは、表の行の桁そろえの空白と、表の区切り行の `-` の数だけ（字下げの違いは数える）。revert PR では代わりに、`git diff <戻す commit> <戻す commit>^ | git patch-id --verbatim` と `git diff origin/main...HEAD | git patch-id --verbatim` の 1 列目が一致することを見る
2. repo の root で次を実行する。期待: `bad 0`

   ```bash
   bun -e 'let n=0,bad=0;for(const f of new Bun.Glob("skills/kstack/**/SKILL.md").scanSync(".")){n++;const m=(await Bun.file(f).text()).match(/^---\n([\s\S]*?)\n---/);let y={};try{y=Bun.YAML.parse(m[1])}catch{}if(y.name!==f.split("/").slice(2,-1).join("-")||!y.description){bad++;console.log(f)}}console.log("files",n,"bad",bad)'
   ```

## deploy 後の確認

- 成功: skills/kstack/ の下で変えたファイルが、dev-pod の `~/.agents/skills/<SKILL の name>/` にある同じファイルと一致する（`git show <merge commit>:<path> | cmp - <配られたファイル>` の差が 0 件）。README だけの変更は配られないので、main の CI の成功で終える
- 失敗: 見る時間を過ぎても一致しない、配られた SKILL.md に frontmatter を読めないものが 1 件以上ある、または `ls ~/.agents/skills | grep -c '^kstack-'` が基準より 1 件以上少ない
- 比べる基準: merge の直前に数えた `ls ~/.agents/skills | grep -c '^kstack-'`
- 見る時間: 35 分（配る CronJob agent-skills は 15 分ごと。2 回分と余裕）

## rollback

- 方法: `git revert <merge commit>`（squash merge の 1 commit）だけの PR を出して merge し、次の CronJob で元の内容に戻ったことを cmp で確かめる
- 行う条件: 配られた SKILL.md に frontmatter を読めないものが 1 件以上ある、または配られた SKILL の数が基準より 1 件以上少ない

## 戻さない

- 見る時間を過ぎても一致しないだけで、rollback の条件に当たらないとき。戻しても届かない原因は直らないので、CronJob agent-skills の状態を user に送る
