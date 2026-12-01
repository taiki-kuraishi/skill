export interface ProviderOptions {
  label: string;
  config: { skills: string };
}

export interface TestVars {
  skill: string;
  entry?: string;
  files?: string;
  setup?: string;
  gh?: string;
}

export interface Part {
  type: string;
  id?: string;
  text?: string;
  name?: string;
  arguments?: Record<string, unknown>;
}

export interface OmpEvent {
  type: string;
  id?: string;
  toolCallId?: string;
  toolName?: string;
  isError?: boolean;
  result?: { details?: { resolvedPath?: string | null; displayReadTargets?: string[] } };
  message?: {
    role: string;
    content: Part[];
    usage?: { input?: number; output?: number; cacheRead?: number; cacheWrite?: number };
  };
}

export interface Sandbox {
  cwd: string;
  bin: string;
  home: string;
  skillsRoot: string;
}
