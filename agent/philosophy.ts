import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { atomicWriteFileSync } from "./fs-utils.ts";

export type PresetSummary = {
	id: string;
	name: string;
	description: string;
};

export function listPresets(repoDir: string): PresetSummary[] {
	const dir = join(repoDir, "presets");
	if (!existsSync(dir)) return [];
	const out: PresetSummary[] = [];
	for (const file of readdirSync(dir)) {
		if (!file.endsWith(".yaml") && !file.endsWith(".yml")) continue;
		const id = basename(file, file.endsWith(".yaml") ? ".yaml" : ".yml");
		const text = readFileSync(join(dir, file), "utf8");
		const name = text.match(/^name:\s*(.+)$/m)?.[1]?.trim() ?? id;
		const description = text.match(/^description:\s*(.+)$/m)?.[1]?.trim() ?? "";
		out.push({ id, name, description });
	}
	return out.sort((a, b) => a.id.localeCompare(b.id));
}

export function ensurePhilosophyFile(stateDir: string, repoDir: string): string {
	const target = join(stateDir, "philosophy.yaml");
	if (!existsSync(target)) {
		const def = join(repoDir, "presets", "constructionist.yaml");
		if (existsSync(def)) {
			atomicWriteFileSync(target, readFileSync(def, "utf8"));
		} else {
			atomicWriteFileSync(target, "preset: constructionist\nname: Constructionist Studio\n");
		}
	}
	return target;
}

export function readPhilosophy(stateDir: string, repoDir: string): { preset: string; yaml: string } {
	const file = ensurePhilosophyFile(stateDir, repoDir);
	const yaml = readFileSync(file, "utf8");
	const preset = yaml.match(/^preset:\s*(.+)$/m)?.[1]?.trim() ?? "custom";
	return { preset, yaml };
}

export function applyPreset(stateDir: string, repoDir: string, presetId: string): string {
	const clean = presetId.replace(/[^a-zA-Z0-9_-]/g, "");
	const src = join(repoDir, "presets", `${clean}.yaml`);
	if (!existsSync(src)) throw new Error(`Unknown preset: ${clean}`);
	const content = readFileSync(src, "utf8");
	atomicWriteFileSync(join(stateDir, "philosophy.yaml"), content);
	return content;
}

export function writePhilosophyYaml(stateDir: string, yaml: string): void {
	atomicWriteFileSync(join(stateDir, "philosophy.yaml"), yaml.trimEnd() + "\n");
}

export function ensureNudgeSeedsFile(stateDir: string): string {
	const file = join(stateDir, "nudge_seeds.md");
	if (!existsSync(file)) {
		atomicWriteFileSync(
			file,
			"# Nudge Seeds\n\nGentle curiosity seeds from your guide (or yourself). Weave these in naturally when relevant — never force a lecture.\n\n",
		);
	}
	return file;
}

export function readNudgeSeeds(stateDir: string): string {
	return readFileSync(ensureNudgeSeedsFile(stateDir), "utf8");
}

export function appendNudgeSeed(stateDir: string, seed: string, stream?: string, author?: string): string {
	const file = ensureNudgeSeedsFile(stateDir);
	const date = new Date().toISOString().slice(0, 10);
	const tag = stream ? ` [stream: ${stream}]` : "";
	const by = author ? ` (from ${author})` : "";
	const line = `- ${date}${tag}${by}: ${seed.trim()}\n`;
	const current = readFileSync(file, "utf8");
	const next = current.endsWith("\n") ? current + line : current + "\n" + line;
	atomicWriteFileSync(file, next);
	return next;
}

export function ensureLearnerProfileFile(stateDir: string): string {
	const file = join(stateDir, "learner_profile.md");
	if (!existsSync(file)) {
		atomicWriteFileSync(
			file,
			[
				"# How I Learn Best (Living Learner Profile)",
				"",
				"Continuously updated as Kukai discovers what clicks for this learner.",
				"",
				"- **Best entry points:** Interactive tinkering, visual intuition, and building real things before abstract definitions.",
				"- **Pacing & challenge:** Curious and playful; step down to an interactive visual when stuck rather than lecturing.",
				"- **Metaphor anchors:** (Update with passions and mental models this learner already loves.)",
				"- **Observed patterns:** (Refined automatically after sessions.)",
				"",
			].join("\n"),
		);
	}
	return file;
}

export function readLearnerProfile(stateDir: string): string {
	return readFileSync(ensureLearnerProfileFile(stateDir), "utf8");
}

export function writeLearnerProfile(stateDir: string, content: string): void {
	atomicWriteFileSync(join(stateDir, "learner_profile.md"), content.trimEnd() + "\n");
}
