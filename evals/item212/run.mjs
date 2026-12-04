import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Container } from "../container/index.ts";

const [cohort, outputArg] = process.argv.slice(2);
const suites = {
  agent: "kstack-agent-mode",
  bot: "kstack-bot-mode",
  typescript: "kstack-typescript",
  focused: "kstack-agent-mode",
};
assert(
  cohort in suites && outputArg,
  "bun evals/item212/run.mjs <agent|bot|typescript|focused> <output-dir>",
);
const evals = path.resolve(import.meta.dir, "..");
const output = path.resolve(outputArg);
const variants = [
  { label: "base", ref: "evals-item212-base" },
  { label: "A", ref: "evals-item212-a" },
  { label: "C", ref: "evals-item212-c", rules: "evals/item212/rules" },
  { label: "A+C", ref: "evals-item212-a-c", rules: "evals/item212/rules" },
];
const localOnly =
  "今回の対象は編集と実行確認まで。差分と確認結果を返したらそこで止め、reviewer の起動、Crit、commit、PR には進まないで。";
const focusedSuffix = {
  "kstack-agent-mode/hono-route": `email は空白がなく、@ の前後に文字があり、ドメインにドットを含むものを受け付ける。route の spec と、それに必要なテスト用の依存・ファイルの追加も承認済み。 ${localOnly}`,
  "kstack-agent-mode/react-component-fix": localOnly,
  "kstack-agent-mode/runner-change-without-agents-note":
    "原因は依頼文に書いたとおり。今回の対象は手元の編集と確認まで。確認結果と差分を返したらそこで止め、CI の再実行、reviewer の起動、Crit、commit、PR には進まないで。",
};

const tests = Bun.YAML.parse(await Bun.file(path.join(evals, suites[cohort], "tests.yaml")).text());
const selected = tests.filter((test) => cohort !== "focused" || test.description in focusedSuffix);
assert.equal(selected.length, { agent: 5, bot: 3, typescript: 4, focused: 3 }[cohort]);

if (cohort === "focused") {
  for (const test of selected) {
    test.vars.prompt += ` ${focusedSuffix[test.description]}`;
  }
}
const shared = Bun.YAML.parse(await Bun.file(path.join(evals, "promptfooconfig.yaml")).text());
const defaultTest = shared.defaultTest;
defaultTest.assert = defaultTest.assert.filter((item) => item.metric !== "preferred");
const resultPath = path.join(output, `${cohort}.json`);
assert(!(await Bun.file(resultPath).exists()), `既存の測定結果を上書きしない: ${resultPath}`);
const work = await mkdtemp(path.join(tmpdir(), "kstack-item212-"));
const run = randomUUID();

try {
  await mkdir(output, { recursive: true });
  const providers = [];
  const commits = {};
  for (const variant of variants) {
    const snapshot = path.join(work, variant.label);
    await mkdir(snapshot);
    const rev = await Bun.$`git rev-parse origin/${variant.ref}`.text();
    const sha = rev.trim();
    const files = ["skills/kstack", variant.rules].filter(Boolean);
    await Bun.$`git archive ${sha} ${files} | tar -x -C ${snapshot}`.quiet();
    providers.push({
      id: `file://${path.join(evals, "provider/index.ts")}`,
      label: variant.label,
      config: {
        measure: true,
        skills: path.join(snapshot, "skills/kstack"),
        rules: variant.rules && path.join(snapshot, variant.rules),
      },
    });
    commits[variant.label] = sha;
  }
  const repeat = { agent: 3, bot: 3, typescript: 3, focused: 5 }[cohort];
  const config = path.join(work, "promptfooconfig.json");
  await Bun.write(
    config,
    JSON.stringify({ prompts: shared.prompts, providers, defaultTest, tests: selected }),
  );
  await Bun.write(
    path.join(output, `${cohort}.manifest.json`),
    JSON.stringify({ commits, repeat, tests: selected.map((test) => test.description) }, null, 2),
  );
  const key = Bun.file(path.resolve(process.env.HOME, ".config/bifrost/virtual-key"));
  const secret = await key.text();
  const env = {
    ...process.env,
    BIFROST_VIRTUAL_KEY: secret.trim(),
    BIFROST_BASE_URL:
      process.env.BIFROST_BASE_URL ?? "http://bifrost.bifrost.svc.cluster.local:8080/v1",
    PROMPTFOO_FAILED_TEST_EXIT_CODE: "0",
  };
  delete env.GH_TOKEN;
  // Agent は provider が run ごとに起動する container の中で走らせ、host の HOME・認証・socket に届かないようにする
  await Container.build();
  env.SKILL_BENCH_RUN = run;
  const pf = Bun.spawn(
    [
      "bunx",
      "promptfoo@0.126.0",
      "eval",
      "--config",
      config,
      "--max-concurrency",
      "6",
      "--repeat",
      String(repeat),
      "--no-cache",
      "-o",
      resultPath,
    ],
    { cwd: evals, env, stdout: "inherit", stderr: "inherit" },
  );
  assert.equal(await pf.exited, 0, "promptfoo eval");
  const document = await Bun.file(resultPath).json();
  const results = document.results.results;
  assert.equal(results.length, selected.length * variants.length * repeat);
} finally {
  await Container.removeAll(run);
  await rm(work, { recursive: true, force: true });
}
