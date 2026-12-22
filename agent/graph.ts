import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { atomicWriteFileSync } from "./fs-utils.ts";

export type LearningStream = {
	id: string;
	title: string;
	emoji: string;
	color: string;
	status?: "active" | "resting";
	description?: string;
	plan?: string;
	updated_at: string;
};

export type KnowledgeNode = {
	id: string;
	stream_id: string;
	title: string;
	kind: "topic" | "artifact";
	status: "lit" | "frontier";
	summary?: string;
	artifact_url?: string;
	created_at: string;
	updated_at: string;
};

export type KnowledgeEdge = {
	from: string;
	to: string;
	kind: "sprout" | "bridge" | "remix";
};

export type KnowledgeGraph = {
	version: 1;
	streams: LearningStream[];
	nodes: KnowledgeNode[];
	edges: KnowledgeEdge[];
	updated_at: string;
};

// Bauhaus Workshop stream track palette (Cobalt, Mint, Marigold, Violet, Coral)
const PALETTE = ["#2563EB", "#10B981", "#EAB308", "#8B5CF6", "#EF4444"];

function slugify(raw: string): string {
	return raw
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 48) || "item";
}

export class GraphStore {
	private stateDir: string;
	private file: string;
	private graph: KnowledgeGraph;

	constructor(stateDir: string) {
		this.stateDir = stateDir;
		this.file = join(stateDir, "knowledge_graph.json");
		this.graph = this.load();
	}

	ensureStreamDir(streamId: string): string {
		const dir = join(this.stateDir, "streams", slugify(streamId));
		mkdirSync(dir, { recursive: true });
		return dir;
	}

	private load(): KnowledgeGraph {
		if (existsSync(this.file)) {
			try {
				const parsed = JSON.parse(readFileSync(this.file, "utf8")) as KnowledgeGraph;
				if (Array.isArray(parsed.streams) && Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
					return parsed;
				}
			} catch {}
		}
		const empty: KnowledgeGraph = {
			version: 1,
			streams: [],
			nodes: [],
			edges: [],
			updated_at: new Date().toISOString(),
		};
		atomicWriteFileSync(this.file, JSON.stringify(empty, null, 2) + "\n");
		return empty;
	}

	private save(): void {
		this.graph.updated_at = new Date().toISOString();
		atomicWriteFileSync(this.file, JSON.stringify(this.graph, null, 2) + "\n");
	}

	get(): KnowledgeGraph {
		return this.graph;
	}

	upsertStream(input: {
		id?: string;
		title: string;
		emoji?: string;
		color?: string;
		description?: string;
		plan?: string;
	}): LearningStream {
		const id = slugify(input.id || input.title);
		const now = new Date().toISOString();
		this.ensureStreamDir(id);
		const existing = this.graph.streams.find((s) => s.id === id);
		if (existing) {
			if (input.title) existing.title = input.title;
			if (input.emoji) existing.emoji = input.emoji;
			if (input.color) existing.color = input.color;
			if (input.description !== undefined) existing.description = input.description;
			if (input.plan !== undefined) existing.plan = input.plan;
			existing.status = "active";
			existing.updated_at = now;
			this.save();
			return existing;
		}
		const stream: LearningStream = {
			id,
			title: input.title || id,
			emoji: input.emoji || "✨",
			color: input.color || PALETTE[this.graph.streams.length % PALETTE.length],
			status: "active",
			description: input.description,
			plan: input.plan,
			updated_at: now,
		};
		this.graph.streams.push(stream);
		this.save();
		return stream;
	}

	lightNode(input: {
		id?: string;
		stream_id: string;
		title: string;
		kind?: "topic" | "artifact";
		summary?: string;
		artifact_url?: string;
	}): KnowledgeNode {
		const streamId = slugify(input.stream_id);
		if (!this.graph.streams.some((s) => s.id === streamId)) {
			this.upsertStream({ id: streamId, title: input.stream_id });
		}
		const id = slugify(input.id || input.title);
		const now = new Date().toISOString();
		const existing = this.graph.nodes.find((n) => n.id === id);
		if (existing) {
			existing.stream_id = streamId;
			existing.title = input.title || existing.title;
			existing.kind = input.kind ?? existing.kind;
			existing.status = "lit";
			if (input.summary !== undefined) existing.summary = input.summary;
			if (input.artifact_url !== undefined) existing.artifact_url = input.artifact_url;
			existing.updated_at = now;
		} else {
			this.graph.nodes.push({
				id,
				stream_id: streamId,
				title: input.title,
				kind: input.kind ?? "topic",
				status: "lit",
				summary: input.summary,
				artifact_url: input.artifact_url,
				created_at: now,
				updated_at: now,
			});
		}
		const stream = this.graph.streams.find((s) => s.id === streamId);
		if (stream) {
			stream.status = "active";
			stream.updated_at = now;
		}
		this.save();
		return this.graph.nodes.find((n) => n.id === id)!;
	}

	sproutNode(input: {
		id?: string;
		stream_id: string;
		from_id?: string;
		bridge_from_id?: string;
		title: string;
		summary?: string;
	}): KnowledgeNode {
		const streamId = slugify(input.stream_id);
		if (!this.graph.streams.some((s) => s.id === streamId)) {
			this.upsertStream({ id: streamId, title: input.stream_id });
		}
		const id = slugify(input.id || input.title);
		const now = new Date().toISOString();
		let node = this.graph.nodes.find((n) => n.id === id);
		if (!node) {
			node = {
				id,
				stream_id: streamId,
				title: input.title,
				kind: "topic",
				status: "frontier",
				summary: input.summary,
				created_at: now,
				updated_at: now,
			};
			this.graph.nodes.push(node);
		} else if (node.status !== "lit") {
			node.title = input.title || node.title;
			if (input.summary !== undefined) node.summary = input.summary;
			node.updated_at = now;
		}

		const addEdge = (from: string, to: string, kind: KnowledgeEdge["kind"]) => {
			const cleanFrom = slugify(from);
			if (!cleanFrom || cleanFrom === to) return;
			if (!this.graph.edges.some((e) => e.from === cleanFrom && e.to === to && e.kind === kind)) {
				this.graph.edges.push({ from: cleanFrom, to, kind });
			}
		};

		if (input.from_id) addEdge(input.from_id, id, "sprout");
		if (input.bridge_from_id) addEdge(input.bridge_from_id, id, "bridge");

		this.save();
		return node;
	}

	setStreamStatus(streamId: string, status: "active" | "resting"): boolean {
		const id = slugify(streamId);
		const stream = this.graph.streams.find((s) => s.id === id);
		if (!stream) return false;
		stream.status = status;
		stream.updated_at = new Date().toISOString();
		this.save();
		return true;
	}

	removeStream(streamId: string): boolean {
		const id = slugify(streamId);
		const before = this.graph.streams.length;
		this.graph.streams = this.graph.streams.filter((s) => s.id !== id);
		if (this.graph.streams.length === before) return false;
		const removedNodeIds = new Set(
			this.graph.nodes.filter((n) => n.stream_id === id).map((n) => n.id),
		);
		this.graph.nodes = this.graph.nodes.filter((n) => n.stream_id !== id);
		this.graph.edges = this.graph.edges.filter(
			(e) => !removedNodeIds.has(e.from) && !removedNodeIds.has(e.to),
		);
		this.save();
		return true;
	}
}
