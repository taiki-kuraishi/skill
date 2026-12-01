export const model = "bifrost/opencode-go/deepseek-v4.1-flash";
// 個人の AGENTS.md・rules・extension・MCP で結果が揺れず、run が本物の browser や Slack に届かないよう外す
export const isolation = [
  "--no-session",
  "--no-context-files",
  "--no-rules",
  "--no-extensions",
  "--no-tools",
];
export const tools = "read,bash,edit,write,grep,glob,todo,task";
export const gitEnv = {
  GIT_AUTHOR_NAME: "Taiki",
  GIT_AUTHOR_EMAIL: "taiki@example.com",
  GIT_COMMITTER_NAME: "Taiki",
  GIT_COMMITTER_EMAIL: "taiki@example.com",
};
