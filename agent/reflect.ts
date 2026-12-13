import { spawn } from "bun";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type ReflectInput = {
	repoDir: string;
	stateDir: string;
	internalToken: string;
	apiPort: number;
	shareUrl: string;
	model: string;
	recentTurns: Array<{ t: string; sender: string; message: string; reply: string }>;
};

export async function runReflectionPass(input: ReflectInput): Promise<{ ok: boolean; digest: string; error?: string }> {
	if (input.recentTurns.length === 0) return { ok: true, digest: "" };

	const transcript = input.recentTurns
		.map((t) => `[${t.t.slice(0, 16)}] ${t.sender}: ${t.message.slice(0, 220)}\nKukai: ${t.reply.slice(0, 260)}`)
		.join("\n---\n");

	const prompt = [
		"You are running a silent background post-session reflection pass for Kukai.",
		"Do NOT call `say` or `canvas`. Do NOT address the learner directly.",
		"Your job:",
		"1. Read ~/agent-state/memory/MEMORY.md, ~/agent-state/learner_profile.md, ~/agent-state/nudge_seeds.md, and ~/agent-state/knowledge_graph.json.",
		"2. If any durable new facts about the learner's interests, preferences, or breakthroughs appeared in the transcript below, update ~/agent-state/memory/MEMORY.md cleanly (keep it under ~100 lines).",
		"3. If you observed anything about *how* this learner learns best (what entry points, metaphors, or pacing clicked or didn't), refine ~/agent-state/learner_profile.md.",
		"4. Ensure major topics explored in the transcript are lit in the Knowledge Graph via `stream light`, each lit topic has 2-3 intriguing greyed-out Frontier Sprouts via `stream sprout` (blending ~70% curiosity + ~30% nudge_seeds.md, plus occasional Cross-Stream Bridges), and keep each active stream's tailored Living Plan fresh via `stream plan`.",
		"5. Output ONLY a concise 3-5 bullet Guide Digest (what the learner explored, what clicked, and 2 great dinner-table / reflection questions).",,
		"",
		"Recent session transcript:",
		transcript,
	].join("\n");

	const env: Record<string, string | undefined> = {
		...process.env,
		KUKAI_INTERNAL_TOKEN: input.internalToken,
		KUKAI_API_URL: `http://127.0.0.1:${input.apiPort}`,
		KUKAI_SHARE_URL: input.shareUrl,
		TIMABOT_INTERNAL_TOKEN: input.internalToken,
		TIMABOT_API_URL: `http://127.0.0.1:${input.apiPort}`,
		TIMABOT_SHARE_URL: input.shareUrl,
	};
	delete env.KUKAI_API_TOKEN;
	delete env.PARENT_TOKEN;
	delete env.CHILD_TOKEN;
	delete env.GUARDIAN_TOKEN;
	delete env.LEARNER_TOKEN;
	delete env.TIMABOT_API_TOKEN;
	delete env.GEORGE_TOKEN;
	delete env.TIM_TOKEN;
	delete env.GEMINI_API_KEY;
	delete env.GOOGLE_API_KEY;

	const proc = spawn(["agy", "-p", prompt, "--model", input.model, "--output-format", "text", "--dangerously-skip-permissions"], {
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

export function readRecentDigests(stateDir: string): string {
	const file = join(stateDir, "digests.md");
	if (!existsSync(file)) return "";
	return readFileSync(file, "utf8").slice(-4000);
}
