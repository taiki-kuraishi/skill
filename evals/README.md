# evals

kstack の SKILL を、[promptfoo](https://www.promptfoo.dev/docs/guides/test-agent-skills/) で SKILL あり（with-skill）となし（without-skill）の omp に同じ課題を解かせて比べる。

## 責務

- 実装すること: `<skill>/tests.yaml` の各 test を、両方の構成の `omp -p` で走らせ、`llm-rubric` で assertion ごとに採点する。SKILL.md の差し替え版を、同じ test で測る。
- 実装しないこと: description で SKILL が発火するかのテスト、差し替え版の生成、先週との比較、結果の配信。

## 前提

- `omp` が PATH にあり、`bifrost/opencode-go/deepseek-v4.1-flash` で動く。
- `~/.config/bifrost/virtual-key` に Bifrost の virtual key がある（omp の bifrost provider と同じもの）。採点の model は同じ model を Bifrost の OpenAI 互換 endpoint で呼ぶ。dev-pod の外では `BIFROST_BASE_URL` に `<Bifrost>/v1` を渡す。
- promptfoo は repo の依存に入れず、task の中で `bunx` で走らせる。

## 使い方

```bash
mise run skill-bench -- -o <dir>/results.json
```

- `--` の後ろは `promptfoo eval` にそのまま渡る（SKILL を絞る `--filter-pattern '^kstack-git/'` など）。既定で各 test を構成ごとに 3 回走らせる。結果は `-o` のファイルか、`evals/` で `bunx promptfoo@0.126.0 view` で見る。
- 1 run ごとに `mktemp` のディレクトリへ fixture を写し、そこを cwd にして omp を走らせる（この repo は見せない）。with-skill は repo の `skills/kstack` の写しから `--skills=<name>` で読ませ、baseline は `--no-skills`。`disable-model-invocation` の SKILL は `-p` で `/skill:` を呼べないので、呼び出したときと同じ形で本文をプロンプトの先頭に渡す。
- 両方の構成で、個人の AGENTS.md・rules・MCP・extension・自動学習を外す。`gh`・`orca` は記録だけする shim に置き換え、送る文は `outputs/messages.md` に書かせる。それ以外のコマンドは止めていないので、本物に作用する test を足すときは shim を足す。
- provider の出力は、agent の transcript（tool の結果は省く）・`outputs/messages.md`・`outputs/commands.md`・shim の記録・作業ディレクトリの git status と git log で、grader はこれだけを見て採点する。末尾の `omp session` で、Bifrost の request log から費用を絞れる。
- omp が 0 以外で終わった run と、入れてある kstack の SKILL を探して読んだ baseline の run は、採点せず promptfoo の error にする。

## 差し替え版と比べる

`promptfooconfig.yaml` の `providers` に、`variant` に差し替え版の SKILL.md（このディレクトリからの相対 path）を渡す provider を 1 つ足す。frontmatter の `name` の SKILL を写しの中で置き換えて測る。

```yaml
- id: exec:bun provider.ts
  label: shorter
  config:
    withSkill: true
    variant: variants/kstack-git/SKILL.md
```

baseline は版によらないので、差し替え版と元の版だけを比べるときは `--filter-providers 'with-skill|shorter'` で絞る。

## test の形

`<skill>/tests.yaml` は promptfoo の test の配列で、`vars` に次を書く。

- `skill`: 測る SKILL の名前
- `prompt`: agent への依頼
- `files`: 作業ディレクトリに写す fixture のディレクトリ（このディレクトリからの相対 path、無くてもよい）
- `setup`: 作業ディレクトリで実行する bash（`git init` や、変更を残すための編集）。CI の結果や PR の状態など gh の応答が要る test は、`../bin/gh` を決まった応答を返す script で置き換える。呼び出しは `$(dirname "$(dirname "$0")")/simulated.log` に追記し、grader に見せる

`assert` は、出力・transcript・作業ディレクトリの git の状態から判定できるものだけを `llm-rubric` で書く。test を `skills/` の下に置くと、期待する答えまで `bunx skills add` で各 repo に配られるため、repo root のここに置く。
