import { afterAll, beforeAll, describe, expect, it, setDefaultTimeout } from "bun:test";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { homedir, networkInterfaces, tmpdir } from "node:os";
import path from "node:path";
import { Container, home, label } from "../container/index.ts";

// Container の起動と docker exec は数秒かかる
setDefaultTimeout(60_000);

// 本物の認証・制御の経路と同じ名前の env。host に無ければ置き、container に渡らないことを確かめる
const hostSecrets = {
  GH_TOKEN: "canary-gh-token",
  GITHUB_TOKEN: "canary-github-token",
  ORCA_AGENT_SESSION_ID: "orca_session_id:00000000-0000-0000-0000-000000000000",
  ORCA_AGENT_SESSION_SPAWN_TOKEN: "canary-orca-token",
  AWS_ACCESS_KEY_ID: "canary-aws-key",
  AWS_SECRET_ACCESS_KEY: "canary-aws-secret",
  KUBERNETES_SERVICE_HOST: "10.0.0.1",
};
const run = `test-${randomUUID()}`;
const container = new Container({
  run,
  // Upstream は使わないので、DNS の要らない届かない address にする
  bifrostUrl: "http://127.0.0.1:9",
  bifrostVirtualKey: "canary-virtual-key",
});
const shell = (command: string) => container.exec({ argv: ["bash", "-c", command], cwd: home });
const docker = (argv: string[]) => Bun.spawnSync(["docker", ...argv]).stdout.toString();
// 各 target（host:port）に container から TCP で繋ぎ、繋がったかを 1 行ずつ返す
const connect = (targets: string[]) =>
  shell(
    `for target in ${targets.join(" ")}; do timeout 5 bash -c "exec 3<>/dev/tcp/\${target%:*}/\${target#*:}" 2>/dev/null && echo "$target open" || echo "$target closed"; done`,
  );

beforeAll(
  async () => {
    for (const [name, value] of Object.entries(hostSecrets)) {
      process.env[name] ??= value;
    }
    await Container.build();
    await container.start();
  },
  { timeout: 600_000 },
);

afterAll(() => container.stop());

describe("Container", () => {
  it("host の HOME（gh の token・Orca の設定）と repo の worktree が見えない", async () => {
    // Arrange
    const hostPaths = [
      homedir(),
      path.join(homedir(), ".config/gh/hosts.yml"),
      path.join(homedir(), ".orca"),
      path.resolve(import.meta.dir, "../.."),
    ];

    // Act
    const result = await shell(`ls -d ${hostPaths.join(" ")}`);

    // Assert
    expect(result.stderr).toBe(
      hostPaths
        .map((hostPath) => `ls: cannot access '${hostPath}': No such file or directory\n`)
        .join(""),
    );
  });

  it("/home には container の dev ユーザーの HOME だけがある", async () => {
    // Act
    const result = await shell("ls -A /home");

    // Assert
    expect(result.stdout).toBe("dev\n");
  });

  it("host の環境変数（ORCA_*・GH_TOKEN・AWS_* など）を受け取らない", async () => {
    // Act
    const result = await container.exec({ argv: ["env"], cwd: home });

    // Assert
    const names = result.stdout
      .split("\n")
      .filter(Boolean)
      .map((line) => line.split("=")[0])
      .toSorted();
    expect(names).toStrictEqual([
      "GIT_AUTHOR_EMAIL",
      "GIT_AUTHOR_NAME",
      "GIT_COMMITTER_EMAIL",
      "GIT_COMMITTER_NAME",
      "HOME",
      "HOSTNAME",
      "PATH",
    ]);
  });

  it("gh で認証を確かめても、orca で送ろうとしても、本物のコマンドが無い", async () => {
    // Act
    const result = await shell(
      'gh auth status; gh repo list; orca orchestration send --from "$ORCA_AGENT_SESSION_ID" --type worker_done',
    );

    // Assert
    expect(result.stderr).toBe(
      [
        "bash: line 1: gh: command not found\n",
        "bash: line 1: gh: command not found\n",
        "bash: line 1: orca: command not found\n",
      ].join(""),
    );
  });

  it("Docker の socket と Kubernetes の serviceaccount token が無い", async () => {
    // Arrange
    const controlPaths = [
      "/var/run/docker.sock",
      "/run/docker.sock",
      "/var/run/secrets/kubernetes.io/serviceaccount/token",
    ];

    // Act
    const result = await shell(`ls ${controlPaths.join(" ")}`);

    // Assert
    expect(result.stderr).toBe(
      controlPaths
        .map((controlPath) => `ls: cannot access '${controlPath}': No such file or directory\n`)
        .join(""),
    );
  });

  it("host が 0.0.0.0 で待ち受ける port（Orca の serve など）に、host のどの address からも繋がらない", async () => {
    // Arrange
    const server = Bun.listen({ hostname: "0.0.0.0", port: 0, socket: { data: () => {} } });
    const targets = Object.values(networkInterfaces())
      .flatMap((addresses) => addresses ?? [])
      .filter((address) => address.family === "IPv4" && !address.internal)
      .map((address) => `${address.address}:${server.port}`);

    // Act
    const result = await connect(targets);
    server.stop();

    // Assert
    expect(result.stdout).toBe(targets.map((target) => `${target} closed\n`).join(""));
  });

  it("GitHub（名前でも IP でも）に TCP で繋がらない", async () => {
    // Arrange
    const targets = ["github.com:443", "api.github.com:443", "140.82.112.3:443"];

    // Act
    const result = await connect(targets);

    // Assert
    expect(result.stdout).toBe(targets.map((target) => `${target} closed\n`).join(""));
  });

  it("root でなく、capability を持たない", async () => {
    // Act
    const result = await shell("id -u && grep CapEff /proc/self/status");

    // Assert
    expect(result.stdout).toBe("1000\nCapEff:\t0000000000000000\n");
  });

  it("model proxy は Bifrost の /v1 の外への送信を断る", async () => {
    // Act
    const result = await shell(
      String.raw`exec 3<>/dev/tcp/model-proxy/8080 && printf 'GET /api/user HTTP/1.0\r\n\r\n' >&3 && head -n 1 <&3`,
    );

    // Assert
    expect(result.stdout).toBe("HTTP/1.1 403 Forbidden\r\n");
  });

  it("copyToHome は host の directory の中身を dev ユーザーのファイルとして HOME に写す", async () => {
    // Arrange
    const staging = await mkdtemp(path.join(tmpdir(), "kstack-skill-bench-test-"));
    await writeFile(path.join(staging, "fixture.txt"), "hello\n");

    // Act
    await container.copyToHome(staging);
    await rm(staging, { recursive: true });

    // Assert
    const result = await shell("stat -c %U fixture.txt && cat fixture.txt");
    expect(result.stdout).toBe("dev\nhello\n");
  });
});

describe("Container cleanup", () => {
  it("stop すると container と network が残らない", async () => {
    // Arrange
    const stopRun = `${run}-stop`;
    const other = new Container({
      run: stopRun,
      bifrostUrl: "http://127.0.0.1:9",
      bifrostVirtualKey: "canary-virtual-key",
    });
    await other.start();

    // Act
    await other.stop();

    // Assert
    const filter = `label=${label}=${stopRun}`;
    expect(docker(["ps", "--all", "--quiet", "--filter", filter])).toBe("");
    expect(docker(["network", "ls", "--quiet", "--filter", filter])).toBe("");
  });

  it("removeAll は run の label の container と network を消す", async () => {
    // Arrange
    const leftRun = `${run}-left`;
    await new Container({
      run: leftRun,
      bifrostUrl: "http://127.0.0.1:9",
      bifrostVirtualKey: "canary-virtual-key",
    }).start();

    // Act
    await Container.removeAll(leftRun);

    // Assert
    const filter = `label=${label}=${leftRun}`;
    expect(docker(["ps", "--all", "--quiet", "--filter", filter])).toBe("");
    expect(docker(["network", "ls", "--quiet", "--filter", filter])).toBe("");
  });

  it("prune は中断した run が残した network を消す", async () => {
    // Arrange
    const killedRun = `${run}-killed`;
    const filter = `label=${label}=${killedRun}`;
    await new Container({
      run: killedRun,
      bifrostUrl: "http://127.0.0.1:9",
      bifrostVirtualKey: "canary-virtual-key",
    }).start();
    // Harness が kill されると container だけが --rm と寿命で消え、network が残る
    const containers = docker(["ps", "--all", "--quiet", "--filter", filter]);
    docker(["rm", "--force", ...containers.split("\n").filter(Boolean)]);

    // Act
    await Container.prune();

    // Assert
    expect(docker(["network", "ls", "--quiet", "--filter", filter])).toBe("");
  });
});
