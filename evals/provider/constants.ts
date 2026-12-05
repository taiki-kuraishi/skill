import path from "node:path";
import { modelProxyHost } from "../container/index.ts";

export const model = "bifrost/opencode-go/deepseek-v4.1-flash";
// 個人の AGENTS.md・extension・MCP で結果が揺れず、run が本物の browser や Slack に届かないよう外す。rules は provider が条件ごとに決める
export const isolation = ["--no-session", "--no-context-files", "--no-tools"];
export const tools = "read,bash,edit,write,grep,glob,find,todo,task";
// 条件ごとに読ませる SKILL は作業ツリーの版なので、rule も作業ツリーの版を使う
export const rulesSource = path.resolve(
  import.meta.dirname,
  "../../packages/omp-kstack-rules/rules",
);
// Find tool などが使う judge の model（models.yml の bifrost-typesafe）
export const judgeModel = "bifrost-typesafe/openrouter/~typesafe/jev-latest";
// Container の omp は model proxy を通して Bifrost に繋ぐ。virtual key は proxy が付けるので、apiKey は仮の値にする
export const modelsYml = `providers:
  bifrost:
    baseUrl: http://${modelProxyHost}:8080/v1
    apiKey: set-by-model-proxy
    api: openai-completions
    # opencode Go が要求する x-opencode-session を、omp のプロセスごとの乱数で代える
    headers:
      x-bf-eh-x-opencode-session: "!od -An -N8 -tx1 /dev/urandom | tr -d ' \\\\n'"
      x-bf-eh-user-agent: omp-via-bifrost
    discovery:
      type: openai-models-list
  # find tool などが使う judge の model。/v1/models に出ないので手で書く
  bifrost-typesafe:
    baseUrl: http://${modelProxyHost}:8080/typesafe
    apiKey: set-by-model-proxy
    api: typesafe
    models:
      - id: openrouter/~typesafe/jev-latest
        reasoning: true
        input: [text, image]
        contextWindow: 262144
        maxTokens: 235929
        supportsTools: false
`;
