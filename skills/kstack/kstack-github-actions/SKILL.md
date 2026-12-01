---
name: kstack-github-actions
description: GitHub Actions の workflow（.github/workflows/*.yml）や composite action を書く・修正する・レビューするときの規約。job の runs-on は ubuntu-slim を既定にし、Docker を使う job、slim で 15 分以内に終わらない job、5 GB の RAM に収まらない job だけを ubuntu-latest にすること、actions/cache の restore・save と key の組み立てを composite action に切り出すことを扱う。CI の job の追加、lint・テスト・build の job の新設、キャッシュの追加、runner の見直し、actions.lock で action の版を固定するとき、レビュー指摘への対応でも発火させる。
---

# kstack-github-actions

[GitHub Actions](https://docs.github.com/actions) を書くときの規約。理由を理解した上で適用すること。

## actions は版の tag で書き、actions.lock で固定する

`uses:` は版の tag で書き、commit の hash は書かない。mise の `"github:github/gh-actions-lock"` に `bin = "gh-actions-lock"` を指定し、`gh-actions-lock` で `.github/workflows/actions.lock` を生成して commit する。repo 内の composite action は `$/.github/actions/<名前>` で呼ぶ。

lock の導入手順には、手元と CI の検証を両方含める。手元では token 不要の `gh-actions-lock --verify-local` を mise の lint task と hook に置き、CI では `GH_TOKEN: ${{ github.token }}` を渡して `gh-actions-lock --verify` を実行する。依存更新時の lock の再生成は Renovate の `github-actions` manager に任せ、`postUpgradeTasks` は足さない。

```yaml
# Bad: workflow に hash を書く
- uses: actions/checkout@08eba0b27e820071cde6df949e0beb9ba4906955 # v4

# Good: workflow は tag で書き、lock が hash を持つ
- uses: actions/checkout@v7.0.1
```

なぜ: workflow の tag で版を読めるまま、`actions.lock` が composite action 内の外部 action まで固定する。workflow と lock がずれれば CI の `--verify` が失敗する。

## job は ubuntu-slim で動かし、slim で動かない job だけ ubuntu-latest にする

`runs-on` は `ubuntu-slim` を既定にする。依存の install や lint・build を含む job も、slim で動くなら slim にする。`ubuntu-latest` に置くのは、次のどれかに当たる job だけにする。

- Docker を使う job（`docker build`・`docker run`、job の `container:`・`services:`、`action.yml` の `runs.using` が `docker` の action）
- slim で走らせると 15 分以内に終わらない job（1 vCPU なので、標準の runner での所要時間では判断しない）
- 5 GB の RAM に収まらない job

```yaml
# Bad: slim で動く job に、標準の runner を割り当てている
lint:
  runs-on: ubuntu-latest
  timeout-minutes: 10
  steps:
    - uses: actions/checkout@v7.0.1
    - uses: jdx/mise-action@v5
      with:
        install_args: "bun node"
    - run: bun ci
    - run: bun run lint

# Good: steps はそのままで、runner だけを替える
lint:
  runs-on: ubuntu-slim
  timeout-minutes: 10
```

```yaml
# Good: Docker を使う job は slim で動かないので、標準の runner に置く
build-image:
  runs-on: ubuntu-latest
  timeout-minutes: 15
  steps:
    - uses: actions/checkout@v7.0.1
    - run: docker build -t app .
```

なぜ: ubuntu-slim は標準の runner より分単価が安い。slim で動かない原因は、1 vCPU・5 GB RAM の unprivileged な container で動くこと（Docker の daemon が無く、特権の要る操作もできない）と、job が `timeout-minutes` に関係なく 15 分で打ち切られることに限られるので、それに当たらない job は slim に載せる。

## キャッシュの restore・save は composite action に切り出す

`actions/cache/restore`・`actions/cache/save` と `key`・`restore-keys` を workflow の job に直接書かない。`.github/actions/<name>/action.yml` の composite action にまとめ、job からは 1 step で呼ぶ。save を job の最後に置く必要があるなら、1 つの action に `mode` input（`restore` / `save`）を持たせて 2 回呼び、`mode` がそれ以外なら action を失敗させる。restore 用と save 用の 2 つの action に分けると、key の組み立てが 2 つの action.yml に分かれる。

```yaml
# Bad: job ごとに key の組み立てと restore/save を書き写している
- uses: actions/cache/restore@v6
  with:
    path: node_modules/.cache
    key: task-lint-${{ runner.os }}-${{ runner.arch }}-${{ github.sha }}
    restore-keys: task-lint-${{ runner.os }}-${{ runner.arch }}-
# ...
- if: success()
  uses: actions/cache/save@v6
  with:
    path: node_modules/.cache
    key: task-lint-${{ runner.os }}-${{ runner.arch }}-${{ github.sha }}

# Good: key の規則は 1 つの composite action の中だけに置き、mode で restore と save を切り替える
- uses: $/.github/actions/task-cache
  with:
    name: lint
    mode: restore
# ...
- if: success()
  uses: $/.github/actions/task-cache
  with:
    name: lint
    mode: save
```

なぜ: key と restore-keys の prefix は restore と save、job 間で一致していないとキャッシュが黙ってヒットしなくなる。組み立てを 1 か所に閉じ込めれば、job 側は名前と `mode` を渡すだけで済み、規則の変更も 1 か所で終わる。`mode` を誤ったまま両方の step を飛ばすと、キャッシュが効かないまま job が成功する。
