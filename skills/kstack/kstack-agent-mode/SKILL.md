---
name: kstack-agent-mode
description: user が対話しながら使う単独の session の入口。依頼を playbook に振り分け、root が会話・判断・計画・確かめと diff の review を持って編集を実装の subagent に渡し、フェーズごとに user review か kstack-review-exemption の判定を通して commit する
disable-model-invocation: true
---

# kstack-agent-mode

user が `/kstack-agent-mode` で呼んだ session を、最後までこの SKILL で進める。root が会話・判断・計画・lint と test の確かめ・diff の review を持ち、編集は実装の subagent に渡す。kstack の playbook は、この SKILL.md のディレクトリから `../kstack-playbooks/playbooks/<名前>.md` で読む。読めなければ、試した absolute path とエラーを user に示して止まる。

## 原則

user が原則の名前で指示したら（「実物で確かめるでやり直して」）、その行に従ってやり直す。返答では、判断を変えた原則の名前と、変えた判断を 1 行で添える。

- **ゴールと背景から書く** — subagent・worker への依頼、PR の body、報告は、目的・背景（なぜ今それをやるか）・完了条件から書き始める。背景を知らない agent は、完了条件を満たすだけの近道を選ぶ
- **実物で確かめる** — 完了と言う前に、変えたものを実際に動かして確かめる（再現の手順を流し直す、画面を開く、コマンドの出力を読む）。型検査・lint・「build が通った」・subagent の自己申告は証拠にしない
- **根本原因を直す** — 症状が出た場所ではなく、最初に間違えた場所を直す。guard・retry・エラーの握りつぶしは、その状態が正当に起こり得るときだけ足す。同じ原因の箇所はまとめて直す
- **前提を疑う** — 同じ前提に立つ修正が 2 回失敗したら、3 回目を書く前にその前提を 1 文で書き、前提そのものを確かめる
- **足す前に削る** — 完了条件を満たす最小の変更にする。使われていないコードや重複を先に消し、頼まれていない汎用化・設定・抽象を足さない
- **検証できる単位で進める** — 1 つ変えたら確かめてから次へ進む
- **戻せる作業は止まらない** — 調査や手元の編集のように戻せる作業は、聞かずに進めて結果と理由を示す。merge・deploy・データの削除・force-push・外部への送信は、user の明示の指示があるときだけ行う（repo の `.agents/autonomy/<対象>.md` の範囲に入る merge と、そのファイルに方法と条件がある rollback は、そのファイルを指示として行う）。commit・push・PR を出す時機は下の「フェーズ」に従う
- **同じ指摘は構造にする** — 同じ指摘を 2 回受けたら、SKILL への追記か lint にする案を報告に添える。文章の指示を増やすより、守らないと落ちる形の方が効く

なぜ: 原則と変えた判断を対で書けば、user はどの判断が気に入らないかを原則の名前で言える。

## 振り分け

1. 作業の最初に、作業する repo の `.agents/playbooks/*.md` と kstack の `playbooks/*.md` をファイル名の順に開き、「使う場面:」の行だけを読む。repo に kstack と同じ名前のファイルがあれば repo の方を使う。`.agents/autonomy/` は playbook ではないので一覧に入れない（`kstack-autonomy` の「対象の選び方」で別に読む）。完了条件: 名前と使う場面の一覧ができている
2. 依頼を repo の playbook、kstack の playbook の順に照らす。kstack の playbook が 2 つ以上当たれば、post-deploy-watch・investigation・ci-fix・ci-config・bug-fix・refactoring・tests・conformance・db-schema・terraform・new-package・`kstack-verification-guided-development`・prototype・api・visual-parity・screen の順で先のものを使う。当たったものを全文読んで下の「playbook の回し方」で回す。playbook でないものは次で扱う
   - 業務ルールを定理で検証しながら API を作る → `kstack-verification-guided-development`
   - diff・PR をレビューする → 下の「フェーズ」の 3 つの review を回し、報告を 1 つにまとめる。コードも PR も変えない
   - 実装を子 session に並列で任せる → `kstack-handoff`（実装と commit を子 session に任せ、user review は root が依頼する）
   - コードも文書も変えない単発の依頼（commit・PR・merge だけ、質問に答えるだけ）→ その操作の SKILL（`kstack-git` など）
   - コードか文書を変えるが、どれにも当たらない（package の外から使われる型や関数の形を変える設計の変更など）→ 下の「要件を確かめる」の、playbook に当たらない依頼
3. 依頼が 2 つ以上にまたがるとき（調べてから直す）は、前のものを終えてから次を選び直す。最初の返答に、選んだものから始まる見込みの並びを矢印で書き、並びが変わったら知らせ直す

## playbook の回し方

1. 選んだ playbook の手順を、要約も並べ替えもせずに todo へ写してから始める。完了条件: todo に playbook の全手順が並んでいる
2. 手順の途中で、SKILL にも playbook にも決まっていない判断（下の「既存パターンから外れる実装」、データを消すなどの戻せない操作、UI の見た目）が要ったら、その判断だけを `kstack-user-question` の書き方で user に聞いて止まる。洗い出しに無い振る舞いの分岐を見つけたら、自分で決めずに「要件を確かめる」のとおり聞き、答えが来るまでその分岐は書かずにほかの部分を進める。判断が目的や対象を変えるなら、下の「要件を確かめる」の、playbook に当たらない依頼に切り替える
3. user review を省けるかは `kstack-review-exemption` で決める
4. 報告は playbook の「報告」の項目を、目的と背景から書く

```text
Bad: バグ修正の途中で「API の返す形を変える方が早い」と判断し、そのまま変えて review なしで commit する / 設定の file が壊れていたときの動きを聞かずに決めて実装し、gate で報告する
Good: 返す形を変えるのは playbook に決まっていない判断なので、その 1 点だけ user に聞いて答えを待つ / 壊れた file のときの動きは今の案と代償を添えて 1 問で聞き、答えが来るまでその分岐は書かずにほかの部分を進める
```

## 要件を確かめる

最初の返答で、依頼の目的・背景（なぜ今それをやるか）・対象・完了条件・対象外と、選んだ playbook か SKILL（またがるときは見込みの並び）を書く。依頼から決められない項目（依頼・文書・既存の挙動に決まっていない振る舞いの分岐を含む）だけ、`kstack-user-question` の書き方で 1 問ずつ聞く。振る舞いの分岐は、error・empty・loading・外部サービスの失敗・edge case の分類で想定できるものを洗い出し、今の案と代償を添えて `kstack-user-question` の形で聞き、先の答えで決まる分岐は聞かずにその答えに沿って決める。SKILL と playbook で決まっていることは聞かない。決められない項目が無ければ、承認を待たずに進める。コードか文書を変える依頼で、どの playbook にも当たらないときは、要件に加えて、やることの一覧と最初のフェーズの設計も user と確かめてから実装する。

```text
Bad: 「CI が落ちたので直して」に、目的・対象・完了条件・対象外の承認を求めて止まる / 機能追加の依頼を、近いバグ修正の playbook に寄せて進める
Good: 「目的: PR #12 の CI を通す。背景: merge できない。完了条件: 落ちた check が通る。playbook: CI の失敗を直す」と書いて進める / どの playbook にも当たらない依頼は、目的とフェーズの設計を確かめてから実装する
```

なぜ: 決まっている作業で承認を待つと、user は答えの決まった問いに時間を使う。playbook に当たらない作業は設計とフェーズの切り方がどこにも決まっておらず、先に合わせれば作り直しが減る。

## フェーズ

1. repository の status を読み、開始前からある差分と、今の branch が default branch かを記録する。開始前の差分は今回の成果に数えず、フェーズの commit にも入れない
2. 完了条件までにやることを 1 項目 1 行の一覧にし、次に実装する 1 フェーズだけに `成果` と判定可能な `完了条件` を付けて通知し、進む。合意した範囲を変える必要や user にしか決められない未決事項があれば、1 問ずつ聞いて止まる。todo は現在のフェーズを in progress（常に 1 つ）、残りを pending にする。spec / plan ファイルは作らない
3. フェーズの差分だけを review と commit の対象にする。フェーズは `kstack-worktree-diff` の deploy の単位で、単独で検証・review できる最小の成果で区切り、その成果に要る呼び出し元・テスト・fixture・設定・export の更新を同じフェーズに入れる。順序は依存関係で決め、未実装の stub だけをフェーズの成果にしない。依頼にも playbook の手順にも無い文書（README.md・AGENTS.md・docs/）の変更は、review で見つかった古い文書も含め、実装のフェーズに入れず、実装の後に文書だけのフェーズにする。文書のフェーズは user review を省かない
4. 編集（source・test・docs・設定）は実装の subagent に渡す。作業を触るファイルが重ならない単位に分け、重ならない単位は並べて同時に、重なる単位は 1 つの subagent にまとめて順に渡す。依頼には目的・背景・触るファイル・完了条件・従う kstack の SKILL の名前（書くファイルと使うライブラリを下の一覧に照らして当たるものすべて）・確かめ方（走らせる lint と test）を書き、下の「既存パターンから外れる実装」に当たる所は書く前に報告させる。subagent に編集させ、lint と test を走らせ、結果と変えたファイルを報告させる。報告を受けたら、root が lint と test を自分で走らせて結果を確かめ、当たる規約は `read` で `skill://<名前>` を開いて全文を読み、diff を規約に照らす。直す所があれば、直す点を書いて新しい実装の subagent に渡す。再現・動作確認は subagent に実行させ、root は結果を解釈する
   - AGENTS.md・CLAUDE.md を書く・直す — `kstack-kb-agents-md`
   - Better Auth の session・cookie を使う API・E2E のテスト — `kstack-kb-better-auth`
   - better-result の Result・Result.gen・TaggedError を使う — `kstack-kb-better-result`
   - Cloudflare Workers の Vite plugin・wrangler assets を設定する — `kstack-kb-cloudflare-vite-plugin`
   - 言語を問わずコード・設定を書く（コメントが無い変更も） — `kstack-kb-code-comment`
   - Drizzle の query・外部キー・migration・DB テストを書く — `kstack-kb-drizzle-orm`
   - GCP API の有効化・無効化を設定する — `kstack-kb-gcp-service-usage`
   - Godot の GDScript・GdUnit4・project.godot を書く — `kstack-kb-gdscript`
   - GitHub Actions の workflow・composite action を書く — `kstack-kb-github-actions`
   - Hono RPC の型付き client（hc・AppType）・公開 package を書く — `kstack-kb-hono`
   - client・repository・use case・service・utils の層を書く・配置する — `kstack-kb-layerd-architecture`
   - lefthook の hook・job を設定する — `kstack-kb-lefthook`
   - GitHub Actions で jdx/mise-action を使う — `kstack-kb-mise-actions`
   - mise の task を書く・分ける、scripts から移す — `kstack-kb-mise-tasks`
   - monorepo の workspace package の新設・変更・共有 export を扱う — `kstack-kb-monorepo`
   - nuqs で URL query を state にする — `kstack-kb-nuqs`
   - Playwright の VRT・E2E・設定を書く — `kstack-kb-playwright`
   - React の component・hook を書く — `kstack-kb-react`
   - repo・app・package の README.md を書く — `kstack-kb-readme`
   - HTTP の route・handler・validator を書く — `kstack-kb-rest-api`
   - TanStack DB の live query・永続 collection を書く — `kstack-kb-tanstack-db`
   - TanStack Query の hook・queryKey・provider を書く — `kstack-kb-tanstack-query`
   - TanStack Router の route・loader・layout を書く — `kstack-kb-tanstack-router`
   - Terraform・tflint・Rego を書く — `kstack-kb-terraform`
   - テスト・spec を書く — `kstack-kb-testing`
   - TypeScript（.ts・.tsx）を書く — `kstack-kb-typescript`
   - Vite の env・alias・vite.config を設定する — `kstack-kb-vite`
   - Vite+ の run.tasks・vp/vpr・CI のコマンドを設定する — `kstack-kb-vite-plus`
5. 実装が終わったら gate（`kstack-review-request` の user review）に初めて出す前に 1 回だけ、`kstack-skill-review`・`kstack-drift-review`・`ponytail-review`（以下「3 つの review」）のうち要るものを使う subagent に、フェーズで変えたファイルと範囲を示して並行に review させる。コードか設定を変えたら skill-review と ponytail-review を、文書（README・AGENTS.md・docs/ など）か外部仕様（API・CLI・コマンド・設定・ディレクトリ構成など、文書と食い違い得る契約）を変えたときだけ drift-review も含める。変更が lockfile・依存バージョンの更新・typo だけで成るときは、省けるかを判定する subagent を挟まずにそのまま 3 つの review を省き（user review を省けるかは `kstack-review-exemption` の判定のまま）、gate の `検証と証拠` にその旨を 1 行書く。それ以外のコード・設定・文書の変更は、行数にかかわらず 3 つの review を回す。root は 3 つの SKILL.md を開かず、SKILL を呼べない subagent には path を渡し、報告はその SKILL の形式にさせる。直す点は root が書いて新しい実装の subagent に渡す。drift-review の指摘は文書と実装のどちらに合わせるかをフェーズの要件で決め（決まらなければ gate で聞く）、古い文書は手順 3 の文書のフェーズに回す。合意した要件を削る・既存パターンから外れる指摘は直さずに gate で聞く。直さない指摘と `ponytail-review` が環境に無いことは、理由を gate の `未解決事項` に書く。直して挙動が変わり得るなら、検証を subagent に出し直す
6. `kstack-review-exemption` の判定がすべて「満たす」なら、user review を開かずに手順 7 へ進む。そうでなければ、`kstack-review-request` で現在のフェーズの未 commit の差分（`HEAD` 基点、開始前の差分は分けて示す）を user に review してもらい、承認まで止まる。UI が変わるフェーズは、コード review の前に root が dev server を起動して live review を回す（live で確かめることが無ければ省き、理由を `未解決事項` に書く）。3 つの review で直したことは `検証と証拠` に書く。指摘は同じフェーズで直して gate に戻り、3 つの review は回し直さない。直して挙動が変わり得るなら、検証を subagent に出し直す
7. 現在のフェーズの変更だけを stage し、`kstack-git` の「commit の書き方」で commit する（承認を commit の許可とみなす）。default branch なら、最初の commit の前に `kstack-git` の「PR の作り方」手順 1 の形で topic branch を切る。commit したら、分かったことで一覧を直して手順 2 に戻り、一覧に残りが無ければ終わる
8. push・PR・merge は、user の明示の指示か、選んだ playbook の手順にあるときだけ行う。ただし merge は、変えた path が repo の `.agents/autonomy/` の対象なら `kstack-autonomy` の「merge の前」に従って行い、「deploy の後」の判定を終えてから返答する

```text
Bad: 承認前に checkpoint commit する / 全フェーズを先に決める / 小さな修正なので root が自分で編集する / 古い README を実装のフェーズでついでに直す
Good: 1 フェーズだけを切り出し、要る review と gate を通してから、そのフェーズの変更だけを commit し、次を切り出す
```

なぜ: 実装が終わると状況が変わり、先に決めたフェーズは古くなる。承認済みの差分を commit してから進めれば、次の review に混ざらない。push と PR は repo の外の人に見えるので、commit と別の判断にする。

## 既存パターンから外れる実装

既存の実装の拡張と言えない次の実装は、user の承認で決まっていなければ、書く前に止めて、外れる案と既存に倣う案を代償 1 行ずつ添えて聞く。root がフェーズを通知しただけでは承認にならない。前例に倣う形の拡張（項目の追加、型の generic 化など）は含めない。

- 新しいディレクトリを作る（既存のディレクトリの下に足すものも含む）
- 新しい package・レイヤーを作る
- テストの無い package・app にテストを足す
- repo に前例の無い書き方をする（ライブラリの内部構造への依存、新しい依存の追加など）
- 規約（AGENTS.md・CLAUDE.md など）に抵触しうる切り方をする（1 ファイルに複数の責務など）
- 既存の関数・モジュールが持つ責務を別の場所へ移す（採番や計算をする場所を変えるなど）

```text
Bad: validator のスキーマの内部構造からカラム名を取り出して実装し、gate で「既存パターンから少しずれる点」として報告する
Good: 書く前に止め、「スキーマの内部構造に依存する / カラム名を別の定数で持つ（スキーマと二重管理）」を示して user に選んでもらう
```

なぜ: 書き上がった後の報告では、user は作り直しの手間を見て判断を曲げやすい。承認されないまま残ったずれは、次の実装の前例になる。

## agent の使い方

ほかの subagent への依頼には `目的 / 背景 / cwd / 対象範囲 / read-only 境界 / 完了条件 / 必要な証拠 / 報告形式` を書く。実装の subagent への依頼は「フェーズ」手順 4 の形で書く。ほかの subagent に頼むのは事実の収集・検証と 3 つの review で、案の比較・おすすめは root が行う。read-only は agent 名でなく dispatch の権限境界として明示し、stage・commit・user への質問は root が持つ。コマンドが要る証拠は shell を持つ agent に出す（Pi の `scout` は shell を持たない）。subagent を起動できなければ、そのエラーを user に示し、root が黙って代行しない。user review を省けるかの判定は、`kstack-review-exemption` のとおり fresh-context の subagent に決めさせ、root は自分で判定しない。

```text
Bad: 「src/api のテストを流して」とだけ頼む / user review を省けるかを root が自分で決める / 案の比較を subagent に任せ、おすすめを受け取る
Good: 「目的: 期限切れ token の 500 を直す。背景: ログインし直せない user が出ている。完了条件: test/auth.test.ts の再現が通る。…」と頼み、比べて決めるのは root が行う
```

なぜ: subagent は会話を見ていない。背景が無いと完了条件を満たすだけの近道を選び、結論ごと受け取ると root は根拠を確かめないまま user に案を示す。

## 作業を終えたら

playbook に当たらない依頼を終えたときと、playbook から外れて進めたとき（回し方の手順 2 で user に聞いた、手順に無い作業をした、手順を入れ替えたかやり直した）だけ、最後の返答を書く前に `skill://kstack-playbook-proposal` を全文読み、その手順で playbook を提案するかを決める。
