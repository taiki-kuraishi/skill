# kstack-monorepo

使う場面: monorepo の workspace package（packages/* など）にコードを足す、package を新設する、共有 package の export・依存を変える。

monorepo の workspace package を扱うときの規約。理由を理解した上で適用すること。README の規約は `kstack-readme` を読む。

## 責務に合わない処理は package を新設して置く

既存 package にファイルや export を足す前に、README の責務 section（kstack-readme）と照らす。当てはまらない処理は既存 package に相乗りさせず、責務を名前にした package を新設して置く。

```ts
// Bad: app 間で共有したい URL 正規化を、既にある DB package から export する
// packages/db/src/index.ts
export * from "./schemas";
export * from "./normalize-url"; // URL 解析ライブラリへの依存も DB package に入る

// Good: 責務ごとの package を新設し、DB package は schema と migration に留める
// packages/url/src/index.ts
export const normalizeUrl = (url: string) => {
  /* ... */
};
```

なぜ: app 間で共有するには package に置くしかないが、それは既存 package に入れる理由にならない。相乗りすると、その package に依存する app すべてが無関係な処理と依存ライブラリまで抱え、package 名から中身を推測できなくなる。

責務 section 自体を変えたいときは、コードを足す前に変更案として user の承認を取る。責務 section はコードを足す側が自分で編集できるため、書き換えや「例外」の注記で通すと規約が無いのと同じになる。

## DB の共有 package にロジックを置かない

DB の共有 package が配るのは、schema 定義・migration・DB client の生成（`drizzle()` を呼んで export する）だけにする。repository・transaction adapter・テスト DB helper のように DB を使うロジックは、使う app の repository 層に置く。README の責務 section に repository が書かれていても、それを理由に DB package へ置かない。

```ts
// Bad: DB package が repository と transaction まで export している
// packages/db/src/index.ts
export * from "./schema";
export { createDb } from "./client";
export { UserRepository } from "./repository/user-repository";
export { transaction } from "./transaction";

// Good: DB package は schema と client の生成だけを配り、repository は app に置く
// packages/db/src/index.ts
export * from "./schema";
export { createDb } from "./client";

// apps/api/src/repository/user-repository.ts
import type { Db } from "@acme/db";

export class UserRepository {
  constructor(private readonly deps: { db: Db }) {}
}
```

なぜ: schema と client は全 app で同じものを使う必要があるが、どの query を発行し、どこまでを transaction にするかは各 app の業務の判断になる。DB package に置くと、ある app 専用の query やテスト helper がそこに依存するすべての app に配られ、package の責務が「DB の定義」から「DB を使う処理全般」に広がる。
