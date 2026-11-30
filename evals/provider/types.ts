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

export interface Sandbox {
  cwd: string;
  bin: string;
  home: string;
  skillsRoot: string;
}
