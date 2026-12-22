import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { InstanceConfig } from "./config.ts";
import type { KnowledgeGraph } from "./graph.ts";
import { readLearnerProfile, readNudgeSeeds, readPhilosophy } from "./philosophy.ts";

export function compileSessionContext(opts: {
	stateDir: string;
	repoDir: string;
	config: InstanceConfig;
	graph: KnowledgeGraph;
	handoff: string[];
}): string {
	const { stateDir, repoDir, config, graph, handoff } = opts;
	const phil = readPhilosophy(stateDir, repoDir);
	const learnerProfile = readLearnerProfile(stateDir).trim();
	const nudges = readNudgeSeeds(stateDir).trim();
	const memoryPath = join(stateDir, "memory", "MEMORY.md");
	const journalPath = join(stateDir, "memory", "journal.md");
	const memory = existsSync(memoryPath) ? readFileSync(memoryPath, "utf8").trim() : "";
	const journalLines = existsSync(journalPath)
		? readFileSync(journalPath, "utf8").trim().split("\n").slice(-25).join("\n")
		: "";

	const activeStreams = graph.streams.filter((s) => (s.status ?? "active") === "active");
	const restingStreams = graph.streams.filter((s) => s.status === "resting");
	const streamsSummary =
		activeStreams.length === 0
			? "(No active learning streams yet — create one with `stream add` when a topic sparks interest.)"
			: activeStreams
					.map((s) => {
						const sNodes = graph.nodes.filter((n) => n.stream_id === s.id);
						const lit = sNodes
							.filter((n) => n.status === "lit")
							.slice(-4)
							.map((n) => n.title);
						const frontier = sNodes
							.filter((n) => n.status === "frontier")
							.slice(0, 3)
							.map((n) => `${n.title} [${n.id}]`);
						const planPart = s.plan ? ` | plan: ${s.plan}` : "";
						const streamDir = join(stateDir, "streams", s.id);
						const files = existsSync(streamDir)
							? readdirSync(streamDir).filter((f) => !f.startsWith(".")).slice(0, 6)
							: [];
						const filesPart = files.length > 0 ? ` | notes: [${files.join(", ")}]` : "";
						return `- ${s.emoji} ${s.title} (${s.id}): lit=[${lit.join(", ") || "none"}] | frontier=[${frontier.join(", ") || "none"}]${planPart}${filesPart}`;
					})
					.join("\n") +
				(restingStreams.length > 0
					? `\n(Resting/parked streams — resume anytime with \`stream wake <id>\`: ${restingStreams.map((s) => `${s.emoji} ${s.title} (${s.id})`).join(", ")})`
					: "");

	const guidesText = config.guides.map((g) => `${g.name} (id="${g.id}", role=${g.role})`).join(", ");
	const agePart = config.learner.age ? `, age ${config.learner.age}` : "";

	const sections = [
		"<instance_context>",
		`Companion: ${config.companion.name} | Share URL: ${config.urls.share}`,
		`Learner: ${config.learner.name} (id="${config.learner.id}"${agePart}, languages: ${config.learner.languages.join(", ")})`,
		`Guides: ${guidesText}`,
		`Guardrails: kid_safe=${config.guardrails.kid_safe}${config.guardrails.daily_minutes ? `, daily_minutes=${config.guardrails.daily_minutes}` : ""}${config.guardrails.quiet_hours ? `, quiet_hours=${config.guardrails.quiet_hours}` : ""}${config.guardrails.timezone ? `, timezone=${config.guardrails.timezone}` : ""}`,
		"",
		"### Active Learning Philosophy (philosophy.yaml)",
		phil.yaml.trim(),
		"",
		"### How This Learner Learns Best (learner_profile.md)",
		learnerProfile,
		"",
		"### Guide / Self Nudge Seeds (nudge_seeds.md)",
		nudges,
		"",
		"### Active Learning Streams & Knowledge Graph",
		streamsSummary,
		"",
		"### Learner Memory (MEMORY.md)",
		memory || "(empty)",
		"",
		"### Recent Journal",
		journalLines || "(empty)",
	];

	if (handoff.length > 0) {
		sections.push("", "### Recent Turns Before Rollover", handoff.join("\n"));
	}

	const agentMdPath = join(repoDir, "agent", "AGENT.md");
	const agentInstructions = existsSync(agentMdPath) ? readFileSync(agentMdPath, "utf8").trim() : "";

	sections.push(
		"</instance_context>",
		"(Start of a new conversation. Use the <instance_context> above immediately — do not waste turns re-reading those files, and never mention that the conversation restarted. Keep final spoken replies to 1–3 short natural sentences with no markdown lists, headings, or URLs. When the learner asks how/why a mechanism works and the Canvas is empty or on another topic, call `say` with a quick prediction hook and publish a pokeable interactive model with `canvas html` right away.)",
		"",
	);

	const contextBlock = sections.join("\n");
	if (!agentInstructions) return contextBlock;
	return `<companion_instructions>\n${agentInstructions}\n</companion_instructions>\n\n${contextBlock}`;
}

/** Strip markdown syntax so Gemini TTS reads clean conversational prose. */
export function stripMarkdownForSpeech(raw: string): string {
	return raw
		.replace(/```[\s\S]*?```/g, " ")
		.replace(/`([^`]+)`/g, "$1")
		.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
		.replace(/^\s{0,3}#{1,6}\s+/gm, "")
		.replace(/^\s*[-*+]\s+/gm, "")
		.replace(/(\*\*|__)(.*?)\1/g, "$2")
		.replace(/(\*|_)(.*?)\1/g, "$2")
		.replace(/\s+/g, " ")
		.trim();
}
