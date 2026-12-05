import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { layerdArchitecture, testing, typescript } from "../../packages/oxlint-config/src/index.ts";

const packageDir = path.resolve(import.meta.dirname, "../../packages/oxlint-config");

/**
 * Agent が変えた TS ファイルを `@taiki-kuraishi/oxlint-config` の typescript・layerdArchitecture・testing で lint し、diagnostic の数で採点する
 * 1. TS の変更が無ければ落とす
 */
// oxlint-disable-next-line kstack/object-params -- promptfoo の javascript assertion の形に合わせる
export default async function lint(
  _output: string,
  context: { metadata: { files: Record<string, string> } },
) {
  const dir = await mkdtemp(path.join(tmpdir(), "kstack-ablation-oxlint-"));

  try {
    const configs = { typescript, layerdArchitecture, testing };

    for (const [name, config] of Object.entries(configs)) {
      // 一時ディレクトリからは package 名で plugin を引けないので、build した plugin の path にする
      await writeFile(
        path.join(dir, `${name}.json`),
        JSON.stringify(config).replaceAll(
          "@taiki-kuraishi/oxlint-config/plugin",
          path.join(packageDir, "dist/plugin.mjs"),
        ),
      );
    }
    await writeFile(
      path.join(dir, "oxlintrc.json"),
      JSON.stringify({ extends: Object.keys(configs).map((name) => `./${name}.json`) }),
    );
    // 消したファイルは中身が空で届く
    const files = Object.entries(context.metadata.files).filter(
      ([file, text]) => /\.tsx?$/u.test(file) && text !== "",
    );

    // Step 1: TS の変更が無ければ落とす
    if (files.length === 0) {
      return { pass: false, score: 0, reason: "TS の変更が無い" };
    }

    for (const [file, text] of files) {
      const target = path.join(dir, "src", file);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, text);
    }
    const result = spawnSync(
      path.join(packageDir, "node_modules/.bin/oxlint"),
      ["-c", "oxlintrc.json", "--format", "json", "src"],
      { cwd: dir, encoding: "utf8" },
    );

    // 採点の仕組みの失敗を、agent のコードの lint の数と取り違えない
    if (result.status !== 0 && result.status !== 1) {
      throw new Error(`oxlint が ${result.status} で終わった: ${result.stderr}${result.stdout}`);
    }
    const diagnostics: { code: string }[] = JSON.parse(result.stdout).diagnostics;
    return {
      pass: diagnostics.length === 0,
      score: 1 / (1 + diagnostics.length),
      reason: `${diagnostics.length} 件: ${diagnostics.map((diagnostic) => diagnostic.code).join(", ")}`,
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
