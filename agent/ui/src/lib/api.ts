export type Role = "learner" | "guide";

export interface CanvasState {
  kind: "empty" | "html" | "image" | "video" | "url";
  title: string;
  url?: string;
  shareable?: boolean;
}

export interface LearningStream {
  id: string;
  title: string;
  emoji: string;
  color: string;
  status?: "active" | "resting";
  description?: string;
  plan?: string;
  updated_at: string;
}

export interface KnowledgeNode {
  id: string;
  stream_id: string;
  title: string;
  kind: "topic" | "artifact";
  status: "lit" | "frontier";
  summary?: string;
  artifact_url?: string;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeEdge {
  from: string;
  to: string;
  kind: "sprout" | "bridge" | "remix";
}

export interface KnowledgeGraph {
  version: number;
  streams: LearningStream[];
  nodes: KnowledgeNode[];
  edges: KnowledgeEdge[];
  updated_at: string;
}

export interface ProjectItem {
  slug: string;
  title: string;
  url: string;
  updatedAt?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "bot" | "rhythm";
  sender: string;
  text: string;
}

export interface StudioStateResponse {
  role: Role;
  ui_version?: string;
  solo?: boolean;
  instance?: {
    companion?: string;
    learner?: { id: string; name: string };
    guides?: Array<{ id: string; name: string; role: string }>;
    primary_guide?: { id: string; name: string; role: string };
  };
  canvas: CanvasState;
  graph: KnowledgeGraph;
  projects: ProjectItem[];
  history?: Array<{ sender: string; message: string; reply?: string }>;
  busy?: boolean;
  session?: { active?: boolean; turns?: number; context_tokens?: number; max_context?: number };
  guardrails?: {
    daily_minutes?: number;
    quiet_hours?: string;
    timezone?: string;
    kid_safe?: boolean;
  };
}

export interface GuideStateResponse {
  solo?: boolean;
  setup_token?: string;
  philosophy: { preset: string; yaml: string };
  presets: Array<{ id: string; name: string; description?: string }>;
  learner_profile: string;
  nudge_seeds: string;
  memory: string;
  digests: string;
  guardrails?: {
    daily_minutes?: number;
    quiet_hours?: string;
    timezone?: string;
    kid_safe?: boolean;
  };
  today_minutes?: number;
  models?: {
    model?: string;
    effort?: string;
    builder_model?: string;
    builder_effort?: string;
  };
  voice?: {
    current?: string;
    style?: string;
    model?: string;
    available?: string[];
  };
}

export class ApiError extends Error {
  status: number;
  data: any;
  constructor(message: string, status: number, data: any) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

export async function apiFetch<T = any>(path: string, token: string, opts: RequestInit = {}): Promise<T> {
  const headers = new Headers(opts.headers);
  if (token) headers.set("authorization", `Bearer ${token}`);
  if (opts.body && !(opts.body instanceof FormData) && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const res = await fetch(path, { ...opts, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError((data as any)?.error || `HTTP ${res.status}`, res.status, data);
  }
  return data as T;
}
