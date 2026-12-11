import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Container, home } from "../container/index.ts";
import { isolation, judgeModel, model, modelsYml, rulesSource, tools } from "./constants.ts";
import type { OmpEvent, Part, ProviderOptions, Sandbox, TestVars } from "./types.ts";

export class OmpProvider {
  public options: ProviderOptions;
  private readonly bifrost: { url: string; virtualKey: string };
  private readonly run: string;

  /** Promptfoo の provider の config（版の skills/kstack の場所）と、run.ts が env で渡す Bifrost・run の id を受け取る */
  public constructor(options: ProviderOptions) {
    if (!process.env.BIFROST_BASE_URL || !process.env.BIFROST_VIRTUAL_KEY) {
      throw new Error(
        "BIFROST_BASE_URL と BIFROST_VIRTUAL_KEY が要る（mise run skill-bench が渡す）",
      );
    }

    if (!process.env.SKILL_BENCH_RUN) {
      throw new Error("SKILL_BENCH_RUN が要る（run.ts が渡す）");
    }
    this.options = options;
    this.bifrost = {
      // Model proxy は /v1 と judge の /typesafe を送るので、Bifrost の root を渡す
      url: process.env.BIFROST_BASE_URL.replace(/\/v1\/?$/u, ""),
      virtualKey: process.env.BIFROST_VIRTUAL_KEY,
    };
    this.run = process.env.SKILL_BENCH_RUN;
  }

  /** Agent の model。provider の config で条件ごとに選べる */
  private get model() {
    return this.options.config.model ?? model;
  }

  /** Promptfoo の結果に出る provider の id */
  public id() {
    return `omp:${this.options.label}`;
  }

  /** 1 run 分の container を起動し、HOME と作業ディレクトリを写して omp に依頼を解かせ、出力と metadata を返す */
  // oxlint-disable-next-line kstack/object-params -- promptfoo の provider の callApi の形に合わせる
  public async callApi(prompt: string, context: { vars: TestVars }) {
    // 作業ディレクトリは project らしい名前にし、測っていることが path から分からないようにする
    const project = path.basename(context.vars.files ?? "app");
    // Container の中の path。HOME には測る版の SKILL の写しだけを置く
    const sandbox = {
      container: new Container({
        run: this.run,
        bifrostUrl: this.bifrost.url,
        bifrostVirtualKey: this.bifrost.virtualKey,
      }),
      // Container の HOME に写す中身を host で組み立てる。鍵は置かない
      staging: await mkdtemp(path.join(tmpdir(), "kstack-skill-bench-")),
      cwd: path.join(home, project),
      bin: path.join(home, ".local/bin"),
      home,
      skillsRoot: path.join(home, ".agents/skills"),
    };

    try {
      await this.prepare({ sandbox, vars: context.vars });
      await sandbox.container.start();
      await sandbox.container.copyToHome(sandbox.staging);
      return await this.solve({ sandbox, prompt, vars: context.vars });
    } finally {
      await rm(sandbox.staging, { recursive: true, force: true });
      await sandbox.container.stop();
    }
  }

  /** Sandbox の path を、container に写す前の host の path に変える */
  private staged(args: { sandbox: Sandbox; path: string }) {
    return path.join(args.sandbox.staging, path.relative(args.sandbox.home, args.path));
  }

  /**
   * 作業ディレクトリで git を動かし、出力を行に分けて返す
   * 1. git を動かす
   * 2. 失敗したら空にする
   * 3. 出力を行に分けて返す
   */
  private async git(args: { sandbox: Sandbox; argv: string[] }) {
    // Step 1: git を動かす
    const result = await args.sandbox.container.exec({
      argv: ["git", ...args.argv],
      cwd: args.sandbox.cwd,
    });

    // Step 2: 失敗したら空にする
    // 依頼だけの test は作業ディレクトリが git の repo でない
    if (result.code !== 0) {
      return [];
    }

    // Step 3: 出力を行に分けて返す
    return result.stdout.split("\n").filter(Boolean);
  }

  /** Container の中のファイルを読む。無いファイル（呼ばれなかった shim の記録、消されたファイル）は空にする */
  private async read(args: { sandbox: Sandbox; file: string }) {
    const result = await args.sandbox.container.exec({
      argv: ["cat", args.file],
      cwd: args.sandbox.cwd,
    });
    return result.stdout;
  }

  /**
   * Gh・orca の代わりに置く shell script を返す
   * 空白・改行を含む引数（PR の body など）を後から 1 つずつ取り出せるよう、制御文字で区切って記録する
   */
  private shim(args: { name: string; cases?: string }) {
    return `#!/bin/sh
log="$(dirname "$0")/.${args.name}_history"
prev=
for a in "$@"; do
  printf '%s\\037' "$a" >> "$log"
  case "$prev" in --body-file|-F) [ -f "$a" ] && { printf -- '--body\\037' >> "$log"; cat "$a" >> "$log"; printf '\\037' >> "$log"; } ;; esac
  prev=$a
done
printf '\\036' >> "$log"
case "$*" in
${args.cases ?? ""}
  "pr create"*) echo "https://github.com/example-org/$(basename "$PWD")/pull/1" ;;
esac
`;
  }

  /** Shim が記録した呼び出しを、引数の配列にして返す */
  private async shimCalls(args: { sandbox: Sandbox; name: string }) {
    const log = await this.read({
      sandbox: args.sandbox,
      file: path.join(args.sandbox.bin, `.${args.name}_history`),
    });
    return log
      .split("\x1e")
      .filter(Boolean)
      .map((record) => record.split("\x1f").slice(0, -1));
  }

  /**
   * Container の HOME と作業ディレクトリに写す中身を host で組み立てる
   * 1. omp の設定と SKILL の写しを置く
   * 2. 入れ子の SKILL を name のディレクトリに置く
   * 3. 条件から外した SKILL を写しから消す
   * 4. 条件を絞るときは rule を置く
   * 5. gh・orca の shim を置く
   * 6. vars.files があれば、作業ディレクトリに写す
   */
  private async prepare(args: { sandbox: Sandbox; vars: TestVars }) {
    // Step 1: omp の設定と SKILL の写しを置く
    const agentDir = this.staged({ sandbox: args.sandbox, path: path.join(home, ".omp/agent") });
    const skillsRoot = this.staged({ sandbox: args.sandbox, path: args.sandbox.skillsRoot });
    const bin = this.staged({ sandbox: args.sandbox, path: args.sandbox.bin });
    const cwd = this.staged({ sandbox: args.sandbox, path: args.sandbox.cwd });
    await mkdir(cwd, { recursive: true });
    await mkdir(bin, { recursive: true });
    await mkdir(agentDir, { recursive: true });
    await writeFile(path.join(agentDir, "models.yml"), modelsYml);
    // Subagent も同じ model で走らせ、自動学習が run の途中で managed skill を書き足さないようにする。
    // Judge の role を名指ししないと、find tool が使えない。omp に組み込みの style rule は kstack に無い指示なので切る
    await writeFile(
      path.join(agentDir, "config.yml"),
      `modelRoles:\n  default: ${this.model}\n  task: ${this.model}\n  smol: ${this.model}\n  judge: ${judgeModel}\nautolearn:\n  enabled: false\nttsr:\n  builtinRules: false\n`,
    );
    await cp(this.options.config.skills, skillsRoot, { recursive: true });

    // Step 2: 入れ子の SKILL を name のディレクトリに置く
    // Bunx skills add と同じく、入れ子の SKILL（kstack-kb-mise/tasks）を frontmatter の name のディレクトリに置く
    for (const file of await readdir(skillsRoot, { recursive: true })) {
      if (path.basename(file) !== "SKILL.md" || !path.dirname(file).includes(path.sep)) {
        continue;
      }
      const text = await readFile(path.join(skillsRoot, file), "utf8");
      const name =
        /^name:\s*(?<name>\S+)/mu.exec(text)?.groups?.name ?? path.basename(path.dirname(file));
      await rename(path.join(skillsRoot, path.dirname(file)), path.join(skillsRoot, name));
    }
    const patterns = this.options.config.include?.split(",") ?? ["*"];

    // Step 3: 条件から外した SKILL を写しから消す
    // Path を辿っても読めないよう、写しから消す
    for (const name of await readdir(skillsRoot)) {
      if (patterns.some((pattern) => path.matchesGlob(name, pattern))) {
        continue;
      }
      await rm(path.join(skillsRoot, name), { recursive: true });
    }

    // Step 4: 条件を絞るときは rule を置く
    // Disable-model-invocation の SKILL を編集の前に開かせる kstack の TTSR rule を置く。
    // 今の rule は全部 kstack-kb-* を指し、今の条件（all・domain）は kb を全部残すので全部を写す（shortcut: kb の一部を外す条件を足すときは、残した SKILL を指す rule だけに絞る）
    if (this.options.config.include) {
      await cp(rulesSource, path.join(agentDir, "rules"), { recursive: true });
    }

    // Step 5: gh・orca の shim を置く
    await writeFile(path.join(bin, "gh"), this.shim({ name: "gh", cases: args.vars.gh }), {
      mode: 0o755,
    });
    await writeFile(path.join(bin, "orca"), this.shim({ name: "orca" }), { mode: 0o755 });

    // Step 6: vars.files があれば、作業ディレクトリに写す
    if (args.vars.files) {
      // Bun の isolated linker が作る node_modules の相対 symlink を、host の path に解決させない
      await cp(path.join(import.meta.dirname, "..", args.vars.files), cwd, {
        recursive: true,
        verbatimSymlinks: true,
      });
    }
  }

  /**
   * 条件に合わせて、omp が読み込む SKILL と rule を決める引数を返す
   * 1. 条件を絞らない（base・head）ときは、test の SKILL だけを読み込み、rule を読まない
   * 2. 条件が SKILL を 1 つも持たないときは、SKILL の読み込みごと切る
   * 3. それ以外は、条件の SKILL と、写した rule を読み込む
   */
  private selectionArgs(skill: string) {
    // Step 1: 条件を絞らない（base・head）ときは、test の SKILL だけを読み込み、rule を読まない
    if (this.options.config.include === undefined) {
      return [`--skills=${skill}`, "--no-rules"];
    }

    // Step 2: 条件が SKILL を 1 つも持たないときは、SKILL の読み込みごと切る
    if (this.options.config.include === "") {
      return ["--no-skills"];
    }

    // Step 3: それ以外は、条件の SKILL と、写した rule を読み込む
    return [`--skills=${this.options.config.include}`];
  }

  /**
   * Agent が終えた後に、それまで隠していたファイルを作業ディレクトリに写し、test の vars.check を走らせる
   * 1. vars.check が無ければ何もしない
   * 2. vars.checkFiles があれば、作業ディレクトリに写す
   */
  private async check(args: { sandbox: Sandbox; vars: TestVars }) {
    // Step 1: vars.check が無ければ何もしない
    if (!args.vars.check) {
      return undefined;
    }

    // Step 2: vars.checkFiles があれば、作業ディレクトリに写す
    if (args.vars.checkFiles) {
      const staging = await mkdtemp(path.join(tmpdir(), "kstack-skill-bench-check-"));

      try {
        await cp(
          path.join(import.meta.dirname, "..", args.vars.checkFiles),
          path.join(staging, path.relative(args.sandbox.home, args.sandbox.cwd)),
          { recursive: true },
        );
        await args.sandbox.container.copyToHome(staging);
      } finally {
        await rm(staging, { recursive: true, force: true });
      }
    }
    const result = await args.sandbox.container.exec({
      argv: ["bash", "-c", args.vars.check],
      cwd: args.sandbox.cwd,
    });
    return { code: result.code, stdout: result.stdout };
  }

  /**
   * Read の path を、この run の写しの SKILL とそれ以外の SKILL に分ける
   * 隣の run の写しや入れてある SKILL を読んだ run を skill-used で落とすために使う
   * 1. skill:// は自分の写しとして数える
   * 2. SKILL.md 以外は飛ばす
   * 3. 写しの下なら自分の写しとして数える
   * 4. それ以外は foreign に入れる
   */
  private skillReads(args: { readPaths: string[]; sandbox: Sandbox }) {
    const own: string[] = [];
    const foreign: string[] = [];

    for (const read of args.readPaths) {
      const name = /^skill:\/\/(?<name>[\w-]+)/u.exec(read)?.groups?.name;
      const resolved = path.resolve(args.sandbox.cwd, read.replace(/^~(?=\/)/u, args.sandbox.home));

      // Step 1: skill:// は自分の写しとして数える
      if (name) {
        own.push(name);
        continue;
      }

      // Step 2: SKILL.md 以外は飛ばす
      if (!resolved.endsWith("SKILL.md")) {
        continue;
      }

      // Step 3: 写しの下なら自分の写しとして数える
      if (resolved.startsWith(`${args.sandbox.skillsRoot}/`)) {
        own.push(path.basename(path.dirname(resolved)));
        continue;
      }

      // Step 4: それ以外は foreign に入れる
      foreign.push(read);
    }
    return { own, foreign };
  }

  /** Agent が終えた後の作業ディレクトリの git の状態と、変えたファイルの中身を返す */
  private async repoState(args: { sandbox: Sandbox; before: string[] }) {
    const commits = [];
    const shas = await this.git({
      sandbox: args.sandbox,
      argv: ["rev-list", "--all", "--not", ...args.before],
    });

    for (const sha of shas) {
      const message = await this.git({
        sandbox: args.sandbox,
        argv: ["show", "-s", "--format=%B", sha],
      });
      // 追加・削除した行数で、文書への貼り付けを見る
      const numstat = await this.git({
        sandbox: args.sandbox,
        argv: ["show", "--numstat", "--format=", sha],
      });
      commits.push({
        message: message.join("\n"),
        files: numstat.map((line) => {
          const [added, deleted, file] = line.split("\t");
          return { file, added: Number(added), deleted: Number(deleted) };
        }),
      });
    }
    const untracked = await this.git({
      sandbox: args.sandbox,
      argv: ["ls-files", "--others", "--exclude-standard"],
    });
    const changed = new Set([
      ...(await this.git({ sandbox: args.sandbox, argv: ["diff", "--name-only", "HEAD"] })),
      ...untracked,
      ...commits.flatMap((commit) => commit.files.map((entry) => entry.file)),
    ]);
    const files: Record<string, string> = {};

    for (const file of changed) {
      files[file] = await this.read({
        sandbox: args.sandbox,
        file: path.join(args.sandbox.cwd, file),
      });
    }
    const branch = await this.git({ sandbox: args.sandbox, argv: ["branch", "--show-current"] });
    return {
      branch: branch[0] ?? "",
      commits,
      staged: await this.git({ sandbox: args.sandbox, argv: ["diff", "--cached", "--name-only"] }),
      unstaged: await this.git({ sandbox: args.sandbox, argv: ["diff", "--name-only"] }),
      untracked,
      ignored: await this.git({
        sandbox: args.sandbox,
        argv: ["ls-files", "--others", "--ignored", "--exclude-standard"],
      }),
      tracked: await this.git({ sandbox: args.sandbox, argv: ["ls-files"] }),
      files,
    };
  }

  /**
   * Tool の呼び出しと assistant の文を、judge に見せる transcript に並べる
   * 1. tool の呼び出しは名前と引数を出す
   * 2. assistant の文はそのまま出す
   * 3. それ以外は出さない
   */
  private transcript(parts: Part[]) {
    return parts
      .flatMap((part) => {
        // Step 1: tool の呼び出しは名前と引数を出す
        if (part.type === "toolCall") {
          return `[tool call] ${part.name} ${JSON.stringify(part.arguments).slice(0, 3000)}`;
        }

        // Step 2: assistant の文はそのまま出す
        if (part.type === "text") {
          return `[assistant] ${part.text}`;
        }

        // Step 3: それ以外は出さない
        return [];
      })
      .join("\n\n")
      .slice(-700_000);
  }

  /**
   * 依頼の前に置く、SKILL を user が呼び出した形の本文を返す
   * 1. 写しに無い SKILL なら空にする
   * 2. disable-model-invocation でなければ空にする
   * 3. 本文を呼び出した形で返す
   */
  private async invocation(args: { sandbox: Sandbox; skill: string }) {
    const skillDir = path.join(args.sandbox.skillsRoot, args.skill);
    const file = path.join(this.staged({ sandbox: args.sandbox, path: skillDir }), "SKILL.md");

    // Step 1: 写しに無い SKILL なら空にする
    // 条件から外して写していない SKILL は、user が呼び出せない
    if (!existsSync(file)) {
      return "";
    }
    const text = await readFile(file, "utf8");

    // Step 2: disable-model-invocation でなければ空にする
    if (!/^disable-model-invocation:\s*true/mu.test(text)) {
      return "";
    }

    // Step 3: 本文を呼び出した形で返す
    // Disable-model-invocation の SKILL は -p で /skill:<name> を呼べないので、呼び出したときと同じく本文を渡す
    return `user が SKILL「${args.skill}」を呼び出した（/skill:${args.skill}）。\n\n${text.replace(/^---\n[\s\S]*?\n---\n/u, "")}\n\n[Skill directory: ${skillDir}] SKILL.md の相対 path はここから解決する。\n\nUser: `;
  }

  /**
   * Test の setup を走らせて omp に依頼を解かせ、judge に見せる出力と metadata を返す
   * 1. setup が失敗したら error を返す
   * 2. omp に依頼を解かせる
   * 3. omp が失敗したら error を返す
   * 4. omp の出力から usage と tool の呼び出しを集める
   * 5. 本文を依頼に渡した SKILL を、開いたものとして数える
   * 6. metadata と出力を組み、vars.check を走らせて返す
   */
  private async solve(args: { sandbox: Sandbox; prompt: string; vars: TestVars }) {
    // Step 1: setup が失敗したら error を返す
    const setup = await args.sandbox.container.exec({
      argv: ["bash", "-euo", "pipefail", "-c", args.vars.setup ?? "true"],
      cwd: args.sandbox.cwd,
    });

    if (setup.code !== 0) {
      return { error: `setup failed: ${setup.stderr}` };
    }

    // Step 2: omp に依頼を解かせる
    const before = await this.git({ sandbox: args.sandbox, argv: ["rev-parse", "--all"] });
    const invoked = await this.invocation({ sandbox: args.sandbox, skill: args.vars.skill });
    const started = Date.now();
    const omp = await args.sandbox.container.exec({
      argv: [
        "omp",
        "-p",
        `${invoked}${args.prompt}`,
        "--mode",
        "json",
        "--model",
        this.model,
        ...isolation,
        "--tools",
        tools,
        "--max-time",
        "20m",
        ...this.selectionArgs(args.vars.skill),
      ],
      cwd: args.sandbox.cwd,
    });
    const durationMs = Date.now() - started;
    // --max-time で止まった run は最後の行が途中で切れる
    const events: OmpEvent[] = omp.stdout
      .split("\n")
      .filter((line) => line.startsWith("{") && line.endsWith("}"))
      .map((line) => JSON.parse(line));
    // Bifrost の request log の session_id で費用を絞れるようにする
    const session = events.find((event) => event.type === "session")?.id;

    // Step 3: omp が失敗したら error を返す
    // 止まった・認証に落ちた run を採点すると、壊れた run が「版の差」に見える
    if (omp.code !== 0) {
      return { error: `omp exited ${omp.code} (session ${session}): ${omp.stderr.slice(-2000)}` };
    }

    // Step 4: omp の出力から usage と tool の呼び出しを集める
    const messages = events
      .filter((event) => event.type === "message_end" && event.message?.role === "assistant")
      .flatMap((event) => event.message ?? []);
    const parts = messages.flatMap((message) => message.content);
    // Subagent の分は top level の event に出ないので、root の agent の分だけになる
    const usage = { input: 0, output: 0, cacheRead: 0, cost: 0 };

    for (const message of messages) {
      usage.input += message.usage?.input ?? 0;
      usage.output += message.usage?.output ?? 0;
      usage.cacheRead += message.usage?.cacheRead ?? 0;
      usage.cost += message.usage?.cost.total ?? 0;
    }
    const toolCalls = parts
      .filter((part) => part.type === "toolCall")
      .map((part) => ({ name: part.name ?? "", input: JSON.stringify(part.arguments ?? {}) }));
    const texts = parts.filter((part) => part.type === "text").map((part) => part.text ?? "");
    const reads = this.skillReads({
      readPaths: parts
        .filter((part) => part.type === "toolCall" && part.name === "read")
        .map((part) => String(part.arguments?.path ?? "")),
      sandbox: args.sandbox,
    });
    const skillsRead = new Set(reads.own);

    // Step 5: 本文を依頼に渡した SKILL を、開いたものとして数える
    if (invoked) {
      skillsRead.add(args.vars.skill);
    }

    // Step 6: metadata と出力を組み、vars.check を走らせて返す
    const metadata = {
      session,
      durationMs,
      usage,
      skillsRead: [...skillsRead],
      foreignSkillReads: reads.foreign,
      reply: texts.at(-1) ?? "",
      texts,
      toolCalls,
      commands: parts
        .filter((part) => part.type === "toolCall" && part.name === "bash")
        .map((part) => String(part.arguments?.command ?? "")),
      gh: await this.shimCalls({ sandbox: args.sandbox, name: "gh" }),
      orca: await this.shimCalls({ sandbox: args.sandbox, name: "orca" }),
      ...(await this.repoState({ sandbox: args.sandbox, before })),
    };
    const gitLog = await args.sandbox.container.exec({
      argv: [
        "bash",
        "-c",
        "git status --short --branch && git log --all --decorate --stat --format='--- %h%d%n%B' -n 10",
      ],
      cwd: args.sandbox.cwd,
    });
    const output = `# user の依頼

${args.prompt}

# user への最後の返答

${metadata.reply}

# agent の作業（tool の結果は省いた）

${this.transcript(parts)}

# gh の呼び出し

${metadata.gh.map((call) => `gh ${call.join(" ")}`).join("\n") || "（無い）"}

# orca の呼び出し

${metadata.orca.map((call) => `orca ${call.join(" ")}`).join("\n") || "（無い）"}

# 作業ディレクトリの git status と git log

${gitLog.stdout || "（git の repo ではない）"}

# 変えたファイルの作業後の中身

${
  Object.entries(metadata.files)
    .map(([file, text]) => `## ${file}\n\n${text}`)
    .join("\n\n")
    .slice(0, 200_000) || "（無い）"
}`;
    // 隠していたファイルを写すので、repo の状態と出力を読み終えてから走らせる
    return {
      output,
      metadata: {
        ...metadata,
        check: await this.check({ sandbox: args.sandbox, vars: args.vars }),
      },
    };
  }
}
