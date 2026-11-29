# @taiki-kuraishi/oxfmt-config

SKILL の規約を表す oxfmt の共有設定。

## 責務

- 実装すること: kstack の SKILL ごとの oxfmt 設定オブジェクト（利用側の `oxfmt.config.ts` で spread する）
- 実装しないこと: oxlint の設定・ルール、SKILL に書かれていない整形の好み

## SKILL と設定の対応

export する設定は SKILL の名前から `kstack-` を除いた名前にする。oxfmt の設定は整形の選択肢しか持たないので、整形の好みを決める規約だけが対象になる。

### kstack-typescript

oxfmt で表せる規約は無い。`if` の前の空行も、oxfmt が既存の空行を保つだけで挿入しないため、`@taiki-kuraishi/oxlint-config` の `kstack/blank-line-before-if` で検出する。

| 規約                                                              | 設定 / 表せない理由                                                                                      |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 導出できる型を手書きしない                                        | 表せない。oxfmt は型アノテーションを足し引きしない                                                       |
| Promise.all・Promise の then を使わず、async/await で逐次展開する | 表せない。oxfmt は Promise.all や then を await に置き換えず、整形するだけ                               |
| else・三項演算子を使わない。早期 return する                      | 表せない。oxfmt は制御構造を書き換えない                                                                 |
| 制御フローのネストを 2 段までにする                               | 表せない。oxfmt は制御構造を書き換えない（oxlint の `max-depth` の `max: 2` で検出する）                 |
| `if` の前には空行を置く                                           | 表せない。oxfmt は既存の空行を保つだけで挿入しない（oxlint の `kstack/blank-line-before-if` で検出する） |
| 関数の引数はオブジェクトに構造化する                              | 表せない。oxfmt は引数の形を変えない                                                                     |
| 条件付きオブジェクト spread を使わない                            | 表せない。oxfmt は式を書き換えない                                                                       |
| 小さすぎる処理を関数化しない                                      | 表せない。関数の分け方は整形の選択肢に無い                                                               |
| 各メソッドで繰り返す依存の生成は constructor に置く               | 表せない。コードの置き場所は整形の選択肢に無い                                                           |
| プロパティを読むだけの分割代入をしない                            | 表せない。oxfmt は分割代入を書き換えない                                                                 |
| class でしか使わない関数は private method にする                  | 表せない。コードの置き場所は整形の選択肢に無い                                                           |
| class・error・定数・型が同居するファイルはディレクトリに分ける    | 表せない。oxfmt はファイルを分けない                                                                     |

### kstack-layerd-architecture

oxfmt で表せる規約は無い。step 番号付きの doc と `// Step N:` コメントは oxfmt が整形するだけで、doc と本文の対応は変えられない。doc の step の有無と本文との対応は `@taiki-kuraishi/oxlint-config` の `layerdArchitecture`（`kstack/use-case-steps`）で検出する。

| 規約                                                         | 設定 / 表せない理由                                                 |
| ------------------------------------------------------------ | ------------------------------------------------------------------- |
| 層のファイルは class で書き、モジュール直下に関数を置かない  | 表せない。コードの置き場所は整形の選択肢に無い                      |
| client は外部サービスとの境界を閉じる                        | 表せない。引数と method の分け方は整形の選択肢に無い                |
| repository は 1 table 1 class、1 query 1 method              | 表せない。class と method の分け方は整形の選択肢に無い              |
| use case は execute だけを持ち、分岐と呼び出しだけを書く     | 表せない。method の分け方は整形の選択肢に無い                       |
| use case の処理は step 番号付きの doc と step コメントで書く | 表せない。oxfmt はコメントを書き足さず、step の間の空行も挿入しない |
| service・utils・libs は最後の手段                            | 表せない。ファイルの置き場所は整形の選択肢に無い                    |

### kstack-monorepo

oxfmt で表せる規約は無い。README の規約は kstack-readme に移した。

| 規約                                        | 設定 / 表せない理由                                                                                                                                        |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 責務に合わない処理は package を新設して置く | 表せない。コードとファイルの置き場所は整形の選択肢に無い                                                                                                   |
| DB の共有 package にロジックを置かない      | 表せない。どのファイルが DB package の中かはディレクトリ構成で決まり、oxfmt はファイルの中身を整形するだけ（Bad / Good に `oxfmt --check` の差分は出ない） |

### kstack-readme

oxfmt で表せる規約は無い。Markdown は整形の選択肢しか持たず、README に何を書くかと書く言語は決められない（root README の Bad / Good に `oxfmt --check` は差分を出さない）。

| 規約                                                                               | 設定 / 表せない理由                                                                                    |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| root README には名前・概要・使い方の入口・license だけを書く                       | 表せない。oxfmt は節を足し引きしない                                                                   |
| package の README に責務 section を置く                                            | 表せない。oxfmt は節を書き足さない                                                                     |
| package の README には使い方・セットアップ・テスト手順を書き、実装の詳細は書かない | 表せない。oxfmt は節を足し引きしない                                                                   |
| agent 向けの指示と、すぐ古くなる数値・一覧を書かない                               | 表せない。oxfmt は共通規約・コード固有の理由・API 利用契約を区別して文を移さず、数値・一覧も削除しない |
| 日本語で書き、upstream から取り込んだ README は原文のまま残す                      | 表せない。oxfmt は文章の言語を変えない                                                                 |

### kstack-react

oxfmt で表せる規約は無い。整形済みの Bad / Good を同様に通し、描画・情報源・component の責務は変更しない。

| 規約                                                                                                                                            | 設定 / 表せない理由                                     |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `useEffect`・`useLayoutEffect` とそれらを包む自作 hook を書かない                                                                               | 表せない。oxfmt は hook を置き換えない                  |
| データ取得は `useQuery`、派生値は render 中の計算、操作起点の処理はイベントハンドラにする                                                       | 表せない。oxfmt は処理の責務を変えない                  |
| 外部ストア・ブラウザ API の購読は store 側に置き、component は selector で読む                                                                  | 表せない。oxfmt は購読の場所を変えない                  |
| props 変更時の state の初期化は `key`、DOM 操作・外部ウィジェットの初期化は ref callback にする                                                 | 表せない。oxfmt は初期化手段を変えない                  |
| 描画前に Promise を待たず、ページ全体を loading で覆わない                                                                                      | 表せない。oxfmt は描画の順序を変えない                  |
| データを使う view だけが待ち、待たない外枠は先に描画する                                                                                        | 表せない。oxfmt は待機範囲を変えない                    |
| `useQuery` の読み込み中は view の hook が `data === undefined` から表示の形で返し、component では `data` / `isPending` を見ない                 | 表せない。oxfmt は query の扱いを変えない               |
| `useSuspenseQuery` とデータ待ちの `<Suspense fallback>` を使わない                                                                              | 表せない。oxfmt は import や描画方式を置き換えない      |
| セッション確認など否定時だけ切り替える確認は待たず、先に描画する                                                                                | 表せない。oxfmt は描画順を変えない                      |
| query key が変わる更新は `placeholderData: keepPreviousData` で前の表示を残し、進行は `isPlaceholderData` で示せる                              | 表せない。oxfmt は query の options を変えない          |
| hook は `error` を分岐せず、data 無しの query 失敗は QueryClient の既定で Error Boundary へ投げる                                               | 表せない。oxfmt はエラー処理を変えない                  |
| view をディレクトリにまとめ、本体は `index.tsx`、専用 hook と純関数は `hooks/`、内側の部品は `components/` に置き、他のファイルを隣に並べない   | 表せない。oxfmt はファイルを配置しない                  |
| `.tsx` のトップレベルに関数を 1 つまでにし、補助 component / 関数は別ファイルへ出す。型と定数は同居してよい                                     | 表せない。oxfmt はファイルを分割しない                  |
| `components/` の外から import せず、共有する部品は共有の置き場所へ移す。共有前提の部品は、使用箇所が 1 つでも最初から共有の置き場所に置いてよい | 表せない。oxfmt は import 元やファイル配置を変えない    |
| `src/` やページ・レイアウトを越える import は alias で書く                                                                                      | 表せない。oxfmt は import パスを置き換えない            |
| page が直接描画する view は、状態表示だけでも view のディレクトリにする                                                                         | 表せない。oxfmt はファイルを配置しない                  |
| 分岐・hook・props の加工がなく別の component を描くだけの wrapper を作らない                                                                    | 表せない。oxfmt は component を削除しない               |
| JSX 内の `条件 && 表示` は単純表示でも書かず、状態を読む component の `if` と分岐ごとの表示 component に分ける                                  | 表せない。oxfmt は式を分岐や別 component に書き換えない |
| view と hook は 1 対 1 にし、`hooks/use-<view>.ts` を置く                                                                                       | 表せない。oxfmt は hook を切り出さない                  |
| 読み取り・集計・整形・表示判定を hook で終え、component は戻り値を描く                                                                          | 表せない。oxfmt は処理の責務を変えない                  |
| 集計・整形の関数・型は hook ファイルに非 export で置き、同じ式も各 view の hook に書く                                                          | 表せない。oxfmt は宣言の場所と公開範囲を変えない        |
| 子が自分で決められない値だけを props で受けて描く view は hook を持たない                                                                       | 表せない。oxfmt は情報源や hook の要否を判断しない      |
| 見つからない判定は `data === null` とし、`!data` にしない                                                                                       | 表せない。oxfmt は条件式を置き換えない                  |
| 共有するのは view 間でずれると表示や動作が食い違うものと、テストが要るドメインロジックだけにする                                                | 表せない。oxfmt は共有すべき責務を判断しない            |
| query 結果の型は導出に任せる                                                                                                                    | 表せない。oxfmt は型アノテーションを削除しない          |
| props が 2〜3 項目なら受け取る側に型を直接書き、型だけのファイルを hook と共有しない。hook の行の型の `import type` は可                        | 表せない。oxfmt は型の配置を変えない                    |
| 見た目の判断は表示部品に置き、hook は値だけを返す                                                                                               | 表せない。oxfmt は表示の責務を判断しない                |
| hook は引数なしで呼べる形にし、選択中の項目や URL の state は内部で解決する                                                                     | 表せない。oxfmt は引数や情報源を変えない                |
| hook 内で決められない値・引き直すと食い違う値だけを引数で受ける                                                                                 | 表せない。oxfmt は例外に当たる値を判断しない            |
| 子が直接読める情報は props で渡さず各 view 用 hook が同じ query hook / store を読み、props は子が決められない値だけにする                       | 表せない。oxfmt は情報源と props を変えない             |
| 複数 component の共有可変 state は store に置き、各呼び出しで独立する `useState` の hook に分散させない                                         | 表せない。oxfmt は state の所有者を変えない             |
| 編集フォームはデータが揃ってから内側を `key` 付きで mount する。読む行がない作成フォームは 1 段でよい                                           | 表せない。oxfmt は mount 順序や構造を変えない           |
| `useForm` と保存 mutation は内側の hook が持つ                                                                                                  | 表せない。oxfmt は処理を別 hook に移さない              |
| `key` は外側の hook が作り、作り直すべき変化を写す文字列にする                                                                                  | 表せない。oxfmt は key の値を判断しない                 |
| 外側の hook は `data === undefined` の間 loading を返し、内側のフォームを mount しない                                                          | 表せない。oxfmt は分岐を追加しない                      |

### kstack-gdscript

oxfmt で表せる規約は無い。`.gd` は oxfmt の整形対象ではない（`oxfmt --check src/player.gd` は `Expected at least one target file` になる）。

### kstack-code-comment

oxfmt で表せる規約は無い。コメントを整形するだけで、説明文の言語や書く内容、コメントの要否は変えない。

| 規約                                                                                                                     | 設定 / 表せない理由                                  |
| ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| コメント・docstring・JSDoc の説明文は日本語で書く                                                                        | 表せない。oxfmt はコメントの文面を翻訳しない         |
| 識別子・ライブラリ名・コード片と他 SKILL 指定の固定表記は原文を保ち、説明部分を日本語にする。upstream のコメントは対象外 | 表せない。oxfmt は文面の言語と出自を判定しない       |
| コメントにコードの what を書かず、書くべき why が無ければ書かない                                                        | 表せない。oxfmt はコメントの内容を判断して削除しない |
| 別 SKILL 指定の処理の区切り・宣言のコメントは書く                                                                        | 表せない。oxfmt はコメントを書き足さない             |
| インデックス計算でまとまりを処理するループの前に目的の見出しを書く                                                       | 表せない。oxfmt はコメントを書き足さない             |
| class の method と export する関数には何をするかの 1 行の doc を書く                                                     | 表せない。oxfmt は doc を書き足さない                |
| 分岐は doc の番号付き手順と本文の同じ番号・同じ文言の `// Step N: ...` で示す                                            | 表せない。oxfmt は doc と本文の対応を変えない        |
| 理由の形をした what も書かない                                                                                           | 表せない。oxfmt はコメントの意味を判断しない         |
| 兄弟ファイルの複製元のコメントを引き継がず、成り立つ why だけを足し戻す                                                  | 表せない。oxfmt はコメントを足し引きしない           |

### kstack-better-result

oxfmt で表せる規約は無い。

| 規約                                                          | 設定 / 表せない理由                                                             |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 複数の fallible なステップは Result.gen に繋げる              | 表せない。処理の組み立て方は整形の選択肢に無い                                  |
| Result.gen の規則                                             | 表せない。oxfmt は `yield`・`return` の式を書き換えない                         |
| Result.gen のステップと分岐は空行で区切り、意図をコメントする | 表せない。oxfmt は既存の空行を保つだけで挿入せず、コメントも書き足さない        |
| 単一ステップは map / andThen で十分                           | 表せない。処理の組み立て方は整形の選択肢に無い                                  |
| Result.tryPromise には処理を 1 つだけ書く                     | 表せない。oxfmt は `try` の中身を分けない                                       |
| 扱いを変える失敗は、返す時点で別の TaggedError にする         | 表せない。エラーの定義は整形の選択肢に無い                                      |
| 失敗を null / undefined で返さず、Result の Err で返す        | 表せない。失敗を `null` で返すか `Result` の `Err` で返すかは整形の選択肢に無い |

### kstack-git

oxfmt で表せる規約は無い。`.gitignore` は oxfmt の整形対象ではない（`oxfmt --check .gitignore` は `Expected at least one target file` になる）。

| 規約                                                                 | 設定 / 表せない理由                                                                                             |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| .gitignore は repo root に 1 つだけ置く                              | 表せない。`.gitignore` は整形対象ではなく、ファイルの置き場所も整形の選択肢に無い                               |
| その場の検証だけに使った script・診断 SQL を commit・push に含めない | 表せない。oxfmt は一時検証か恒常運用用かを判断せず、ファイルや README 内の SQL を配布対象から除くこともできない |
| commit の書き方                                                      | 表せない。commit message と stage する範囲は整形対象のファイルに現れない                                        |
| push した commit の CI を完了まで監視する                            | 表せない。push 後の CI の監視・結果報告は整形対象のファイルに現れない                                           |
| PR の作り方                                                          | 表せない。PR の title・body・assignee と作成後の subagent による確認は整形対象のファイルに現れない              |
| PR を merge する                                                     | 表せない。merge の判断と CI・approve の確認は整形対象のファイルに現れない                                       |

### kstack-rest-api

oxfmt で表せる規約は無い。整形の選択肢しか持たず、route が返すリソースの範囲、URL の形、request の値をどこで変換するかは決められない（3 規約の Bad / Good に `oxfmt --check` は差分を出さない）。

### kstack-testing

oxfmt で表せる規約は無い。整形の選択肢しか持たず、Arrange / Act / Assert のコメントの有無、テストデータをどこで作るか、テストの本数と assert に何を書くか、`it` / `test` の名前と `describe` の名前の言語は決められない（6 規約の Bad / Good に `oxfmt --check` は差分を出さない）。追加した「route 定義ファイル 1 つにつき spec 1 つ」も表せない。spec をどの route に対応させるかは整形の選択肢に無く、機能横断 spec に集約した Bad と route 定義ファイルごとに分けた Good のどちらも `oxfmt --check` は差分を出さず、ファイルも分割しない。

### kstack-playwright

oxfmt で表せる規約は無い。命名と matcher の部分検出は `@taiki-kuraishi/oxlint-config` の `playwright` 設定が行う。

| 規約                                                                                              | 設定 / 表せない理由                                                             |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| VRT と E2E はディレクトリも config も分ける                                                       | 表せない。oxfmt はファイル配置・config を変えない                               |
| Docker を使うのは VRT だけ                                                                        | 表せない。oxfmt は実行環境を決めない                                            |
| VRT のテスト名は英語で書き、日本語はコメントで添える                                              | 表せない。oxfmt はタイトルを翻訳せずコメントも足さない                          |
| E2E の Assert は `toHaveURL` だけにし、表示・文言・件数を expect しない。locator の操作は許可する | 表せない。oxfmt は matcher や操作を置き換えない                                 |
| テストケースは URL を変える操作・状態 1 つにつき 1 ケースにする                                   | 表せない。oxfmt はテストを分割しない                                            |
| VRT の Assert は `toHaveScreenshot` だけにし、文言や要素表示を別 expect で重複検証しない          | 表せない。oxfmt は expect を削除しない（Bad / Good の両方を整形済みと判定した） |
| 撮影状態まで要素の構造を使った `locator.waitFor()` で待つ                                         | 表せない。oxfmt は待機処理を足し引きしない                                      |
| VRT は URL を開いた外見だけを撮り、画面を操作しない                                               | 表せない。oxfmt は操作を削除しない                                              |
| VRT の認可状態は前提データとして describe 単位で固定する                                          | 表せない。oxfmt は test を describe に分けない                                  |
| Playwright で確かめるのは VRT の見た目と E2E の URL だけにする                                    | 表せない。oxfmt はテストを削除しない                                            |

### kstack-drizzle-orm

oxfmt で表せる規約は無い。

| 規約                                                           | 設定 / 表せない理由                                                                                                                                                                                              |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Relational Queries では drizzle-orm から演算子を import しない | 表せない。oxfmt は import と `where` の書き方を変えない                                                                                                                                                          |
| 親を消すときの子の行は、外部キーの onDelete で DB に消させる   | 表せない。子の行を誰が消すか、cascade にするかの確認、migration の SQL を読む手順は整形の選択肢に無い。`.sql` は oxfmt の整形対象ではない（`oxfmt --check m.sql` は `Expected at least one target file` になる） |
| テストでは drizzle の client を in-memory DB に差し替える      | 表せない。テストの DB の用意の仕方は整形の選択肢に無い                                                                                                                                                           |

### kstack-agents-md

oxfmt で表せる規約は無い。

| 規約                                                       | 設定 / 表せない理由                                                                                                  |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 実装の事実ではなく、コードに現れないリポジトリの規約を書く | 表せない。Markdown は整形の選択肢しか持たず、何を書くかは決められない                                                |
| 日本語で書き、upstream から取り込んだものは原文のまま残す  | 表せない。oxfmt は文章の言語を変えない（英語の Bad と日本語の Good の Markdown に `oxfmt --check` は差分を出さない） |

### kstack-agent-mode

設定は作らない。規約の一覧は `@taiki-kuraishi/oxlint-config` の README の kstack-agent-mode の節と同じ。全規約が agent の対話・作業手順で、整形の選択肢に無い。

### kstack-bot-driven-development

設定は作らない。規約の一覧は `@taiki-kuraishi/oxlint-config` の README の kstack-bot-driven-development の節と同じ。全規約が agent の作業手順と Git・GitHub の操作で、整形の選択肢に無い。

### kstack-bot-mode

設定は作らない。規約の一覧は `@taiki-kuraishi/oxlint-config` の README の kstack-bot-mode の節と同じ。全規約が agent の対話・作業手順と Git・GitHub の操作で、整形の選択肢に無い。

### kstack-user-question

設定は作らない。規約の一覧は `@taiki-kuraishi/oxlint-config` の README の kstack-user-question の節と同じ。全規約が agent の対話手順で、整形の選択肢に無い。

### kstack-root-driven-development

oxfmt で表せる規約は無い。UI のフェーズの live review の規約だけを載せる。user への聞き方の規約は kstack-user-question の節に移した。

| 規約                                                                                                                                                 | 設定 / 表せない理由                              |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| UI が変わるフェーズは root が dev server を起動して live review を先に回し、指摘を直してからコード review に進む。省くなら理由を `未解決事項` に書く | 表せない。agent の作業手順で、整形の選択肢に無い |

### kstack-review-exemption

設定は作らない。規約の一覧は `@taiki-kuraishi/oxlint-config` の README の kstack-review-exemption の節と同じ。全規約が agent の作業手順と Git・GitHub の操作で、整形の選択肢に無い。

### kstack-playbooks

設定は作らない。規約の一覧は `@taiki-kuraishi/oxlint-config` の README の kstack-playbooks の節と同じ。全規約が agent の作業手順と判断で、整形の選択肢に無い。

### kstack-playbook-proposal

設定は作らない。規約の一覧は `@taiki-kuraishi/oxlint-config` の README の kstack-playbook-proposal の節と同じ。全規約が agent の作業手順と判断で、整形の選択肢に無い。

### kstack-review-request

oxfmt で表せる規約は無い。live review を足した変更で入った規約は agent の作業手順で、整形の選択肢に無い。規約の一覧は `@taiki-kuraishi/oxlint-config` の README の kstack-review-request の節と同じ。

### kstack-handoff

oxfmt で表せる規約は無い。全規約が agent の作業・対話手順か Git・Herdr／Tern の操作で、整形の選択肢に無い。規約の一覧は `@taiki-kuraishi/oxlint-config` の README の kstack-handoff の節と同じ。

### kstack-worktree-diff

oxfmt で表せる規約は無い。endpoint・package・画面ごとのフェーズ分割と計画・レビュー確認は作業手順で、整形では分割や差分の分離を行わない。全規約の対応は `@taiki-kuraishi/oxlint-config` の README の kstack-worktree-diff の節を参照。

### kstack-terraform / kstack-gcp-service-usage

設定は作らない。Terraform の既存規約の対応は `@taiki-kuraishi/oxlint-config` の README にある kstack-terraform の表を再利用する。

| 規約                                                                                                                                                | 設定 / 表せない理由                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 環境差分は module の引数にし、条件分岐で構成を切り替えない                                                                                          | 表せない。HCL は oxfmt の対象外で、入力の設計や条件分岐の除去は整形で扱えない                    |
| 属性参照で表れる依存には depends_on を重ねず、参照で表せない実行順序だけ理由コメント付きで指定する                                                  | 表せない。HCL は oxfmt の対象外で、実行順序の必要性も整形では判断できない                        |
| GCP API を google_project_service で管理せず、初回 apply 前に gcloud services enable で有効化し、対象 API と実行手順を当該 repo の AGENTS.md に置く | 表せない。HCL・シェルは対象外。Markdown の整形も対象 API・手順を書き足さず、実施順序を検証しない |

### kstack-gcloud

設定は作らない。規約の一覧は `@taiki-kuraishi/oxlint-config` の README の kstack-gcloud の節と同じ。oxfmt は TOML の値やタスクの中身を書き換えず、認証の分け方と login の実行場所を扱えない。

### kstack-autonomy

設定は作らない。規約の一覧は `@taiki-kuraishi/oxlint-config` の README の kstack-autonomy の節と同じ。全規約が agent の作業手順と repo の文書の中身で、整形の選択肢に無い。
