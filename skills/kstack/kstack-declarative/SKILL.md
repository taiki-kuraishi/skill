---
name: kstack-declarative
description: TypeScript・Hono・Nix・Terraform・CI の設定など、コードや設定を書く・修正する・レビューするときの言語をまたぐ規約。構成を宣言的に 1 か所へ並べ、if 分岐・後付けのパッチ（overrideAttrs、substituteInPlace）・shell の手続きで崩さないこと、公式の仕組みで書けることを自前で書かないこと、テストや環境の都合を本番コードの if や切り替え用の環境変数に漏らさないことを扱う。
---

# kstack-declarative

構成（app の middleware と route、package の中身、resource、CI の手順）を書くときの、言語をまたぐ規約。各言語・ツールの細則は個別の SKILL（`kstack-kb-github-actions`、`kstack-kb-vite` など）に従い、個別の SKILL が手続きを指定するもの（`kstack-kb-gcp-service-usage` の API の有効化など）はそちらを優先する。

## 構成は 1 か所に宣言的に並べる

構成は、完成形がそのまま読める形で 1 か所に並べる。条件付きの組み立て、出来上がったものへの後付けのパッチ、shell の手続きで形を作らない。

```ts
// Bad: 分岐で middleware の有無が変わり、チェーンも切れて完成形が実行するまで分からない
const app = new Hono();

if (opts.auth) {
  app.use(authMiddleware);
}
app.route("/users", users);

// Good: チェーン 1 本で並べる
const app = new Hono().use(authMiddleware).route("/users", users);
```

```nix
# Bad: shell の手続きでディレクトリと symlink を作る
pkgs.runCommand "app-etc" { } ''
  mkdir -p $out/etc
  ln -s ${cfg} $out/etc/app.conf
''

# Good: 中身を構造で宣言する
pkgs.linkFarm "app-etc" [ { name = "etc/app.conf"; path = cfg; } ]
```

なぜ: 宣言的に並んでいれば、読む人は 1 か所を見るだけで完成形が分かる。分岐・パッチ・shell の手続きは、どの条件でどの形になるかを実行して確かめさせ、元の定義が変わったときに黙って壊れる。

## 公式の仕組みで書けることを自前の手続きで書かない

公式の Action・plugin・provider の resource・宣言的な builder（workflow の `if:`、Terraform の `resource`、Nix の builder など）で書けることを、shell や自前のループで書かない。

```hcl
# Bad: local-exec の shell で bucket を作る
resource "terraform_data" "create_buckets" {
  provisioner "local-exec" {
    command = "gcloud storage buckets create gs://acme-uploads gs://acme-exports --location=asia-northeast1"
  }
}

# Good: provider の resource で 1 つずつ宣言する
resource "google_storage_bucket" "uploads" {
  name     = "acme-uploads"
  location = "ASIA-NORTHEAST1"
}

resource "google_storage_bucket" "exports" {
  name     = "acme-exports"
  location = "ASIA-NORTHEAST1"
}
```

なぜ: 公式の仕組みは差分の検出・再実行・検証を持つ。自前の手続きはそれを失い、作ったものを後から変える・消す手順まで自前で書くことになる。

## テストや環境の都合を本番コードに漏らさない

テスト用・環境別の差し替えを、本番コードの `if` や切り替え用の環境変数で行わない。差し替えるものは引数や DI で外から渡し、選ぶのは外側の初期化（entry、テストの setup）にする。

```ts
// Bad: 本番の db の生成がテストを知っている
const openDb = () => {
  if (process.env.NODE_ENV === "test") {
    return createMemoryDb();
  }
  return createDb(process.env.DATABASE_URL);
};

// Good: db は外側の初期化で選んで渡す
/** 渡された db を使う app を組み立てる。 */
export const createApp = (db: Db) => new Hono().use(dbMiddleware(db)).route("/users", users);
// 本番の entry: createApp(createDb(process.env.DATABASE_URL))
// テスト: createApp(createMemoryDb())
```

なぜ: 本番コードの分岐は本番で通らない経路を残し、テストが本番と別の形を検証することになる。
