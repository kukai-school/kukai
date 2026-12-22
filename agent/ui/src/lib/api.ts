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
  role: "user" | "bot";
  sender: string;
  text: string;
}

export interface StudioStateResponse {
  role: Role;
  companion: { name: string; voice: string };
  learner: { id: string; name: string; age?: number; languages?: string[] };
  guides: Array<{ id: string; name: string; role: string }>;
  is_solo?: boolean;
  canvas: CanvasState;
  graph: KnowledgeGraph;
  projects: ProjectItem[];
  session?: { context_tokens?: number; max_context?: number };
  guardrails?: {
    daily_minutes?: number;
    quiet_hours?: string;
    timezone?: string;
    today_minutes?: number;
  };
}

export interface GuideStateResponse {
  nudges: string;
  philosophy: { preset: string; yaml: string };
  presets: Array<{ id: string; name: string; description?: string }>;
  profile: string;
  memory: string;
  journal: string;
  voices: Array<{ id: string; label?: string; note?: string }>;
  voice: string;
  voice_style?: string;
  models?: { main?: string; builder?: string };
  guardrails?: {
    daily_minutes?: number;
    quiet_hours?: string;
    timezone?: string;
    today_minutes?: number;
  };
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
    throw new Error((data as any)?.error || `HTTP ${res.status}`);
  }
  return data as T;
}
