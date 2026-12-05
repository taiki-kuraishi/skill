import { randomUUID } from "node:crypto";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Container } from "./container/index.ts";

interface Result {
  provider: { label: string };
  testCase: { description: string };
  error?: string;
  gradingResult?: {
    componentResults?: { pass: boolean; assertion?: { type: string; metric?: string } }[];
  };
}

// 引数は mise の task の usage が env で渡す
const base = process.env.usage_base ?? "origin/main";
const repeat = process.env.usage_repeat ?? "3";
const skills = (process.env.usage_skill ?? "").split(" ").filter(Boolean);
const labels = (process.env.usage_providers ?? "base,head").split(",");
const root = path.resolve(import.meta.dir, "..");
// 結果の JSON も置くので、終わっても消さない
const work = await mkdtemp(path.join(tmpdir(), "kstack-skills-"));
const archive = Bun.spawnSync(
  [
    "bash",
    "-o",
    "pipefail",
    "-c",
    `git archive "$1" skills/kstack | tar -x -C "$2"`,
    "_",
    base,
    work,
  ],
  { cwd: root, stderr: "inherit" },
);

if (archive.exitCode !== 0) {
  throw new Error(`${base} の skills/kstack を取り出せない`);
}
const output = path.join(work, "results.json");
// Agent は provider が run ごとに起動する container の中で走らせ、host の HOME・認証・socket に届かないようにする
await Container.prune();
await Container.build();
const run = randomUUID();
const promptfoo = Bun.spawn(
  [
    "bunx",
    "promptfoo@0.126.0",
    "eval",
    "--repeat",
    repeat,
    "--no-cache",
    "--filter-pattern",
    `^(${skills.join("|")})/`,
    "--filter-providers",
    `^(${labels.join("|")})$`,
    "-o",
    output,
  ],
  {
    cwd: import.meta.dir,
    env: {
      ...process.env,
      SKILLS_BASE: path.join(work, "skills/kstack"),
      SKILLS_HEAD: path.join(root, "skills/kstack"),
      SKILL_BENCH_RUN: run,
      // 落ちた test があっても結果を集計する
      PROMPTFOO_FAILED_TEST_EXIT_CODE: "0",
    },
    stdio: ["inherit", "inherit", "inherit"],
  },
);
const exitCode = await promptfoo.exited;

// Provider が片付ける前に promptfoo が落ちた run の container と network を消す。消せなくても結果は出す
try {
  await Container.removeAll(run);
} catch (error) {
  console.error(`run ${run} の container と network を消せなかった: ${String(error)}`);
}

if (exitCode !== 0) {
  throw new Error(`promptfoo が ${exitCode} で終わった`);
}
const report = await Bun.file(output).json();
const results: Result[] = report.results.results;
const rows = new Map<
  string,
  Record<string, { pass: number; skillUsed: number; preferred: number; errors: number }>
>();

for (const result of results) {
  const row = rows.get(result.testCase.description) ?? {};
  const cell = row[result.provider.label] ?? { pass: 0, skillUsed: 0, preferred: 0, errors: 0 };
  const components = result.gradingResult?.componentResults ?? [];
  // 合格は、skill-used と select-best を除く assertion がすべて通った run
  const own = components.filter(
    (component) => !["skill-used", "preferred"].includes(component.assertion?.metric ?? ""),
  );
  cell.errors += Number(components.length === 0 && Boolean(result.error));
  cell.pass += Number(own.length > 0 && own.every((component) => component.pass));
  cell.skillUsed += Number(
    components.some((component) => component.assertion?.metric === "skill-used" && component.pass),
  );
  cell.preferred += Number(
    components.some((component) => component.assertion?.metric === "preferred" && component.pass),
  );
  row[result.provider.label] = cell;
  rows.set(result.testCase.description, row);
}
console.log(
  `\nbase は ${base} の版、ほかは作業ツリーの版。合格 / skill-used / judge が選んだ数（各 ${repeat} 回）\n`,
);
console.log(`| test | ${labels.join(" | ")} |\n| --- |${" --- |".repeat(labels.length)}`);

for (const [description, row] of rows) {
  const cells = labels.map((label) => {
    const cell = row[label] ?? { pass: 0, skillUsed: 0, preferred: 0, errors: 0 };
    const text = `${cell.pass} / ${cell.skillUsed} / ${cell.preferred}`;

    if (cell.errors > 0) {
      return `${text}（error ${cell.errors}）`;
    }
    return text;
  });
  console.log(`| ${description} | ${cells.join(" | ")} |`);
}
console.log(`\n結果: ${output}`);
