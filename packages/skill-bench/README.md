# @taiki-kuraishi/skill-bench

kstack の SKILL を、skill-creator のやり方（evals → SKILL あり / なしの実行 → grader → benchmark）で測る。

## 責務

- 実装すること: `evals/<skill>/evals.json` の各 eval を、SKILL あり（with_skill）と SKILL なし（without_skill）の `omp -p` で決まった回数ずつ走らせ、skill-creator の grader で採点し、skill-creator の形の `benchmark.json`・`benchmark.md` と、SKILL をまたぐ `summary.md` を書く。SKILL.md の差し替え版を、同じ evals で測る。
- 実装しないこと: description で SKILL が発火するかのテスト（skill-creator の `run_eval.py` は `claude -p` 前提）、差し替え版の生成、先週との比較、結果の配信。

## 前提

- `omp` が PATH にあり、既定の model で動く。
- skill-creator が `~/.agents/skills/skill-creator` にある（`agents/grader.md` と `scripts/aggregate_benchmark.py` を使う）。
- `mise x python@3.15.2` で python が動く。

## 使い方

```bash
mise run skill-bench -- --out <dir> [--runs 3] [--concurrency 4] [--variant <SKILL.md>]... <skill>...
```

- 結果は `<dir>/<時刻>/` に書く。`<skill>/eval-<id>-<name>/<構成>/run-<n>/` に transcript・`grading.json`・`timing.json`・作業ディレクトリの写し（`sandbox/`）が、`<skill>/benchmark.json`・`benchmark.md` に集計が、`summary.md` に SKILL ごとの合格率・時間・token・費用（omp の換算）の表と、失敗・除外した run がある。
- `--variant` は SKILL.md の差し替え版で、frontmatter の `name` の SKILL を置き換えて with_skill を測る。
- run の作業ディレクトリは `/tmp` に作る。user・GitHub・Orca には届かない前提で、`gh`・`orca` は記録だけする shim に置き換え、送る文は `outputs/messages.md` に書かせる。それ以外のコマンドは止めていないので、本物に作用する eval を足すときは shim を足す。
- 入れてある kstack の SKILL を探して読んだ baseline の run は、採点せずに除外して `summary.md` に書く。

## evals の形

evals は repo root の `evals/<skill>/` に置く（`evals.json` と fixture の `files/`）。`skills/` の下に置くと、期待する答えまで `bunx skills add` で各 repo に配られるため。

`evals.json` は skill-creator の `references/schemas.md` の形に、次の 2 つを足す。

- `name`: 結果のディレクトリ名（`eval-<id>-<name>`）
- `setup`: 作業ディレクトリで実行する bash（`git init` や、変更を残すための編集）。`$EVAL_FILES` で、その SKILL の `evals/<skill>/files` を指せる

`files` には `evals/<skill>/` からの相対 path でディレクトリだけを並べ、中身を作業ディレクトリに写す。`expectations` は、出力・transcript・作業ディレクトリの git の状態から判定できるものだけにする。
