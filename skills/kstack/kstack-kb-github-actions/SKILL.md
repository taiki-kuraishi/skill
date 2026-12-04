---
name: kstack-kb-github-actions
description: GitHub Actions の workflow（.github/workflows/*.yml）や composite action を書く・修正する・レビューするときの規約。job の runs-on は ubuntu-slim を既定にし、Docker を使う job、slim で 15 分以内に終わらない job、5 GB の RAM に収まらない job だけを ubuntu-latest にすること、actions/cache の restore・save と key の組み立てを composite action に切り出すこと、公式 Action・build plugin・プロジェクトの task で書ける処理を step の run に複数行の shell script で直書きしないことを扱う。CI の job の追加、lint・テスト・build・リリースの job の新設、キャッシュの追加、runner の見直し、actions.lock で action の版を固定するとき、run に条件分岐・複数コマンド・ファイル削除を書きそうなとき、レビュー指摘への対応でも発火させる。
disable-model-invocation: true
---

# kstack-kb-github-actions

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

## run は 1 コマンドに留め、処理は Action か task に書く

公式 Action（`uses:` と `with:`）や build plugin、プロジェクトの task・CLI で書ける処理（条件分岐、リリース・アップロード、後処理のファイル削除など）を、`run:` の複数行の shell script で書かない。条件は step の `if:` に、手順は Action の input か task に置き、`run:` は 1 コマンドの実行に留める。

```yaml
# Bad: 分岐・複数コマンド・後処理を run: に並べている
- run: |
    if [[ -n "$TOKEN" ]]; then
      npx some-cli upload dist --token "$TOKEN"
    fi
    find dist -name '*.map' -delete

# Good: 条件は if:、アップロードは公式 Action、後処理は build の設定か task に置く
- if: env.TOKEN != ''
  uses: some-org/upload-action@v2
  with:
    path: dist
    token: ${{ env.TOKEN }}
```

なぜ: workflow の shell script は手元で動かせず、step が何をするかを読み取りにくい。宣言的に書けば step の意図が Action の名前と input で読め、処理は Action や task の側で検証・再利用できる。
