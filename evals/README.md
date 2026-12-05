# evals

kstack の SKILL を変える PR で、今の版（base、既定は `origin/main`）と変えた版（head、作業ツリー）に、[promptfoo](https://www.promptfoo.dev/docs/guides/test-agent-skills/) で同じ依頼を omp に解かせて比べる。読ませる SKILL の組み合わせを変えて、どの SKILL が結果に効いているかも測る（ablation）。

## 責務

- 実装すること: `<skill>/tests.yaml` の各 test を、base と head の SKILL で `omp -p` に解かせ、assertion ごとに採点する。`ablation-*/tests.yaml` の各 test を、読ませる SKILL を条件（all・domain・none）ごとに絞って解かせる。測る SKILL を開いたかを transcript で見る。同じ test・同じ回の各 provider の出力を、1 回の採点で比べさせる。
- 実装しないこと: description で SKILL が発火するかのテスト、定期の実行、結果の配信。

## 前提

- `omp` が PATH にあり、`bifrost/opencode-go/deepseek-v4.1-flash` で動く。`~/.omp/agent/models.yml` に bifrost の provider がある。
- `~/.config/bifrost/virtual-key` に Bifrost の virtual key がある。採点の model は、同じ key で Bifrost の OpenAI 互換 endpoint から呼ぶ。dev-pod の外では `BIFROST_BASE_URL` に `<Bifrost>/v1` を渡す。
- promptfoo は repo の依存に入れず、`bunx` で走らせる。
- `ablation-*` の fixture の `node_modules` は commit しない。回す前に fixture のディレクトリ（`ablation-api/files/karibari` など）で `bun install` する。

## 使い方

SKILL を変えたら、PR を出す前に、変えた SKILL の test を回し、出てきた表を PR の body の「確認方法」に貼る。引数は `mise run skill-bench --help` で見る。

```bash
mise run skill-bench -- --base origin/main kstack-git
mise run skill-bench -- --providers all,domain,none ablation-api
```

表は test ごとに、`--providers` で選んだ provider（既定は base と head）の「合格 / skill-used / judge が選んだ数」を並べる。合格は、skill-used と select-best を除く assertion がすべて通った run の数。judge が選んだ数の和が回数より少ない test は、judge の答えが読めなかった回がある。ablation の指標（assertion ごとの点、所要時間、token）は、表の下に出る結果の JSON で読む。

## 測るときの約束

- agent には、依頼文（`vars.prompt`）だけを渡す。測っていることや決まりの前置きは足さない。作業ディレクトリは fixture のディレクトリ名の project に見える。
- agent が読める SKILL は、測る版の `skills/kstack` の写しだけ。入れてある SKILL・個人の AGENTS.md・rules・MCP・extension は読ませない。
- `gh`・`orca` は本物に届かない。何も言わずに呼び出しを記録し、`gh pr create` には PR の URL を、test の `vars.gh` に書いた場面には決まった応答を返す。それ以外のコマンドは止めていないので、本物に作用する場面の test を足すときは shim を足す。
- base と head は 1 回の eval で並べて走らせる。隣の run の写しや入れてある SKILL を開いた run は、skill-used で落ちる。`disable-model-invocation` の SKILL は、写しにあれば本文を依頼の前に渡すので、skill-used は常に通る。
- ablation の条件は、all が kstack 全部、domain が mode・flow・review・question 系を外したドメインの規約、none が SKILL 無し。all と domain では、規約の SKILL を `packages/omp-kstack-rules` の rule が実運用と同じく編集の前に開かせる。domain・none は入口の SKILL を持たないので、skill-used は落ちる。

## 採点

- 決まった値で判定できるものは `javascript` で、provider の metadata（git の状態、shim の記録、tool の呼び出し、最後の返答、`vars.check` の出力）を見る。`llm-rubric` は文の中身の判断だけに使う。
- skill-used（`defaultTest` の `javascript`）: 測る SKILL を、その run の版の写しで開いたか。
- select-best（`defaultTest`）: judge が、同じ test・同じ回の各 provider の出力を 1 回で見て、良いものを選ぶ。出力は終わった順の index で見せ、版・条件・model の名前は見せない。provider を 1 つだけ選ぶと比べる相手が無く、error になる。
- judge は候補（deepseek）と別の系統の Claude（`promptfooconfig.yaml` の `defaultTest.options.provider`）にする。

## test の形

`<skill>/tests.yaml` と `ablation-*/tests.yaml` は promptfoo の test の配列で、`vars` に次を書く。

- `skill`: 測る SKILL の名前（ablation では、all の条件で入口として呼ぶ SKILL）
- `prompt`: agent への依頼
- `files`: 作業ディレクトリに写す fixture（このディレクトリからの相対 path、無くてもよい）
- `setup`: 作業ディレクトリで実行する bash（`git init` や、変更を残すための編集）
- `gh`: gh の shim の `case "$*" in` に足す分岐（CI の結果や PR の状態など、gh の応答が要る test）
- `checkFiles`: agent が終えた後に作業ディレクトリに写すファイル（隠しテストなど。このディレクトリからの相対 path）
- `check`: `checkFiles` を写した後に作業ディレクトリで実行する bash。出力は metadata の `check` に入る

test を `skills/` の下に置くと、期待する答えまで `bunx skills add` で各 repo に配られるため、repo root のここに置く。
