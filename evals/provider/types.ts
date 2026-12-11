import type { Container } from "../container/index.ts";

export interface ProviderOptions {
  label: string;
  // Include は omp の --skills と同じカンマ区切りの glob。無ければ全部を写し、test の skill だけを読み込ませる
  // Model は agent（subagent も）の model。無ければ constants の model
  config: { skills: string; include?: string; model?: string };
}

export interface TestVars {
  skill: string;
  files?: string;
  setup?: string;
  gh?: string;
  checkFiles?: string;
  check?: string;
}

export interface Part {
  type: string;
  text?: string;
  name?: string;
  arguments?: Record<string, unknown>;
}

export interface OmpEvent {
  type: string;
  id?: string;
  message?: {
    role: string;
    content: Part[];
    usage?: { input: number; output: number; cacheRead: number; cost: { total: number } };
  };
}

// Cwd・bin・home・skillsRoot は container の中の path、staging は container の HOME に写す host の directory
export interface Sandbox {
  container: Container;
  staging: string;
  cwd: string;
  bin: string;
  home: string;
  skillsRoot: string;
}
