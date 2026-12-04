import type { Container } from "../container/index.ts";

export interface ProviderOptions {
  label: string;
  config: { skills: string };
}

export interface TestVars {
  skill: string;
  files?: string;
  setup?: string;
  gh?: string;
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
  message?: { role: string; content: Part[] };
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
