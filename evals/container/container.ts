import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { Readable } from "node:stream";
import { home, images, label, lifetimeSeconds, modelProxyHost } from "./constants.ts";

/**
 * Eval の agent を走らせる使い捨ての Docker container。
 * host の path は mount せず、host の環境変数も渡さない。外へ出る経路は Bifrost の /v1 へ送る model proxy だけにする
 */
export class Container {
  private readonly options: { run: string; bifrostUrl: string; bifrostVirtualKey: string };
  private readonly network: string;
  private readonly agent: string;
  private readonly proxy: string;

  /** Run は残りを消すための label の値。Bifrost の root と virtual key は model proxy だけに渡す */
  public constructor(options: { run: string; bifrostUrl: string; bifrostVirtualKey: string }) {
    this.options = options;
    this.network = `${label}-${randomUUID().slice(0, 8)}`;
    this.agent = `${this.network}-agent`;
    this.proxy = `${this.network}-model-proxy`;
  }

  /** Agent と model proxy の image を作る。eval を始める前に 1 回呼ぶ */
  public static async build() {
    for (const target of ["agent", "model-proxy"] as const) {
      await Container.mustDocker({
        argv: [
          "build",
          "--quiet",
          "--target",
          target,
          "--tag",
          images[target],
          import.meta.dirname,
        ],
      });
    }
  }

  /**
   * 片付けずに終わった container（promptfoo が落ちたときなど）と network を、run の label で探して消す
   * 1. run の container があれば消す
   * 2. run の network があれば消す
   */
  public static async removeAll(run: string) {
    const filter = `label=${label}=${run}`;
    const containers = await Container.mustDocker({
      argv: ["ps", "--all", "--quiet", "--filter", filter],
    });

    // Step 1: run の container があれば消す
    if (containers) {
      await Container.mustDocker({ argv: ["rm", "--force", ...containers.split("\n")] });
    }
    const networks = await Container.mustDocker({
      argv: ["network", "ls", "--quiet", "--filter", filter],
    });

    // Step 2: run の network があれば消す
    if (networks) {
      await Container.mustDocker({ argv: ["network", "rm", ...networks.split("\n")] });
    }
  }

  /** 使われていない label 付きの network を消す。中断（Ctrl-C など）で片付けられなかった run の network が溜まらないようにする */
  public static async prune() {
    await Container.mustDocker({
      argv: ["network", "prune", "--force", "--filter", `label=${label}`],
    });
  }

  /** Docker の CLI を走らせ、終了コードと出力を返す。Promptfoo は provider を Node で読むので、Bun の API を使わない */
  private static docker(args: { argv: string[]; env?: Record<string, string>; stdin?: Readable }) {
    const { promise, resolve, reject } = Promise.withResolvers<{
      code: number;
      stdout: string;
      stderr: string;
    }>();
    // Host の環境変数は docker の CLI にだけ渡る。container に渡るのは --env で名前を挙げたものだけ
    const child = spawn("docker", args.argv, {
      env: { ...process.env, ...args.env },
      stdio: ["pipe", "pipe", "pipe"],
    });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    child.stdout.on("data", (chunk: Buffer) => stdout.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => stderr.push(chunk));
    child.on("error", reject);
    child.on("close", (code) =>
      resolve({
        code: code ?? 1,
        stdout: Buffer.concat(stdout).toString(),
        stderr: Buffer.concat(stderr).toString(),
      }),
    );
    // 受け手が先に終わったときの EPIPE は、失敗として終了コードに出るので、ここでは落とさない
    child.stdin.on("error", () => {});
    // Docker exec --interactive は stdin が閉じるまで終わらないので、渡すものが無くても閉じる
    (args.stdin ?? Readable.from([])).pipe(child.stdin);
    return promise;
  }

  /**
   * Docker の CLI を走らせ、stdout を返す
   * 1. 失敗したら stderr を添えて throw する
   */
  private static async mustDocker(args: { argv: string[]; env?: Record<string, string> }) {
    const result = await Container.docker(args);

    // Step 1: 失敗したら stderr を添えて throw する
    if (result.code !== 0) {
      throw new Error(
        `docker ${args.argv.join(" ")} が ${result.code} で終わった: ${result.stderr}`,
      );
    }
    return result.stdout.trim();
  }

  /** Network・model proxy・agent の順に起動する */
  public async start() {
    const labelArgs = ["--label", `${label}=${this.options.run}`];
    // Bridge に host の IP を付けない internal network にし、gateway 越しに host の port（Orca・sshd など）へ届かないようにする
    await Container.mustDocker({
      argv: [
        "network",
        "create",
        "--internal",
        "--opt",
        "com.docker.network.bridge.inhibit_ipv4=true",
        ...labelArgs,
        this.network,
      ],
    });
    // 鍵は argv に出さず、docker の CLI の環境変数から名前だけで渡す
    await Container.mustDocker({
      argv: [
        "create",
        "--rm",
        "--name",
        this.proxy,
        ...labelArgs,
        "--env",
        "BIFROST_URL",
        "--env",
        "BIFROST_VIRTUAL_KEY",
        "--entrypoint",
        "timeout",
        images["model-proxy"],
        String(lifetimeSeconds),
        "/docker-entrypoint.sh",
        "nginx",
        "-g",
        "daemon off;",
      ],
      env: {
        BIFROST_URL: this.options.bifrostUrl,
        BIFROST_VIRTUAL_KEY: this.options.bifrostVirtualKey,
      },
    });
    await Container.mustDocker({
      argv: ["network", "connect", "--alias", modelProxyHost, this.network, this.proxy],
    });
    await Container.mustDocker({ argv: ["start", this.proxy] });
    await Container.mustDocker({
      argv: [
        "run",
        "--detach",
        "--rm",
        "--name",
        this.agent,
        ...labelArgs,
        "--network",
        this.network,
        "--cap-drop",
        "ALL",
        "--security-opt",
        "no-new-privileges",
        images.agent,
        "sleep",
        String(lifetimeSeconds),
      ],
    });
  }

  /** Agent の container の中で、image の dev ユーザーとしてコマンドを走らせる */
  public exec(args: { argv: string[]; cwd: string; stdin?: Readable }) {
    return Container.docker({
      argv: ["exec", "--interactive", "--workdir", args.cwd, this.agent, ...args.argv],
      stdin: args.stdin,
    });
  }

  /**
   * Host の directory の中身を、agent の container の HOME に写す
   * 1. tar の作成か展開が失敗したら throw する
   */
  public async copyToHome(from: string) {
    // Docker cp は host の uid のまま写すので、container の dev ユーザーが tar で展開して持ち主になる
    const tar = spawn("tar", ["--create", "--directory", from, "."], {
      stdio: ["ignore", "pipe", "inherit"],
    });
    const tarClosed = once(tar, "close");
    const result = await this.exec({
      argv: ["tar", "--extract", "--directory", home],
      cwd: home,
      stdin: tar.stdout,
    });
    const [tarCode] = await tarClosed;

    // Step 1: tar の作成か展開が失敗したら throw する
    if (tarCode !== 0 || result.code !== 0) {
      throw new Error(`${from} を container に写せない: ${result.stderr}`);
    }
  }

  /** Container と network を消す。途中までしか起動していなくても呼べる */
  public async stop() {
    // 起動していない container・network の削除の失敗は、消すものが無いだけなので見ない
    await Container.docker({ argv: ["rm", "--force", this.agent, this.proxy] });
    await Container.docker({ argv: ["network", "rm", this.network] });
  }
}
