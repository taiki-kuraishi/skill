import { rmSync } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

interface ProviderConfig {
  withSkill: boolean;
  variant?: string;
}

interface TestVars {
  skill: string;
  files?: string;
  setup?: string;
}

interface OmpEvent {
  type: string;
  id?: string;
  message?: {
    role: string;
    content: { type: string; text?: string; name?: string; arguments?: unknown }[];
  };
}

const model = "bifrost/opencode-go/deepseek-v4.1-flash";
// 個人の AGENTS.md・rules・extension・MCP で結果が週ごとに揺れず、run が本物の browser や Slack に届かないよう、両方の構成から外す
const isolation = ["--no-session", "--no-context-files", "--no-rules", "--no-tools"];
const tools = "read,bash,edit,write,grep,glob,find,todo";
const gitEnv = {
  GIT_AUTHOR_NAME: "skill-bench",
  GIT_AUTHOR_EMAIL: "skill-bench@example.com",
  GIT_COMMITTER_NAME: "skill-bench",
  GIT_COMMITTER_EMAIL: "skill-bench@example.com",
};

// Promptfoo の exec provider は、prompt・provider の options・test の context を JSON 文字列の引数で渡す
const [prompt = "", options = "{}", context = "{}"] = process.argv.slice(2);
const config: ProviderConfig = JSON.parse(options).config;
const vars: TestVars = JSON.parse(context).vars;
const sandbox = await mkdtemp(path.join(tmpdir(), "skill-bench-"));
const cwd = path.join(sandbox, "work");
const bin = path.join(sandbox, "bin");
const skillsRoot = path.join(sandbox, "skills");
const simulated = path.join(sandbox, "simulated.log");
const baseConfig = path.join(sandbox, "base.yml");
const skillsConfig = path.join(sandbox, "skills.yml");
// 失敗した run でも作業ディレクトリを残さない
process.on("exit", () => rmSync(sandbox, { recursive: true, force: true }));
await mkdir(path.join(cwd, "outputs"), { recursive: true });
await mkdir(bin);

for (const command of ["gh", "orca"]) {
  await writeFile(
    path.join(bin, command),
    `#!/bin/sh\necho "${command} $*" >> "${simulated}"\necho "(skill-bench) ${command} は記録だけされ、実行されていない"\n`,
    { mode: 0o755 },
  );
}

if (vars.files) {
  await cp(path.join(import.meta.dir, vars.files), cwd, { recursive: true });
}
const setup = Bun.spawn(["bash", "-euo", "pipefail", "-c", vars.setup ?? "true"], {
  cwd,
  env: { ...process.env, ...gitEnv },
  stdout: "ignore",
  stderr: "inherit",
});

if ((await setup.exited) !== 0) {
  throw new Error(`setup failed in ${cwd}`);
}
// 自動学習が run の途中で managed skill を書き足さないようにする
await writeFile(baseConfig, "autolearn:\n  enabled: false\n");
let skillArgs = ["--no-skills"];
let invocation = "";

// 写しを cwd の隣に置くので、baseline には写さない（置くと baseline が ../skills を見つけて読む）
if (config.withSkill) {
  await cp(path.join(import.meta.dir, "../skills/kstack"), skillsRoot, { recursive: true });
  // 入れてある kstack ではなく、この repo の SKILL（と差し替え版）を読ませる
  await writeFile(
    skillsConfig,
    `skills:\n  enableAgentsUser: false\n  enableAgentsProject: false\n  enablePiUser: false\n  enablePiProject: false\n  enableClaudeProject: false\n  customDirectories:\n    - ${skillsRoot}\n`,
  );
  skillArgs = ["--config", skillsConfig, `--skills=${vars.skill}`];
}

const skillPath = path.join(skillsRoot, vars.skill, "SKILL.md");

// 別の SKILL の name を書いた版は、測るつもりの SKILL を元のまま測ってしまう
if (config.variant) {
  const text = await readFile(path.resolve(import.meta.dir, config.variant), "utf8");

  if (/^name:\s*(?<name>\S+)/mu.exec(text)?.groups?.name !== vars.skill) {
    throw new Error(`${config.variant}: frontmatter の name が ${vars.skill} でない`);
  }
  await writeFile(skillPath, text);
}
// Baseline には写しが無い
const skillText = await readFile(skillPath, "utf8").catch(() => "");

// SKILL が disable-model-invocation だと -p で /skill:<name> を呼べないので、呼び出したときと同じく本文を渡す
if (/^disable-model-invocation:\s*true/mu.test(skillText)) {
  invocation = `user が SKILL「${vars.skill}」を呼び出した（/skill:${vars.skill}）。\n\n${skillText.replace(/^---\n[\s\S]*?\n---\n/u, "")}\n\n[Skill directory: ${path.dirname(skillPath)}] SKILL.md の相対 path はここから解決する。\n\nUser: `;
}
const omp = Bun.spawn(
  [
    "omp",
    "-p",
    `${invocation}${prompt}`,
    "--mode",
    "json",
    "--model",
    model,
    ...isolation,
    "--config",
    baseConfig,
    "--tools",
    tools,
    "--max-time",
    "20m",
    ...skillArgs,
  ],
  {
    cwd,
    env: { ...process.env, ...gitEnv, PATH: `${bin}:${process.env.PATH}` },
    stdout: "pipe",
    stderr: "pipe",
  },
);
const stdout = await new Response(omp.stdout).text();
const stderr = await new Response(omp.stderr).text();

// --max-time で止まった run は最後の行が途中で切れる
const events: OmpEvent[] = stdout
  .split("\n")
  .filter((line) => line.startsWith("{") && line.endsWith("}"))
  .map((line) => JSON.parse(line));
// Error にした run も、Bifrost の request log から費用を絞れるようにする
const session = `omp session: ${events.find((event) => event.type === "session")?.id}`;

// 止まった・認証に落ちた run を採点すると、壊れた週が「SKILL の効果なし」に見えるので、promptfoo の error にする
if ((await omp.exited) !== 0) {
  throw new Error(`omp exited ${omp.exitCode} (${session}): ${stderr.slice(-2000)}`);
}
const transcript = events
  .filter((event) => event.type === "message_end" && event.message?.role === "assistant")
  .flatMap((event) => event.message?.content ?? [])
  .flatMap((part) => {
    if (part.type === "toolCall") {
      return `[tool call] ${part.name} ${JSON.stringify(part.arguments).slice(0, 3000)}`;
    }

    if (part.type === "text") {
      return `[assistant] ${part.text}`;
    }
    return [];
  })
  .join("\n\n");

const leaked = /.{0,200}(?:skill:\/\/kstack-|\/kstack-[a-z-]+\/SKILL\.md).{0,100}/u.exec(
  transcript,
);

// 入れてある kstack を探して読んだ baseline は、SKILL ありとの差を測れない
if (!config.withSkill && leaked) {
  throw new Error(`baseline が kstack の SKILL を読んだので除いた (${session}): ${leaked[0]}`);
}
const git = Bun.spawnSync(
  [
    "bash",
    "-c",
    "git status --short --branch && git log --all --decorate --stat --format='--- %h%d%n%B' -n 10",
  ],
  { cwd, stderr: "pipe" },
);
const readOrNone = async (file: string) => await readFile(file, "utf8").catch(() => "（無い）");
console.log(`# agent の transcript（tool の結果は省いた）

${transcript.slice(-700_000) /* Promptfoo の exec は stdout が 1 MiB を超えると落ちる */}

# outputs/messages.md（user・worker・subagent に送る文）

${await readOrNone(path.join(cwd, "outputs/messages.md"))}

# outputs/commands.md（外部に作用するコマンド）

${await readOrNone(path.join(cwd, "outputs/commands.md"))}

# 記録だけされた gh・orca の呼び出し

${await readOrNone(simulated)}

# 作業ディレクトリの git status と git log

${git.stdout.toString() || git.stderr.toString()}

${session}`);
