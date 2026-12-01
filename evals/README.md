# evals

kstack の SKILL を変える PR で、今の版（base、既定は `origin/main`）と変えた版（head、作業ツリー）に、[promptfoo](https://www.promptfoo.dev/docs/guides/test-agent-skills/) で同じ依頼を omp に解かせて比べる。

## 責務

- 実装すること: `<skill>/tests.yaml` の各 test を、base と head の SKILL と規約で `omp -p` に解かせ、assertion ごとに採点する。測る SKILL か規約（`kstack-playbooks/references/<名前>.md`）を開いたかを transcript で見る。同じ test・同じ回の 2 つの版の出力を、1 回の採点で比べさせる。
- 実装しないこと: SKILL の無い omp との比較、description で SKILL が発火するかのテスト、定期の実行、結果の配信。

## 前提

- `omp` が PATH にあり、`bifrost/opencode-go/deepseek-v4.1-flash` で動く。`~/.omp/agent/models.yml` に bifrost の provider がある。
- `~/.config/bifrost/virtual-key` に Bifrost の virtual key がある。採点の model は、同じ key で Bifrost の OpenAI 互換 endpoint から呼ぶ。dev-pod の外では `BIFROST_BASE_URL` に `<Bifrost>/v1` を渡す。
- promptfoo は repo の依存に入れず、`bunx` で走らせる。

## 使い方

SKILL を変えたら、PR を出す前に、変えた SKILL の test を回し、出てきた表を PR の body の「確認方法」に貼る。引数は `mise run skill-bench --help` で見る。

```bash
mise run skill-bench -- --base origin/main kstack-git
```

表は test ごとに、base と head の「合格 / skill-used / judge が選んだ数」を並べる。合格は、skill-used と select-best を除く assertion がすべて通った run の数。judge が選んだ数の和が回数より少ない test は、judge の答えが読めなかった回がある。開いた SKILL・規約（`metadata.skillsRead`）、最初の request の入力 token（`metadata.firstPromptTokens`）、token の合計（`response.tokenUsage`）は、最後に出る `results.json` から読む。

## 測るときの約束

- agent には、依頼文（`vars.prompt`）と、明示的に呼び出された SKILL の本文だけを渡す。測っていることや採点条件は渡さない。作業ディレクトリは fixture のディレクトリ名の project に見える。
- agent は一時 HOME と OMP の agent ディレクトリを使う。SKILL は、測る版の `skills/kstack` の写しの直下にあるものをすべて見せる（1 段深い SKILL は見えない）。入れてある SKILL・個人の AGENTS.md・rules・MCP・extension は読み込まない。
- `gh`・`orca` は本物に届かない。何も言わずに呼び出しを記録し、`gh pr create` には PR の URL を、test の `vars.gh` に書いた場面には決まった応答を返す。それ以外のコマンドは止めていないので、本物に作用する場面の test を足すときは shim を足す。
- base と head は 1 回の eval で並べて走らせる。隣の run の写しや入れてある SKILL・規約を開いた run は、skill-used で落ちる。`vars.entry` の SKILL（省けば `vars.skill`）が `disable-model-invocation` なら、user が呼び出したときと同じく本文を依頼の前に渡し、開いたものとして数える。

## 採点

- 決まった値で判定できるものは `javascript` で、provider の metadata（git の状態、shim の記録、tool の呼び出し、最後の返答）を見る。`llm-rubric` は文の中身の判断だけに使う。
- skill-used（`defaultTest` の `javascript`）: 測る SKILL か規約を、その run の版の写しで開いたか。規約の md は、base の SKILL と同じ名前（`kstack-<名前>`）で数える。成功した `read` だけを数え、`bash` の `cat`・`grep` は数えない。
- select-best（`defaultTest`）: judge が、同じ test・同じ回の base と head の出力を 1 回で見て、良い方を選ぶ。出力は終わった順の index で見せ、版や model の名前は見せない。
- judge は候補（deepseek）と別の系統の Claude（`promptfooconfig.yaml` の `defaultTest.options.provider`）にする。

## test の形

`<skill>/tests.yaml` は promptfoo の test の配列で、description を `<skill>/` で始める。`mise run skill-bench` の引数は、この `<skill>` を選ぶ。mode から規約に届くかを測る test は mode のディレクトリに置き、`skill` に規約の名前を書く。`vars` に次を書く。

- `skill`: 測る SKILL か規約の名前（`kstack-<名前>`）
- `entry`: user が呼び出した SKILL（mode など）。省けば `skill`、`""` なら何も呼び出さない session
- `prompt`: agent への依頼
- `files`: 作業ディレクトリに写す fixture（このディレクトリからの相対 path、無くてもよい）
- `setup`: 作業ディレクトリで実行する bash（`git init` や、変更を残すための編集）
- `gh`: gh の shim の `case "$*" in` に足す分岐（CI の結果や PR の状態など、gh の応答が要る test）

test を `skills/` の下に置くと、期待する答えまで `bunx skills add` で各 repo に配られるため、repo root のここに置く。
