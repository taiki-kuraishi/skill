---
name: kstack-declarative
description: TypeScript・Hono・Nix・Terraform・CI の設定など、コードや設定を書く・修正する・レビューするときの言語をまたぐ規約。構成を宣言的に 1 か所へ並べ、if 分岐・後付けのパッチ（overrideAttrs、substituteInPlace）・shell の手続きで崩さないこと、公式の仕組みで書けることを自前で書かないこと、テストや環境の都合を本番コードの if や切り替え用の環境変数に漏らさないことを扱う。
---

# kstack-declarative

構成（app の middleware と route、package の中身、resource、CI の手順）を書くときの、言語をまたぐ規約。各言語・ツールの細則は個別の SKILL（`kstack-github-actions`、`kstack-vite` など）に従う。

## 構成は 1 か所に宣言的に並べる

構成は、完成形がそのまま読める形で 1 か所に並べる。条件付きの組み立て、出来上がったものへの後付けのパッチ、shell の手続きで形を作らない。

```ts
// Bad: 分岐で middleware の有無が変わり、完成形が実行するまで分からない
const app = new Hono();
if (opts.auth) app.use(authMiddleware);
app.route("/users", users);

// Good: チェーン 1 本で並べる
const app = new Hono().use(authMiddleware).route("/users", users);
```

```nix
# Bad: 出来上がった derivation を後から書き換え、shell で symlink を張る
pkg.overrideAttrs (old: {
  postInstall = old.postInstall + ''
    substituteInPlace $out/etc/conf --replace-fail /usr $out
    ln -s ${cfg} $out/etc/app.conf
  '';
})

# Good: 中身を構造で宣言する
pkgs.linkFarm "app-etc" [ { name = "etc/app.conf"; path = cfg; } ]
```

なぜ: 宣言的に並んでいれば、読む人は 1 か所を見るだけで完成形が分かる。分岐やパッチは、どの条件でどの形になるかを実行して確かめさせ、元の定義が変わったときに黙って壊れる。

## 公式の仕組みで書けることを自前の手続きで書かない

Action・plugin・provider・言語の宣言構文（Terraform の `for_each`、Nix の builder、workflow の `if:`）で書けることを、shell や自前のループで書かない。

```hcl
# Bad: local-exec の shell で作る
provisioner "local-exec" { command = "for b in a b; do gsutil mb gs://$b; done" }

# Good: resource と for_each で宣言する
resource "google_storage_bucket" "this" {
  for_each = toset(["a", "b"])
  name     = each.key
}
```

なぜ: 公式の仕組みは差分の検出・再実行・検証を持つ。自前の手続きはそれを失い、手元で試せない。

## テストや環境の都合を本番コードに漏らさない

テスト用・環境別の差し替えを、本番コードの `if` や切り替え用の環境変数で行わない。差し替えるものは引数や DI で外から渡し、選ぶのは外側の初期化（entry、テストの setup）にする。

```ts
// Bad: 本番の app がテストを知っている
const db = process.env.NODE_ENV === "test" ? createMemoryDb() : createDb(env.DATABASE_URL);

// Good: 外から渡す
export const createApp = (db: Db) => new Hono().use(dbMiddleware(db)).route("/users", users);
// テスト: createApp(createMemoryDb())
```

なぜ: 本番コードの分岐は本番で通らない経路を残し、テストが本番と別の形を検証することになる。
