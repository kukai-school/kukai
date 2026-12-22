import { spawn } from "bun";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { buildSubprocessEnv, normalizeEffort } from "./runner.ts";

export type ReflectInput = {
	repoDir: string;
	stateDir: string;
	companionName: string;
	internalToken: string;
	apiPort: number;
	shareUrl: string;
	model: string;
	effort?: string;
	recentTurns: Array<{ t: string; sender: string; message: string; reply: string }>;
};

export async function runReflectionPass(input: ReflectInput): Promise<{ ok: boolean; digest: string; error?: string }> {
	if (input.recentTurns.length === 0) return { ok: true, digest: "" };

	const transcript = input.recentTurns
		.map((t) => `[${t.t.slice(0, 16)}] ${t.sender}: ${t.message.slice(0, 220)}\n${input.companionName}: ${t.reply.slice(0, 260)}`)
		.join("\n---\n");

	const prompt = [
		`You are running a silent background post-session reflection pass for ${input.companionName}.`,
		"Do NOT call `say` or `canvas`. Do NOT address the learner directly.",
		"Your job:",
		"1. Read ~/agent-state/memory/MEMORY.md, ~/agent-state/learner_profile.md, ~/agent-state/nudge_seeds.md, and ~/agent-state/knowledge_graph.json.",
		"2. If any durable new facts about the learner's interests, preferences, or breakthroughs appeared in the transcript below, update ~/agent-state/memory/MEMORY.md cleanly (keep it under ~100 lines).",
		"3. If you observed anything about *how* this learner learns best (what entry points, metaphors, or pacing clicked or didn't), refine ~/agent-state/learner_profile.md.",
		"4. Ensure major topics explored in the transcript are lit in the Knowledge Graph using the EXACT `stream` CLI syntax below:",
		"   - `stream light <node_id> --stream <stream_id> --title \"<Title>\" [--summary \"<1-line>\"]`",
		"   - `stream sprout <sprout_id> --from <parent_id> --stream <stream_id> --title \"<Question/Idea>\" [--bridge-from <other_node_id>]`",
		"   - `stream plan <stream_id> \"<updated living plan>\"`",
		"   Reuse existing frontier `node_id`s when lighting an explored topic (do not create duplicate nodes). Do NOT touch or wake `resting` streams unless the learner actively worked on them in the transcript. Spawn 2-3 intriguing greyed-out Frontier Sprouts per lit topic (blending ~70% curiosity + ~30% nudge_seeds.md, plus occasional Cross-Stream Bridges), and update stream notebook files in ~/agent-state/streams/<stream_id>/ when relevant.",
		"5. Output ONLY a concise 3-5 bullet Guide Digest (what the learner explored, what clicked, and 2 great dinner-table / reflection questions).",
		"",
		"Recent session transcript:",
		transcript,
	].join("\n");

	const env = buildSubprocessEnv({
		internalToken: input.internalToken,
		apiPort: input.apiPort,
		shareUrl: input.shareUrl,
	});

	const effort = normalizeEffort(input.effort);
	const args = [
		"agy",
		"-p",
		prompt,
		"--model",
		input.model,
		...(effort ? ["--effort", effort] : []),
		"--output-format",
		"text",
		"--dangerously-skip-permissions",
	];
	const proc = spawn(args, {
		cwd: input.repoDir,
		env,
		stdin: "ignore",
		stdout: "pipe",
		stderr: "pipe",
	});

	const [stdout, stderr] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
	const code = await proc.exited;
	if (code !== 0) {
		return { ok: false, digest: "", error: stderr.trim().slice(-400) || `exit ${code}` };
	}

	const digest = stdout.trim();
	if (digest) {
		const digestFile = join(input.stateDir, "digests.md");
		const header = existsSync(digestFile) ? "" : "# Guide Digests\n\n";
		const date = new Date().toISOString().slice(0, 16).replace("T", " ");
		appendFileSync(digestFile, `${header}## ${date} UTC\n\n${digest}\n\n`);
	}
	return { ok: true, digest };
}

/** Return the last `maxEntries` complete digest sections (never slicing mid-sentence). */
export function readRecentDigests(stateDir: string, maxEntries = 5): string {
	const file = join(stateDir, "digests.md");
	if (!existsSync(file)) return "";
	const raw = readFileSync(file, "utf8").trim();
	if (!raw) return "";
	const sections = raw.split(/\n(?=## )/).filter((s) => s.startsWith("## "));
	if (sections.length === 0) return raw;
	return sections.slice(-maxEntries).join("\n\n");
}
