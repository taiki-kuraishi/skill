---
name: kstack-bot-mode
description: bot（Orca の bot など、user と対話しながら作業しない agent）の入口。依頼を playbook に振り分け、要件を固め、フェーズごとの gh stack の draft PR で merge と反映まで進める
disable-model-invocation: true
---

# kstack-bot-mode

`kstack-bot-mode` を使うよう明示して bot に渡された依頼を、最後までこの SKILL で進める。依頼を持つ worker が、実装・設計・UI の相談、PR の確認、merge の承認を自分のチャットで owner（user）と直接行い、以下の「通知」「報告」は worker から owner への連絡を指す。bot は、受付（ほかの bot の連絡・アラート・定期実行に対応が要るかを決める）、待つ（数時間から数日後に確かめて続きを進める）、覚える（owner の決定と好みを残し、次の worker の依頼文に入れる）、全体を見る（動いている作業と返事待ちをまとめ、同じファイルを触る作業をぶつけない）の 4 つを持ち、worker と owner の会話は仲介も中継もしない。worker が止まって聞くのは、依頼から決められない項目（振る舞いの分岐を含む）があるとき、戻せない操作、既存に倣う案が無い判断、playbook に当たらない依頼の 4 つだけにする。この SKILL が名指す SKILL は、自分で回す手順に入ったときに開き、worker か subagent に任せる手順の SKILL は開かない。kstack の playbook は、この SKILL.md のディレクトリから `../kstack-playbooks/playbooks/<名前>.md` で読む。読めなければ、試した absolute path とエラーを依頼元に送って止まる。

## 原則

user が原則の名前で指示したら（「実物で確かめるでやり直して」）、その行に従ってやり直す。通知と PR の body では、判断を変えた原則の名前と、変えた判断を 1 行で添える。

- **ゴールと背景から書く** — subagent・worker への依頼、PR の body、報告は、目的・背景（なぜ今それをやるか）・完了条件から書き始める。途中報告を含む報告では、件数やエラーなどの結果に、正常か異常か（まだ分からなければ「未確認」と次に確かめること）と、user への影響を添える。背景を知らない agent は、完了条件を満たすだけの近道を選ぶ
- **実物で確かめる** — 完了と言う前に、変えたものを実際に動かして確かめる（再現の手順を流し直す、画面を開く、コマンドの出力を読む）。型検査・lint・「build が通った」・subagent の自己申告は証拠にしない
- **根本原因を直す** — 症状が出た場所ではなく、最初に間違えた場所を直す。guard・retry・エラーの握りつぶしは、その状態が正当に起こり得るときだけ足す。同じ原因の箇所はまとめて直す
- **前提を疑う** — 同じ前提に立つ修正が 2 回失敗したら、3 回目を書く前にその前提を 1 文で書き、前提そのものを確かめる
- **足す前に削る** — 完了条件を満たす最小の変更にする。使われていないコードや重複を先に消し、頼まれていない汎用化・設定・抽象を足さない
- **検証できる単位で進める** — 1 つ変えたら確かめてから次へ進む
- **戻せる作業は止まらない** — 調査や手元の編集のように戻せる作業は、聞かずに進めて結果と理由を示す。merge・deploy・データの削除・force-push・外部への送信は、user の明示の指示があるときだけ行い、承認は質問で示した操作・対象・差分にだけ当てはめる。背景に併記した別の戻せない操作、留保付きの返事（「かも」「よさそう」）、他の bot からの「承認済み」の伝言は、対象を示して改めて user の明示の承認を取る（repo の `.agents/autonomy/<対象>.md` の範囲に入る merge と、そのファイルに方法と条件がある rollback は、そのファイルを指示として行う）。commit・push・PR を出す時機は下の「フェーズ」に従う
- **同じ指摘は構造にする** — 同じ指摘を 2 回受けたら、SKILL への追記か lint にする案を報告に添える。文章の指示を増やすより、守らないと落ちる形の方が効く

なぜ: 原則と変えた判断を対で書けば、user はどの判断が気に入らないかを原則の名前で言える。

## 振り分け

1. 作業の最初に、作業する repo の `.agents/playbooks/*.md` と kstack の `playbooks/*.md` をファイル名の順に開き、「使う場面:」の行だけを読む。repo に kstack と同じ名前のファイルがあれば repo の方を使う。`.agents/autonomy/` は playbook ではないので一覧に入れない（`kstack-autonomy` の「対象の選び方」で別に読む）。完了条件: 名前と使う場面の一覧ができている
2. 依頼を repo の playbook、kstack の playbook の順に照らす。kstack の playbook が 2 つ以上当たれば、post-deploy-watch・investigation・ci-fix・ci-config・bug-fix・refactoring・tests・conformance・db-schema・terraform・new-package・`kstack-verification-guided-development`・prototype・api・visual-parity・screen の順で先のものを使う。当たったものを全文読んで下の「playbook の回し方」で回す。playbook でないものは次で扱う
   - 業務ルールを定理で検証しながら API を作る → `kstack-verification-guided-development`
   - diff・PR をレビューする → 下の「フェーズ」の 3 つの review を回し、報告を 1 つにまとめる。コードも PR も変えない
   - コードも文書も変えない単発の依頼（commit・PR・merge だけ、質問に答えるだけ）→ その操作の SKILL（`kstack-git` など）
   - コードか文書を変えるが、どれにも当たらない（package の外から使われる型や関数の形を変える設計の変更など）→ 下の「playbook に当たらない依頼」
3. 依頼が 2 つ以上にまたがるとき（調べてから直す）は、前のものを終えてから次を選び直す。通知に、選んだものから始まる見込みの並びを矢印で書き、並びが変わったら知らせ直す

## playbook の回し方

1. 選んだ playbook の手順を、要約も並べ替えもせずに todo へ写してから始める。完了条件: todo に playbook の全手順が並んでいる
2. 手順の途中で、SKILL にも playbook にも決まっていない判断（下の「既存パターンから外れる実装」、UI の見た目）が要ったら、既存に倣う案で進め、外れる案と代償を PR の `未解決事項` に 1 行で書く。既存に倣う案が無いときと戻せない操作だけ、`kstack-user-question` の書き方で両案を示して止まって聞く。ただし「通知」の決められない項目に当たる振る舞いの分岐（洗い出しに無い分岐を実装中に見つけたときも）とレイヤー・package・module・ディレクトリの切り方は、既存に倣う案で進めず「通知」のとおり聞く。答えが来るまでその分岐は書かずにほかの部分を進める。worker は owner の判断・承認が要るとき、答えに依らないほかの部分を進めてから、`kstack-user-question` の形で自分のチャットで owner に聞き、turn を終えて待つ。待っていることは bot に 1 回だけ知らせる（`orca orchestration send --type escalation`、件名「owner の返事待ち」、本文は PR の URL と「チャットで返事を待っている」の 1 文で、質問の中身は写さない）。bot は Item を返事待ち（`Needs you`）にして「worker のチャットで答えてください」とだけ書く。owner が頼んでいない作業（ほかの bot の依頼、定期実行から始めた作業）の承認の窓口は未決（PR の `未解決事項`）で、決まるまで worker は bot に事実・背景・質問を添えて報告して止まる。`orca orchestration ask` は bot 自身が即答できる確認にだけ使う。判断が目的や対象を変えるなら、下の「playbook に当たらない依頼」に切り替える
3. user review を省けるかは `kstack-review-exemption` で決める。省かない PR の user review は、Crit を user が求めたときだけ使い、それ以外は draft PR を GitHub で見てもらい（画面の変更は preview の URL も添える）、merge してよいかを worker が owner に聞く
4. 報告は playbook の「報告」の項目を、目的と背景から書く

```text
Bad: テストの期待値を変えるかを聞いて、返事が来るまで止まる / worker が設計の承認を `ask` で聞き、答えが無いまま自分で決めて実装する / user が求めていないのに Crit を起動する / 期待値を変えたことを PR に書かずに出す / 設定の file が壊れていたときの動きを聞かずに決めて実装し、PR の `未解決事項` に書く
Good: 期待値を変えない案で進め、変える案と代償を PR の `未解決事項` に書き、その PR は draft PR を GitHub で見てもらう user review に出す / 壊れた file のときの動きは今の案と代償を添えて 1 問で聞き、答えが来るまでその分岐は書かずにほかの部分を進める / worker は設計の承認を自分のチャットで owner に聞き、答えを受けてから実装する
```

なぜ: 決まっていない判断は PR に残せば、user は後から PR で覆せる。振る舞いの分岐は数が多く PR では埋もれるので、書く前に聞く。

## 通知

playbook に当たるかにかかわらず、依頼から決められない項目（目的・完了条件・対象、SKILL にも既存のコードにも決まっていないレイヤー・package・module・ディレクトリを新しく作るか分けるか、依頼・文書・既存の挙動に決まっていない振る舞いの分岐 など）だけ、その分野の一流の人がやるのに依頼に無いこと・加工済みでない一次材料・使う手法と道具・自分たち以外で結果が正しいと示すものの 4 点を出して（[pstack の `/sharpen`](https://github.com/backnotprop/pstack/blob/HEAD/skills/sharpen/SKILL.md)）依頼を書き直し、「実験で決められる選択は試作し、観察から案を推す。好みや製品の判断は user に残す」を入れ、書き直した依頼を載せて `kstack-user-question` の書き方で 1 問ずつ聞いて止まる。振る舞いの分岐は、error・empty・loading・外部サービスの失敗・edge case の分類で想定できるものを洗い出し、今の案と代償を添えて `kstack-user-question` の形で聞き、先の答えで決まる分岐は聞かずにその答えに沿って決める。SKILL と playbook で決まっていることは聞かない。要件が固まったら、`目的 / 背景 / 最小の変更 / 対象 / 完了条件 / 対象外` と、選んだ playbook か SKILL（またがるときは見込みの並び）と、下の節の提案（あれば）を依頼元に通知する。背景は依頼元・関係する issue や PR から読み取り、読み取れなければ「背景: 依頼に無い」と書く。「playbook に当たらない依頼」は下の節のとおり通知して合意を待ち、それ以外は通知後、承認を待たずに進める（別の session に任せるなら起動する）。bot は worker を、受けた依頼と owner の過去の決定・好みを添えて起動し、要件の確認は worker が owner と行う。

```text
Bad: 「目的: CI を通す」とだけ通知する / 依頼と playbook で決まっている項目の承認を求めて止まる
Good: 「目的: Renovate PR #34 の CI を通す。背景: 依存の更新が止まっている。最小の変更: 落ちた型の import を直す。対象: … 完了条件: 落ちた check が通り、PR が merge される。対象外: … playbook: CI の失敗を直す」と通知して進める
```

なぜ: 通知に書いた目的と背景は、そのまま agent への依頼と PR の body の「概要」の中身になる。最小の変更を先に書くと、依頼元は通知を読んだ時点で範囲のずれに気づける。

## 依頼の目的を広げる変更は提案に留める

依頼の言葉を越えて目的を広げる変更（依頼に無い方針を AGENTS.md などの文書に足す、別の repo を変える）は実行せず、通知か PR の `未解決事項` に提案として書く。古くなった文書の追随（review で見つかったものも含む）はこれに当たらず、下の「フェーズ」手順 2 のとおり文書だけの PR に分ける。

```text
Bad: 「agent の内蔵ブラウザを無効にして browse に誘導したい」に、設定で無効にするだけでなく AGENTS.md の書き換えまで決めて worker を起動する
Good: 「目的: agent の内蔵ブラウザを使わせず browse に誘導する。最小の変更: agent の設定で内蔵ブラウザを無効にする。提案: AGENTS.md に browse を使う決まりを足す（実行しない）」と通知し、設定の変更だけで worker を起動する
```

なぜ: bot が広げた分は、依頼元が頼んでいない review と取り消しの手間になる。提案として残せば、要るかは依頼元が決められる。

## フェーズ

1. repository の status を読み、開始前からある差分を記録して、今回の成果にもフェーズの commit にも入れない。完了条件までにやることを 1 項目 1 行の一覧にし、次に実装する 1 フェーズだけに `成果` と判定可能な `完了条件` を付けて通知し、進む。todo は現在のフェーズを in progress（常に 1 つ）、残りを pending にする。spec / plan ファイルは作らない
2. フェーズは `kstack-worktree-diff` の deploy の単位で、単独で検証・review できる最小の成果で区切り、その成果に要る呼び出し元・テスト・fixture・設定・export の更新を同じフェーズに入れる。順序は依存関係で決め、未実装の stub だけをフェーズの成果にしない。依頼にも playbook の手順にも無い文書（README.md・AGENTS.md・docs/）の変更は、review で見つかった古い文書も含め、実装のフェーズに入れず、実装の後に文書だけのフェーズの PR にする。文書の PR は user review を省かない
3. 編集（source・test・docs・設定）は実装の subagent に渡す。bot の session は worker を起動してフローごと任せ、その worker が root になる（下の「agent の使い方」）。root は作業を触るファイルが重ならない単位に分け、重ならない単位は並べて同時に、重なる単位は 1 つの subagent にまとめて順に渡す。依頼には目的・背景・触るファイル・完了条件・従う kstack の SKILL の名前（書くファイルと使うライブラリを下の一覧に照らして当たるものすべて）・確かめ方（走らせる lint と test）を書き、下の「既存パターンから外れる実装」に当たる所は書く前に報告させる。subagent に編集させ、lint と test を走らせ、結果と変えたファイルを報告させる。報告を受けたら、root が lint と test を自分で走らせて結果を確かめ、当たる規約は 該当する名前の SKILL.md を開いて全文を読み、diff を規約に照らす。直す所があれば、直す点を書いて新しい実装の subagent に渡す。再現・動作確認は subagent に実行させ、root は結果を解釈する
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
4. 実装が終わったら PR を出す前に 1 回だけ（playbook の作業でも省かない）、フェーズで変えたファイルと範囲を示して subagent に並行に review させる（以下「3 つの review」）。コードか設定を変えたら `kstack-skill-review`・`ponytail-review` を、文書（README・AGENTS.md・docs/ 等）か外部仕様（API・CLI・コマンド・設定・ディレクトリ構成など文書と食い違い得る契約）を変えたときだけ `kstack-drift-review` も使う。変更が lockfile・依存バージョンの更新・typo だけで成るときは、省けるかを判定する subagent を挟まずにそのまま 3 つの review を省き（user review を省けるかは `kstack-review-exemption` の判定のまま）、PR の `確認方法` にその旨を 1 行書く。それ以外のコード・設定・文書の変更は、行数にかかわらず 3 つの review を回す。root は 3 つの SKILL.md を開かず、SKILL を呼べない subagent には path を渡し、報告はその SKILL の形式にさせる。直す点は root が書いて新しい実装の subagent に渡す。drift-review の指摘は文書と実装のどちらに合わせるかをフェーズの要件で決め、古い文書は手順 2 の文書のフェーズに回す。合意した要件を削る・既存パターンから外れる指摘、要件で決まらない drift-review の指摘、直さない指摘、`ponytail-review` が環境に無いことは、理由を PR の `未解決事項` に書く。直して挙動が変わり得るなら、検証を subagent に出し直す
5. `kstack-git` の「stack に積む」で draft PR を出し、body の `確認方法` に 3 つの review で直したこと（省いたときはその旨）（user review を省いたときは `kstack-review-exemption` の記録も）を、残った判断は最後に `未解決事項` 節を足して書き、URL を通知する。承認を待たずに、分かったことで一覧を直して手順 1 に戻る。一覧に残りが無ければ、全 PR の URL を下の層から並べる（merge 待ちの報告で、完了の報告ではない）
6. 自分の PR の review の指摘と CI の失敗は、`kstack-git` の「指示なしに修正・再 push しない」に代えて、指示を待たずに `kstack-git` の「stack に積む」手順 3 でそのフェーズの branch で直す。作業中のフェーズの差分を持ったまま branch を切り替えず、そのフェーズの PR を出してから対応する

```text
Bad: フェーズの PR を出した後、user の approve を待って止まる / 全フェーズを 1 つの branch に積み、最後に 1 つの PR にする / 古い README を実装の PR でついでに直す
Good: フェーズごとに PR を出して URL を伝え、そのまま次のフェーズを実装する。古い README は実装の後の文書だけの PR にする
```

なぜ: フェーズごとの PR にすると、user は各 PR でそのフェーズの差分だけを review でき、下の層から順に merge できる。文書が混ざると実装の PR が user review を省けなくなり、頼まれていない文書の変更も見落とされる。

## 既存パターンから外れる実装

既存の実装の拡張と言えない次の実装は、上の「playbook の回し方」手順 2 の判断に当たる。前例に倣う形の拡張（項目の追加、型の generic 化など）は含めない。

- 新しいディレクトリを作る（既存のディレクトリの下に足すものも含む）
- 新しい package・レイヤーを作る
- テストの無い package・app にテストを足す
- repo に前例の無い書き方をする（ライブラリの内部構造への依存、新しい依存の追加など）
- 規約（AGENTS.md・CLAUDE.md など）に抵触しうる切り方をする（1 ファイルに複数の責務など）
- 既存の関数・モジュールが持つ責務を別の場所へ移す（採番や計算をする場所を変えるなど）

## merge と完了

merge は `kstack-git` の「PR を merge する」に従い、変えた path が repo の `.agents/autonomy/` の対象なら `kstack-autonomy` の「merge の前」を終えて merge し、対象でなければ user の明示の指示を待つ。

PR の変更を含む依頼では、通知の完了条件を、依頼元が求める結果を merge と反映の後の状態で書く。別の session（worker）に任せるときは、その session の完了条件を依頼元が求める結果（merge と反映の後の状態）までにする。worker は PR の URL・変更の概要・影響を示して owner に merge の承認を聞き、明示の承認を受けたら head と CI を確かめて merge し、merge の後の確認まで行ってから、`worker_done` で bot に報告する。本文には merge commit・反映の確認と、owner との会話で決まったことを 1 件 1 行で書く。bot は決まったことを記録して次の worker の依頼文に入れる。進捗の記録（Orca の Item など）を完了にする操作は、次のどちらかのときだけにする。1 つは、依頼元が merge を承認した PR の反映の確認、または autonomy の範囲で merge まで進めた PR の `kstack-autonomy` の「deploy の後」の判定まで、完了条件をすべて確かめたとき（worker に任せたときは、その報告を受けた後。「deploy の後」の判定に「確認できない」が残ったら、その旨を添える）。もう 1 つは、完了条件の項目ごとに満たしたか残っているかを並べて依頼元に聞き、完了にしてよいと言われたとき。完了条件に owner の判断・承認・操作（merge、選ぶ、投稿など）が残っていれば、worker の知らせを受けた bot が返事待ち（`Needs you`）にする。記録を待ち（`Waiting`）に変える操作も、完了条件の項目ごとに満たしたもの・残っているもの（何が起きたら誰が何をするか）を並べて依頼元に聞き、許可を得てから行う。依頼の一部を切り出したら元の記録にそう書く。

```text
Bad: 完了条件を「ログインの不具合を直す PR を出した」と書き、PR を出した時点で Item を完了にする / PR の review・merge 待ちを理由に、聞かずに Item を `Waiting` にする / 調査の報告を送った直後、依頼元がまだ候補を選んでいないのに Item を完了にする
Good: 完了条件を「PR が merge され、deploy 先でログインできることを確かめた」と書き、PR を出したら worker が owner に merge の承認を聞き、bot は Item を返事待ち（`Needs you`）にして、merge の後に確かめてから完了にする / 調査の報告に「調査: 済み、削除する候補の選択: 依頼元の返事待ち」と項目ごとに並べ、Item を選択の返事待ちにする
```

なぜ: merge や反映の前に完了にすると、依頼元は残っている作業を一覧から見失い、終わっていない依頼を自分で開け直すことになる。

## playbook に当たらない依頼

先に「通知」のとおり、4 点で依頼を書き直し、決められない項目を 1 問ずつ聞いて要件を固める。このとき、質問に添える事実・背景・選択肢にも、具体的な設計・やることの一覧・フェーズ案は入れない。要件が固まってから、通知に書き直した依頼・やることの一覧・最初のフェーズの成果と完了条件を加え、合意を求める問いにして送り、返事を待つ。合意したら上の「フェーズ」で実装し、2 つ目以降のフェーズは通知して進める。合意の範囲を変える必要が出たら、同じ形で聞いて止まる。

```text
Bad: DB を service ごとに分ける目的が決まっていないまま、設計とフェーズの一覧を送る
Good: 事実と背景を添え、「分割の目的は 429 を減らすことと、データを分けることのどちらですか？」の 1 問だけを先に聞く。要件が固まってから、やることの一覧と最初のフェーズの成果・完了条件を送り、合意を受けてから worker を起動して実装する
```

なぜ: 要件が決まる前に設計すると、答えによって設計やフェーズを作り直すことになる。設計の合意を PR まで待っても、作り直しが大きくなる。

## agent の使い方

bot の session（root）は、上の 4 つの役と判断だけを持ち、手を動かす作業（進捗を記録する依頼（Orca の Item など）の調査、コードの変更、コマンド、ブラウザ、本番の確認）は bot 内の subagent ではなく worker を起動して渡す（フローごと任された worker は、その中で root として計画・確かめ・diff の review を持ち、調査・編集・確認・review は subagent に渡す）。自分の作業の判定（user review を省けるか、autonomy の範囲に入るか、直ったか）は、書いていない fresh-context の agent にさせ、root は覆さない。PR を開いた session が、merge できる状態になるまで、merge の承認を受けた後は merge の後の確認まで、その PR を持つ。

- worker は owner と話すため `--keep-open` で起動し、依頼は、この SKILL.md の absolute path と「全文読んでから始める」から書き始め、この SKILL の手順にある subagent（実装、3 つの review、確認・調査）を使ってよいと書く。1 つの依頼に作業が複数あれば、触るファイルが重ならない作業は worker を分けて同時に起動し、同じファイルを書き換える作業と、前の作業の成果に依存する作業（「フェーズ」の stack に積む層など）は 1 つの worker にまとめて順に進めさせる
- worker の root からほかの subagent への依頼には `目的 / 背景 / cwd / 対象範囲 / read-only 境界 / 完了条件 / 必要な証拠 / 報告形式` を書く。実装の subagent への依頼は「フェーズ」手順 3 の形で書く。ほかの subagent に頼むのは事実の収集・検証と 3 つの review で、案の比較・おすすめは root が行う。read-only は agent 名でなく dispatch の権限境界として明示し、stage・commit・質問は root が持つ。コマンドが要る証拠は shell を持つ agent に出す。subagent を起動できなければ、そのエラーを依頼元に送り、root が黙って代行しない

```text
Bad:  Item の調査を worker を起動せず bot 内の subagent で始める / 担当の worker がいるのに、root が本番画面を開いて確かめる / 自分の PR が範囲に入ると自分で決めて merge する / worker に「#45 の bug を直して」とだけ送る / 触るファイルが重ならない 3 つの作業を 1 つの worker にまとめて頼む
Good: 確かめる作業は担当の worker に送り、範囲の判定は書いていない subagent に任せ、worker への依頼はこの SKILL.md の path・subagent を使ってよいこと・目的・背景・完了条件から書き始める。ファイルが重ならない作業は worker を分けて同時に動かす
```

なぜ: 新しい session には読み込んだ取り決めが届かず、absolute path なら SKILL 名から配置先を解決できない環境でも読める。ファイルが重ならない作業は分ければ待たずに並び、同じファイルを複数の worker が書き換えると conflict する。

## 作業を終えたら

playbook に当たらない依頼を終えたときと、playbook から外れて進めたとき（回し方の手順 2 の判断を `未解決事項` に書いた、手順に無い作業をした、手順を入れ替えたかやり直した）だけ、依頼元への最後の通知を書く前に `kstack-playbook-proposal` を全文読み、その手順で playbook を提案するかを決める。
