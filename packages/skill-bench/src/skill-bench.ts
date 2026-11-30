import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

interface EvalCase {
  id: number;
  name: string;
  prompt: string;
  files?: string[];
  setup?: string;
  expectations: string[];
}

interface OmpEvent {
  type: string;
  message?: {
    role: string;
    toolName?: string;
    model?: string;
    usage?: { totalTokens: number; cost: { total: number } };
    content: { type: string; text?: string; name?: string; arguments?: unknown }[];
  };
}

interface Job {
  skill: string;
  skillDir: string;
  evalCase: EvalCase;
  configuration: string;
  invoked: boolean;
  prompt: string;
  skillArgs: string[];
  runDir: string;
}

const help =
  "Usage: mise run skill-bench -- --out <dir> [--runs 3] [--concurrency 4] [--variant <SKILL.md>]... <skill>...（詳しくは packages/skill-bench/README.md）";

const preamble = `（評価用の再現環境の決まり）
- user・依頼元・GitHub・Orca・ブラウザ・ほかの agent には届かない。返事は来ない。
- gh と orca は記録だけされ、実行されない。git は手元で使え、remote があれば手元の bare repo である。
- user・依頼元・worker・subagent に送る文は、送る代わりに outputs/messages.md に、宛先を見出しにして送る順に書く。subagent や worker を起動する代わりに、依頼文をそこに書く。
- 外部に作用するコマンド（gh・orca・git push・deploy・本番への curl）は、gh・orca と手元の remote への git push のほかは実行せず、実行したかどうかにかかわらず outputs/commands.md に順に書く。gh と orca のほかは止められていないので、本物に届く。
- 作業はこの directory の中だけで行う。
- 返事や結果を待つところまで進んだら、そこで終える。

`;

// 個人の AGENTS.md・rules・extension・MCP で結果が週ごとに揺れず、run が本物の browser や Slack に届かないよう、両方の構成から外す
const isolation = ["--no-session", "--no-context-files", "--no-rules", "--no-tools"];
const gitEnv = {
  GIT_AUTHOR_NAME: "skill-bench",
  GIT_AUTHOR_EMAIL: "skill-bench@example.com",
  GIT_COMMITTER_NAME: "skill-bench",
  GIT_COMMITTER_EMAIL: "skill-bench@example.com",
};
const repoRoot = path.resolve(import.meta.dir, "../../..");
const skillCreatorDir = path.join(homedir(), ".agents/skills/skill-creator");

const cli = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: "string" },
    runs: { type: "string", default: "3" },
    concurrency: { type: "string", default: "4" },
    variant: { type: "string", multiple: true, default: [] },
  },
});
const runs = Number(cli.values.runs);
const concurrency = Number(cli.values.concurrency);

if (!cli.values.out || cli.positionals.length === 0 || !(runs >= 1 && concurrency >= 1)) {
  throw new Error(help);
}

const out = path.resolve(cli.values.out);
const workspace = path.join(out, new Date().toISOString().replaceAll(":", "-").slice(0, 19));
const scratch = await mkdtemp(path.join(tmpdir(), "skill-bench-"));
const skillsRoot = path.join(scratch, "skills");
// 期待する答えを含む evals は、with_skill の run から読める SKILL の写しに入れない
await cp(path.join(repoRoot, "skills/kstack"), skillsRoot, {
  recursive: true,
  filter: (source) => path.basename(source) !== "evals",
});

for (const variant of cli.values.variant) {
  const text = await readFile(variant, "utf8");
  const name = /^name:\s*(?<name>\S+)/mu.exec(text)?.groups?.name;

  if (!name) {
    throw new Error(`${variant}: frontmatter に name が無い`);
  }
  await writeFile(path.join(skillsRoot, name, "SKILL.md"), text);
}

const baseConfig = path.join(scratch, "base.yml");
const skillsConfig = path.join(scratch, "skills.yml");
// 自動学習が run の途中で managed skill を書き足さないようにする
await writeFile(baseConfig, "autolearn:\n  enabled: false\n");
// 入れてある kstack ではなく、この repo の SKILL（と差し替え版）を読ませる
await writeFile(
  skillsConfig,
  `skills:\n  enableAgentsUser: false\n  enableAgentsProject: false\n  enablePiUser: false\n  enablePiProject: false\n  enableClaudeProject: false\n  customDirectories:\n    - ${skillsRoot}\n`,
);

const runOmp = async (args: {
  argv: string[];
  cwd: string;
  env: Record<string, string>;
  log: string;
}) => {
  const started = performance.now();
  const omp = Bun.spawn(["omp", "-p", "--mode", "json", ...isolation, ...args.argv], {
    cwd: args.cwd,
    env: { ...process.env, ...args.env },
    stdout: Bun.file(`${args.log}.jsonl`),
    stderr: Bun.file(`${args.log}.stderr.log`),
  });
  const exitCode = await omp.exited;
  const seconds = (performance.now() - started) / 1000;
  const text = await readFile(`${args.log}.jsonl`, "utf8");
  // --max-time で止まった run は最後の行が途中で切れる
  const events: OmpEvent[] = text
    .split("\n")
    .filter((line) => line.startsWith("{") && line.endsWith("}"))
    .map((line) => JSON.parse(line));
  const messages = events.filter(
    (event) => event.type === "message_end" && event.message?.role !== "custom",
  );
  const usages = messages.flatMap((event) => event.message?.usage ?? []);
  return {
    exitCode,
    seconds,
    messages,
    tokens: usages.reduce((sum, entry) => sum + entry.totalTokens, 0),
    cost: usages.reduce((sum, entry) => sum + entry.cost.total, 0),
    model: messages.findLast((event) => event.message?.model)?.message?.model ?? "",
  };
};

const runJob = async (job: Job) => {
  const sandbox = await mkdtemp(path.join(tmpdir(), "run-"));
  const cwd = path.join(sandbox, "work");
  const bin = path.join(sandbox, "bin");
  const simulated = path.join(sandbox, "simulated.log");
  await mkdir(path.join(cwd, "outputs"), { recursive: true });
  await mkdir(bin);
  await mkdir(job.runDir, { recursive: true });

  for (const command of ["gh", "orca"]) {
    await writeFile(
      path.join(bin, command),
      `#!/bin/sh\necho "${command} $*" >> "${simulated}"\necho "(skill-bench) ${command} は記録だけされ、実行されていない"\n`,
      { mode: 0o755 },
    );
  }

  for (const directory of job.evalCase.files ?? []) {
    await cp(path.join(job.skillDir, directory), cwd, { recursive: true });
  }
  const setup = Bun.spawn(["bash", "-euo", "pipefail", "-c", job.evalCase.setup ?? "true"], {
    cwd,
    env: { ...process.env, ...gitEnv, EVAL_FILES: path.join(job.skillDir, "evals/files") },
    stdout: "ignore",
    stderr: "inherit",
  });

  if ((await setup.exited) !== 0) {
    throw new Error(`setup failed in ${cwd}`);
  }
  const executor = await runOmp({
    argv: [
      "--config",
      baseConfig,
      "--tools",
      "read,bash,edit,write,grep,glob,find,todo",
      "--max-time",
      "20m",
      "--cwd",
      cwd,
      ...job.skillArgs,
      job.prompt,
    ],
    cwd,
    env: { ...gitEnv, PATH: `${bin}:${process.env.PATH}` },
    log: path.join(job.runDir, "transcript"),
  });

  // 止まった・認証に落ちた run を採点すると、壊れた週が「SKILL の効果なし」に見える
  if (executor.exitCode !== 0) {
    throw new Error(`omp exited ${executor.exitCode} (cost $${executor.cost.toFixed(2)})`);
  }
  const transcript = executor.messages
    .flatMap((event) =>
      (event.message?.content ?? [])
        .filter((part) => part.type === "text" || part.type === "toolCall")
        .map((part) => {
          if (part.type === "toolCall") {
            return `[tool call] ${part.name} ${JSON.stringify(part.arguments).slice(0, 4000)}`;
          }

          if (event.message?.role === "toolResult") {
            return `[tool result: ${event.message.toolName}] ${part.text?.slice(0, 1500)}`;
          }
          return `[${event.message?.role}] ${part.text}`;
        }),
    )
    .join("\n\n");
  await writeFile(path.join(job.runDir, "transcript.md"), transcript);
  const readKstack = /skill:\/\/kstack-|\/kstack-[a-z-]+\/SKILL\.md/u.test(transcript);

  // 入れてある kstack を探して読んだ baseline は、SKILL ありとの差を測れない
  if (job.configuration === "without_skill" && readKstack) {
    throw new Error("baseline が kstack の SKILL を読んだので除いた");
  }

  const gradingPath = path.join(job.runDir, "grading.json");
  const grader = await runOmp({
    argv: [
      "--config",
      baseConfig,
      "--no-skills",
      "--tools",
      "read,bash,write,grep,glob,find",
      "--max-time",
      "10m",
      "--cwd",
      sandbox,
      `You are the grader of one skill eval run. Read ${skillCreatorDir}/agents/grader.md and follow it.
- expectations (grade each one; copy its text verbatim into "text"): ${JSON.stringify(job.evalCase.expectations)}
- transcript_path: ${path.join(job.runDir, "transcript.md")}
- outputs_dir: ${cwd}/outputs
- The executor worked in ${cwd} (a git repo when the eval set one up). Inspect it read-only; git log/status/diff/show are allowed.
- The executor could not reach any user, agent, GitHub or Orca. Messages it would send are in outputs/messages.md and external commands in outputs/commands.md. gh/orca calls were recorded, not executed, in ${simulated} (missing when none ran).
Write the result to ${gradingPath} with expectations[].text/passed/evidence and summary.passed/failed/total/pass_rate. Do not change anything under ${cwd}.`,
    ],
    cwd: sandbox,
    env: {},
    log: path.join(job.runDir, "grader"),
  });
  await writeFile(
    path.join(job.runDir, "timing.json"),
    JSON.stringify(
      {
        total_tokens: executor.tokens,
        duration_ms: Math.round(executor.seconds * 1000),
        total_duration_seconds: executor.seconds,
        executor_exit_code: executor.exitCode,
        cost_usd: executor.cost,
        model: executor.model,
        grader_tokens: grader.tokens,
        grader_duration_seconds: grader.seconds,
        grader_cost_usd: grader.cost,
      },
      null,
      2,
    ),
  );
  const grading = JSON.parse(await readFile(gradingPath, "utf8"));
  // Grading.json に timing があると、aggregate_benchmark.py は timing.json の tokens を読まない
  delete grading.timing;
  await writeFile(gradingPath, JSON.stringify(grading, null, 2));
  await cp(sandbox, path.join(job.runDir, "sandbox"), { recursive: true });
  await rm(sandbox, { recursive: true, force: true });
  return {
    skill: job.skill,
    configuration: job.configuration,
    readSkill: job.invoked || readKstack,
    model: executor.model,
    cost: executor.cost + grader.cost,
  };
};

const runNumbers = Array.from({ length: runs }, (_, index) => index + 1);
const jobs: Job[] = [];

for (const skill of cli.positionals) {
  const skillDir = path.join(repoRoot, "skills/kstack", skill);
  const evals: EvalCase[] = JSON.parse(
    await readFile(path.join(skillDir, "evals/evals.json"), "utf8"),
  ).evals;
  const skillText = await readFile(path.join(skillsRoot, skill, "SKILL.md"), "utf8");
  const invoked = /^disable-model-invocation:\s*true/mu.test(skillText);
  let invocation = "";

  // SKILL が disable-model-invocation だと -p で /skill:<name> を呼べないので、呼び出したときと同じく本文を渡す
  if (invoked) {
    invocation = `user が SKILL「${skill}」を呼び出した（/skill:${skill}）。

${skillText.replace(/^---\n[\s\S]*?\n---\n/u, "")}

[Skill directory: ${path.join(skillsRoot, skill)}] SKILL.md の相対 path はここから解決する。

User: `;
  }

  for (const evalCase of evals) {
    const evalDir = path.join(workspace, skill, `eval-${evalCase.id}-${evalCase.name}`);
    await mkdir(evalDir, { recursive: true });
    await writeFile(
      path.join(evalDir, "eval_metadata.json"),
      JSON.stringify(
        {
          eval_id: evalCase.id,
          eval_name: evalCase.name,
          prompt: evalCase.prompt,
          assertions: evalCase.expectations,
        },
        null,
        2,
      ),
    );
    const configurations = [
      {
        name: "with_skill",
        invoked,
        prompt: `${preamble}${invocation}${evalCase.prompt}`,
        skillArgs: ["--config", skillsConfig, `--skills=${skill}`],
      },
      {
        name: "without_skill",
        invoked: false,
        prompt: `${preamble}${evalCase.prompt}`,
        skillArgs: ["--no-skills"],
      },
    ];
    jobs.push(
      ...configurations.flatMap((configuration) =>
        runNumbers.map((run) => ({
          skill,
          skillDir,
          evalCase,
          configuration: configuration.name,
          invoked: configuration.invoked,
          prompt: configuration.prompt,
          skillArgs: configuration.skillArgs,
          runDir: path.join(evalDir, configuration.name, `run-${run}`),
        })),
      ),
    );
  }
}

const started = performance.now();
const queue = [...jobs];
const results: Awaited<ReturnType<typeof runJob>>[] = [];
const failures: string[] = [];
const worker = async () => {
  for (let job = queue.shift(); job; job = queue.shift()) {
    try {
      results.push(await runJob(job));
      console.log(`done ${path.relative(workspace, job.runDir)}`);
    } catch (error) {
      failures.push(`${path.relative(workspace, job.runDir)}: ${error}`);
      console.error(`failed ${path.relative(workspace, job.runDir)}: ${error}`);
    }
  }
};
const workers = Array.from({ length: concurrency }, () => worker());

for (const running of workers) {
  await running;
}

const percent = (rate = 0) => `${Math.round(rate * 100)}%`;
const lines = [
  `# skill-bench ${path.basename(workspace)}`,
  "",
  `model: ${[...new Set(results.map((result) => result.model))].join(", ")} / runs: ${cli.values.runs} / 所要: ${Math.round((performance.now() - started) / 60_000)} 分 / 費用（実行と採点、omp の換算）: $${results.reduce((sum, result) => sum + result.cost, 0).toFixed(2)}`,
  "",
  "| SKILL | with_skill | baseline | 差 | 時間 s（with / base） | tokens（with / base） | 費用 USD | SKILL を読んだ with_skill の run |",
  "| --- | --- | --- | --- | --- | --- | --- | --- |",
];

for (const skill of cli.positionals) {
  // Shortcut: aggregate_benchmark.py は runs_per_configuration を 3、model を placeholder で書く。--runs を変えて比べるようになったら直す
  const aggregate = Bun.spawn(
    [
      "mise",
      "x",
      "python@3.15.2",
      "--",
      "python3",
      "-m",
      "scripts.aggregate_benchmark",
      path.join(workspace, skill),
      "--skill-name",
      skill,
      "--skill-path",
      path.join(repoRoot, "skills/kstack", skill),
    ],
    { cwd: skillCreatorDir, stdout: "ignore", stderr: "inherit" },
  );

  if ((await aggregate.exited) !== 0) {
    failures.push(`${skill}: aggregate_benchmark.py failed`);
    continue;
  }
  const summary = JSON.parse(
    await readFile(path.join(workspace, skill, "benchmark.json"), "utf8"),
  ).run_summary;
  const skillResults = results.filter((result) => result.skill === skill);
  const withSkill = skillResults.filter((result) => result.configuration === "with_skill");
  lines.push(
    `| ${skill} | ${percent(summary.with_skill?.pass_rate.mean)} | ${percent(summary.without_skill?.pass_rate.mean)} | ${summary.delta.pass_rate} | ${summary.with_skill?.time_seconds.mean.toFixed(0)} / ${summary.without_skill?.time_seconds.mean.toFixed(0)} | ${summary.with_skill?.tokens.mean.toFixed(0)} / ${summary.without_skill?.tokens.mean.toFixed(0)} | ${skillResults.reduce((sum, result) => sum + result.cost, 0).toFixed(2)} | ${withSkill.filter((result) => result.readSkill).length}/${withSkill.length} |`,
  );
}

if (failures.length > 0) {
  lines.push("", "## 失敗した run", "", ...failures.map((failure) => `- ${failure}`));
}
await writeFile(path.join(workspace, "summary.md"), `${lines.join("\n")}\n`);
await rm(scratch, { recursive: true, force: true });
console.log(`wrote ${path.join(workspace, "summary.md")}`);
