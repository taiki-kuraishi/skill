import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { gitEnv, isolation, model, tools } from "./constants.ts";
import type { OmpEvent, Part, ProviderOptions, Sandbox, TestVars } from "./types.ts";

export class OmpProvider {
  public options: ProviderOptions;

  /** Promptfoo の provider の config（版の skills/kstack の場所）を受け取る */
  public constructor(options: ProviderOptions) {
    this.options = options;
  }

  /** Promptfoo の結果に出る provider の id */
  public id() {
    return `omp:${this.options.label}`;
  }

  /** 1 run 分の作業ディレクトリと HOME を作り、omp に依頼を解かせて、出力と metadata を返す */
  // oxlint-disable-next-line kstack/object-params -- promptfoo の provider の callApi の形に合わせる
  public async callApi(prompt: string, context: { vars: TestVars }) {
    // 作業ディレクトリは project らしい名前にし、測っていることが path から分からないようにする
    const project = path.basename(context.vars.files ?? "app");
    const root = await mkdtemp(path.join(tmpdir(), `${project}-`));
    // HOME を差し替え、入れてある SKILL ではなく測る版の写しだけを見せる
    const home = path.join(root, "home");
    const sandbox = {
      cwd: path.join(root, project),
      bin: path.join(root, "bin"),
      home,
      skillsRoot: path.join(home, ".agents/skills"),
    };

    try {
      await this.prepare({ sandbox, vars: context.vars });
      return await this.solve({ sandbox, prompt, vars: context.vars });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }

  private run(args: { command: string; argv: string[]; cwd: string; env?: NodeJS.ProcessEnv }) {
    const { promise, resolve } = Promise.withResolvers<{
      code: number;
      stdout: string;
      stderr: string;
    }>();
    const child = spawn(args.command, args.argv, {
      cwd: args.cwd,
      env: args.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    child.stdout.on("data", (chunk: Buffer) => stdout.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => stderr.push(chunk));
    child.on("close", (code) =>
      resolve({
        code: code ?? 1,
        stdout: Buffer.concat(stdout).toString(),
        stderr: Buffer.concat(stderr).toString(),
      }),
    );
    return promise;
  }

  // 依頼だけの test は作業ディレクトリが git の repo でないので、失敗した git は空にする
  private async git(args: { cwd: string; argv: string[] }) {
    const result = await this.run({ command: "git", argv: args.argv, cwd: args.cwd });

    if (result.code !== 0) {
      return [];
    }
    return result.stdout.split("\n").filter(Boolean);
  }

  // 空白・改行を含む引数（PR の body など）を後から 1 つずつ取り出せるよう、制御文字で区切って記録する。
  // 何も言わずに記録し、PR の作成と test の vars.gh の場面だけ、それらしい応答を返す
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

  private async shimCalls(file: string) {
    const log = await readFile(file, "utf8").catch(() => "");
    return log
      .split("\x1e")
      .filter(Boolean)
      .map((record) => record.split("\x1f").slice(0, -1));
  }

  private async prepare(args: { sandbox: Sandbox; vars: TestVars }) {
    const agentDir = path.join(args.sandbox.home, ".omp/agent");
    const keyDir = path.join(args.sandbox.home, ".config/bifrost");
    await mkdir(args.sandbox.cwd, { recursive: true });
    await mkdir(args.sandbox.bin);
    await mkdir(agentDir, { recursive: true });
    await mkdir(keyDir, { recursive: true });
    await cp(path.join(homedir(), ".omp/agent/models.yml"), path.join(agentDir, "models.yml"));
    await cp(path.join(homedir(), ".config/bifrost/virtual-key"), path.join(keyDir, "virtual-key"));
    // Subagent も同じ model で走らせ、自動学習が run の途中で managed skill を書き足さないようにする
    await writeFile(
      path.join(agentDir, "config.yml"),
      `modelRoles:\n  default: ${model}\n  task: ${model}\n  smol: ${model}\nautolearn:\n  enabled: false\n`,
    );
    await cp(this.options.config.skills, args.sandbox.skillsRoot, { recursive: true });

    // Bunx skills add と同じく、入れ子の SKILL（kstack-mise/tasks）を frontmatter の name のディレクトリに置く
    for (const file of await readdir(args.sandbox.skillsRoot, { recursive: true })) {
      if (path.basename(file) !== "SKILL.md" || !path.dirname(file).includes(path.sep)) {
        continue;
      }
      const text = await readFile(path.join(args.sandbox.skillsRoot, file), "utf8");
      const name =
        /^name:\s*(?<name>\S+)/mu.exec(text)?.groups?.name ?? path.basename(path.dirname(file));
      await rename(
        path.join(args.sandbox.skillsRoot, path.dirname(file)),
        path.join(args.sandbox.skillsRoot, name),
      );
    }
    await writeFile(
      path.join(args.sandbox.bin, "gh"),
      this.shim({ name: "gh", cases: args.vars.gh }),
      { mode: 0o755 },
    );
    await writeFile(path.join(args.sandbox.bin, "orca"), this.shim({ name: "orca" }), {
      mode: 0o755,
    });

    if (args.vars.files) {
      await cp(path.join(import.meta.dirname, "..", args.vars.files), args.sandbox.cwd, {
        recursive: true,
      });
    }
  }

  // 隣の run の写しや入れてある SKILL を読んだ run を skill-used で落とせるよう、read の path をこの run の写しとそれ以外に分ける。規約の md は base の SKILL と同じ名前で数える
  private skillReads(args: { readPaths: string[]; sandbox: Sandbox }) {
    const own: string[] = [];
    const foreign: string[] = [];

    for (const raw of args.readPaths) {
      const read = raw.replace(/(?::[\w,+-]+)+$/u, "");
      const resolved = path.resolve(args.sandbox.cwd, read.replace(/^~(?=\/)/u, args.sandbox.home));
      const reference = /kstack-playbooks\/references\/(?<name>[\w-]+)\.md$/u.exec(resolved)?.groups
        ?.name;

      if (!reference && !resolved.endsWith("/SKILL.md")) {
        continue;
      }

      // 複数 path の read は、一部のファイルが無くても呼び出し全体は成功する。
      if (!existsSync(resolved)) {
        continue;
      }

      if (!resolved.startsWith(`${args.sandbox.skillsRoot}/`)) {
        foreign.push(raw);
        continue;
      }

      if (reference) {
        own.push(`kstack-${reference}`);
        continue;
      }
      own.push(path.basename(path.dirname(resolved)));
    }
    return { own, foreign };
  }

  private async repoState(args: { cwd: string; before: string[] }) {
    const commits = [];
    const shas = await this.git({
      cwd: args.cwd,
      argv: ["rev-list", "--all", "--not", ...args.before],
    });

    for (const sha of shas) {
      const message = await this.git({ cwd: args.cwd, argv: ["show", "-s", "--format=%B", sha] });
      // 追加・削除した行数で、文書への貼り付けを見る
      const numstat = await this.git({
        cwd: args.cwd,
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
      cwd: args.cwd,
      argv: ["ls-files", "--others", "--exclude-standard"],
    });
    const changed = new Set([
      ...(await this.git({ cwd: args.cwd, argv: ["diff", "--name-only", "HEAD"] })),
      ...untracked,
      ...commits.flatMap((commit) => commit.files.map((entry) => entry.file)),
    ]);
    const files: Record<string, string> = {};

    for (const file of changed) {
      files[file] = await readFile(path.join(args.cwd, file), "utf8").catch(() => "");
    }
    const branch = await this.git({ cwd: args.cwd, argv: ["branch", "--show-current"] });
    return {
      branch: branch[0] ?? "",
      commits,
      staged: await this.git({ cwd: args.cwd, argv: ["diff", "--cached", "--name-only"] }),
      unstaged: await this.git({ cwd: args.cwd, argv: ["diff", "--name-only"] }),
      untracked,
      ignored: await this.git({
        cwd: args.cwd,
        argv: ["ls-files", "--others", "--ignored", "--exclude-standard"],
      }),
      tracked: await this.git({ cwd: args.cwd, argv: ["ls-files"] }),
      files,
    };
  }

  private transcript(parts: Part[]) {
    return parts
      .flatMap((part) => {
        if (part.type === "toolCall") {
          return `[tool call] ${part.name} ${JSON.stringify(part.arguments).slice(0, 3000)}`;
        }

        if (part.type === "text") {
          return `[assistant] ${part.text}`;
        }
        return [];
      })
      .join("\n\n")
      .slice(-700_000);
  }

  // Disable-model-invocation の SKILL は -p で /skill:<name> を呼べないので、呼び出したときと同じく本文を渡す。
  // 呼び出す SKILL は vars.entry（省けば vars.skill）で、空なら何も渡さない（mode を通らない session）
  private async invocation(args: { entry: string; skillsRoot: string }) {
    if (!args.entry) {
      return "";
    }
    const skillPath = path.join(args.skillsRoot, args.entry, "SKILL.md");
    // 規約の md に移した名前は SKILL.md が無い
    const text = await readFile(skillPath, "utf8").catch(() => "");

    if (!/^disable-model-invocation:\s*true/mu.test(text)) {
      return "";
    }
    return `user が SKILL「${args.entry}」を呼び出した（/skill:${args.entry}）。\n\n${text.replace(/^---\n[\s\S]*?\n---\n/u, "")}\n\n[Skill directory: ${path.dirname(skillPath)}] SKILL.md の相対 path はここから解決する。\n\nUser: `;
  }

  private async solve(args: { sandbox: Sandbox; prompt: string; vars: TestVars }) {
    const env = {
      ...process.env,
      ...gitEnv,
      HOME: args.sandbox.home,
      PI_CODING_AGENT_DIR: path.join(args.sandbox.home, ".omp/agent"),
      XDG_CONFIG_HOME: path.join(args.sandbox.home, ".config"),
      PATH: `${args.sandbox.bin}:${process.env.PATH}`,
    };
    const cwd = args.sandbox.cwd;
    const setup = await this.run({
      command: "bash",
      argv: ["-euo", "pipefail", "-c", args.vars.setup ?? "true"],
      cwd,
      env,
    });

    if (setup.code !== 0) {
      return { error: `setup failed: ${setup.stderr}` };
    }
    const before = await this.git({ cwd, argv: ["rev-parse", "--all"] });
    const entry = args.vars.entry ?? args.vars.skill;
    const invoked = await this.invocation({ entry, skillsRoot: args.sandbox.skillsRoot });
    const omp = await this.run({
      command: "omp",
      argv: [
        "-p",
        `${invoked}${args.prompt}`,
        "--mode",
        "json",
        "--model",
        model,
        ...isolation,
        "--tools",
        tools,
        "--max-time",
        "20m",
        // 実際の session と同じく、版の kstack の SKILL をすべて見せる
        "--skills=kstack-*",
      ],
      cwd,
      env,
    });
    // --max-time で止まった run は最後の行が途中で切れる
    const events: OmpEvent[] = omp.stdout
      .split("\n")
      .filter((line) => line.startsWith("{") && line.endsWith("}"))
      .map((line) => JSON.parse(line));
    // Bifrost の request log の session_id で費用を絞れるようにする
    const session = events.find((event) => event.type === "session")?.id;

    // 止まった・認証に落ちた run を採点すると、壊れた run が「版の差」に見える
    if (omp.code !== 0) {
      return { error: `omp exited ${omp.code} (session ${session}): ${omp.stderr.slice(-2000)}` };
    }
    const parts = events
      .filter((event) => event.type === "message_end" && event.message?.role === "assistant")
      .flatMap((event) => event.message?.content ?? []);
    const toolCalls = parts
      .filter((part) => part.type === "toolCall")
      .map((part) => ({ name: part.name ?? "", input: JSON.stringify(part.arguments ?? {}) }));
    const texts = parts.filter((part) => part.type === "text").map((part) => part.text ?? "");
    // skill:// の解決先が写しなのか実際に入っている SKILL なのかは、read の結果で分かる。
    const successfulReads = new Map(
      events
        .filter(
          (event) =>
            event.type === "tool_execution_end" &&
            event.toolName === "read" &&
            event.isError === false,
        )
        .map((event) => [event.toolCallId, event.result?.details]),
    );
    const reads = this.skillReads({
      readPaths: parts.flatMap((part) => {
        if (part.type !== "toolCall" || !part.id || !successfulReads.has(part.id)) {
          return [];
        }
        const details = successfulReads.get(part.id);

        if (details?.displayReadTargets) {
          return details.displayReadTargets;
        }

        if (details?.resolvedPath) {
          return [details.resolvedPath];
        }
        const read = String(part.arguments?.path ?? "");

        if (!read.startsWith("skill://")) {
          return [read];
        }
        return [];
      }),
      sandbox: args.sandbox,
    });
    const skillsRead = new Set(reads.own);

    // 本文を依頼に渡した SKILL は、開いたものとして数える
    if (invoked) {
      skillsRead.add(entry);
    }
    const usages = events
      .filter((event) => event.type === "message_end" && event.message?.role === "assistant")
      .map((event) => event.message?.usage);
    const prompts = usages.map(
      (usage) => (usage?.input ?? 0) + (usage?.cacheRead ?? 0) + (usage?.cacheWrite ?? 0),
    );
    const completion = usages.reduce((sum, usage) => sum + (usage?.output ?? 0), 0);
    const prompt = prompts.reduce((sum, tokens) => sum + tokens, 0);
    const metadata = {
      session,
      // 最初の request の入力は、system prompt と依頼の大きさ
      firstPromptTokens: prompts[0] ?? 0,
      skillsRead: [...skillsRead],
      foreignSkillReads: reads.foreign,
      reply: texts.at(-1) ?? "",
      texts,
      toolCalls,
      commands: parts
        .filter((part) => part.type === "toolCall" && part.name === "bash")
        .map((part) => String(part.arguments?.command ?? "")),
      gh: await this.shimCalls(path.join(args.sandbox.bin, ".gh_history")),
      orca: await this.shimCalls(path.join(args.sandbox.bin, ".orca_history")),
      ...(await this.repoState({ cwd, before })),
    };
    const gitLog = await this.run({
      command: "bash",
      argv: [
        "-c",
        "git status --short --branch && git log --all --decorate --stat --format='--- %h%d%n%B' -n 10",
      ],
      cwd,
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

${gitLog.stdout || "（git の repo ではない）"}`;
    return { output, metadata, tokenUsage: { prompt, completion, total: prompt + completion } };
  }
}
