// Dockerfile の target ごとの image の名前
export const images = {
  agent: "kstack-skill-bench-agent",
  "model-proxy": "kstack-skill-bench-model-proxy",
};
// 残った container と network を run ごとに探して消せるよう、この label に run の id を入れる
export const label = "kstack-skill-bench";
// Harness が落ちて片付けられなくても、container はこの秒数で止まり、--rm で消える
export const lifetimeSeconds = 3600;
// Agent の container の HOME（Dockerfile の dev ユーザー）
export const home = "/home/dev";
// Agent の container から model proxy を引く名前
export const modelProxyHost = "model-proxy";
