import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { isInQuietHours, isSoloInstance, isValidQuietHours, isValidTimezone, loadConfig, startOfLocalDayIso } from "./config.ts";
import { KukaiDB } from "./db.ts";
import { GraphStore } from "./graph.ts";
import {
	appendNudgeSeed,
	applyPreset,
	listPresets,
	readLearnerProfile,
	readNudgeSeeds,
	readPhilosophy,
	writeLearnerProfile,
} from "./philosophy.ts";
import { stripMarkdownForSpeech } from "./prompt.ts";
import { normalizeEffort } from "./runner.ts";

const REPO = resolve(import.meta.dir, "..");
const tempDirs: string[] = [];

function makeTempDir(): string {
	const dir = mkdtempSync(join(tmpdir(), "kukai-test-"));
	tempDirs.push(dir);
	return dir;
}

afterEach(() => {
	while (tempDirs.length > 0) {
		const dir = tempDirs.pop()!;
		rmSync(dir, { recursive: true, force: true });
	}
});

describe("config & timezone-aware guardrails", () => {
	test("validates IANA timezones", () => {
		expect(isValidTimezone("UTC")).toBe(true);
		expect(isValidTimezone("Europe/Amsterdam")).toBe(true);
		expect(isValidTimezone("Not/A_Zone")).toBe(false);
		expect(isValidTimezone("")).toBe(false);
	});

	test("validates quiet-hours windows", () => {
		expect(isValidQuietHours("21:00-07:00")).toBe(true);
		expect(isValidQuietHours("11:00-13:00")).toBe(true);
		expect(isValidQuietHours("")).toBe(false);
		expect(isValidQuietHours("bad")).toBe(false);
		expect(isValidQuietHours("25:00-07:00")).toBe(false);
		expect(isValidQuietHours("21:60-07:00")).toBe(false);
		expect(isValidQuietHours("21:00-21:00")).toBe(false);
	});

	test("isInQuietHours handles same-day, overnight wrap, timezone, and invalid inputs", () => {
		// 2026-06-15T20:30:00Z == 22:30 in Europe/Amsterdam (CEST, UTC+2)
		const summerEvening = new Date("2026-06-15T20:30:00Z");
		expect(isInQuietHours("21:00-07:00", "UTC", summerEvening)).toBe(false);
		expect(isInQuietHours("21:00-07:00", "Europe/Amsterdam", summerEvening)).toBe(true);

		// 2026-06-15T05:15:00Z == 07:15 in Europe/Amsterdam
		const summerMorning = new Date("2026-06-15T05:15:00Z");
		expect(isInQuietHours("21:00-07:00", "UTC", summerMorning)).toBe(true);
		expect(isInQuietHours("21:00-07:00", "Europe/Amsterdam", summerMorning)).toBe(false);

		// Same-day window
		const noon = new Date("2026-06-15T12:00:00Z");
		expect(isInQuietHours("11:00-13:00", "UTC", noon)).toBe(true);
		expect(isInQuietHours("13:00-15:00", "UTC", noon)).toBe(false);

		// Invalid or empty specs fail open
		expect(isInQuietHours(undefined, "UTC", noon)).toBe(false);
		expect(isInQuietHours("25:00-07:00", "UTC", noon)).toBe(false);
		expect(isInQuietHours("21:00-21:00", "UTC", noon)).toBe(false);
		expect(isInQuietHours("bad", "UTC", noon)).toBe(false);
	});

	test("startOfLocalDayIso computes local midnight across offsets", () => {
		// 2026-06-15T23:00:00Z is 2026-06-16T01:00:00+02:00 in Europe/Amsterdam
		const now = new Date("2026-06-15T23:00:00Z");
		expect(startOfLocalDayIso("UTC", now)).toBe("2026-06-15T00:00:00.000Z");
		expect(startOfLocalDayIso("Europe/Amsterdam", now)).toBe("2026-06-15T22:00:00.000Z");
	});

	test("loadConfig defaults guardrails off for adults, detects solo mode, and prefers config.json model/effort", () => {
		const dir = makeTempDir();
		const missingCfg = loadConfig(dir);
		expect(isSoloInstance(missingCfg)).toBe(true);
		expect(missingCfg.guardrails.daily_minutes).toBeUndefined();
		expect(missingCfg.guardrails.quiet_hours).toBeUndefined();
		expect(missingCfg.guardrails.kid_safe).toBe(false);

		const prevModel = process.env.KUKAI_MODEL;
		const prevEffort = process.env.KUKAI_EFFORT;
		process.env.KUKAI_MODEL = "gemini-env-fallback";
		process.env.KUKAI_EFFORT = "low";
		try {
			writeFileSync(
				join(dir, "config.json"),
				JSON.stringify({
					companion: { name: "Kūkai", model: "gemini-helium", effort: "medium" },
					learner: { id: "sam", name: "Sam", age: 10, languages: ["English"] },
					guides: [{ id: "alex", name: "Alex", role: "guardian" }],
					guardrails: { timezone: "Europe/Amsterdam", daily_minutes: 40 },
				}),
			);
			const cfg = loadConfig(dir);
			expect(isSoloInstance(cfg)).toBe(false);
			expect(cfg.guardrails.kid_safe).toBe(true);
			expect(cfg.companion.model).toBe("gemini-helium");
			expect(cfg.companion.effort).toBe("medium");
			expect(cfg.guardrails.timezone).toBe("Europe/Amsterdam");
		} finally {
			if (prevModel === undefined) delete process.env.KUKAI_MODEL;
			else process.env.KUKAI_MODEL = prevModel;
			if (prevEffort === undefined) delete process.env.KUKAI_EFFORT;
			else process.env.KUKAI_EFFORT = prevEffort;
		}
	});

	test("stripMarkdownForSpeech removes markdown formatting cleanly for TTS", () => {
		const raw = "## Jazz!\n1. **The Lean** makes *notes* feel alive — try `swing` or [this toy](https://example.com).";
		expect(stripMarkdownForSpeech(raw)).toBe(
			"Jazz! 1. The Lean makes notes feel alive — try swing or this toy.",
		);
	});

	test("normalizeEffort accepts valid effort tiers and rejects unknown values", () => {
		expect(normalizeEffort("LOW")).toBe("low");
		expect(normalizeEffort("xhigh")).toBe("xhigh");
		expect(normalizeEffort("minimal")).toBe("minimal");
		expect(normalizeEffort("invalid")).toBe("");
		expect(normalizeEffort("")).toBe("");
	});
});

describe("GraphStore", () => {
	test("creates streams, lights/sprouts nodes, creates stream folder, and removes stream cleanly", () => {
		const dir = makeTempDir();
		const store = new GraphStore(dir);
		const stream = store.upsertStream({ id: "space-physics", title: "Space Physics", emoji: "🚀", plan: "Play first" });
		expect(existsSync(join(dir, "streams", "space-physics"))).toBe(true);
		store.upsertStream({ id: "music", title: "Music", emoji: "🎵" });
		const lit = store.lightNode({ id: "orbits", stream_id: stream.id, title: "Orbits", kind: "topic" });
		store.sproutNode({ id: "gravity-well", stream_id: stream.id, from_id: lit.id, title: "Gravity wells?" });
		store.lightNode({ id: "octaves", stream_id: "music", title: "Octaves" });
		store.sproutNode({
			id: "resonance",
			stream_id: "music",
			from_id: "octaves",
			bridge_from_id: "orbits",
			title: "Orbital resonance?",
		});

		expect(store.removeStream("space-physics")).toBe(true);
		expect(store.removeStream("does-not-exist")).toBe(false);
		const g = store.get();
		expect(g.streams.map((s) => s.id)).toEqual(["music"]);
		expect(g.nodes.map((n) => n.id).sort()).toEqual(["octaves", "resonance"]);
		expect(g.edges.length).toBe(1);
		expect(g.edges[0]).toEqual({ from: "octaves", to: "resonance", kind: "sprout" });
	});
});

describe("philosophy helpers", () => {
	test("lists presets, applies preset, writes profile, and appends nudge seed", () => {
		const dir = makeTempDir();
		const presets = listPresets(REPO);
		expect(presets.length).toBeGreaterThanOrEqual(6);
		expect(presets.some((p) => p.id === "feynman")).toBe(true);

		applyPreset(dir, REPO, "feynman");
		expect(readPhilosophy(dir, REPO).preset).toBe("feynman");

		writeLearnerProfile(dir, "# Profile\n- Loves building toys.");
		expect(readLearnerProfile(dir)).toContain("Loves building toys.");

		appendNudgeSeed(dir, "Explore fractions via pizza", "math", "Guide");
		expect(readNudgeSeeds(dir)).toContain("Explore fractions via pizza");
	});
});

describe("KukaiDB", () => {
	test("inserts turns, searches with FTS5, and computes todayActiveMinutes in timezone", () => {
		const dir = makeTempDir();
		const db = new KukaiDB(dir);
		try {
			const now = new Date();
			const yesterday = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
			db.insertTurn({
				id: "t1",
				t: yesterday.toISOString(),
				sender: "sam",
				stream: "space",
				message: "Tell me about black holes",
				reply: "Nothing escapes the event horizon!",
				ms: 60_000,
				conversation_id: "c1",
				context_tokens: 1000,
				input_tokens: 500,
				output_tokens: 100,
				steps: [],
				code: 0,
			});
			db.insertTurn({
				id: "t2",
				t: now.toISOString(),
				sender: "sam",
				stream: "space",
				message: "Why do rockets need stages?",
				reply: "Dropping empty tanks saves mass!",
				ms: 120_000,
				conversation_id: "c1",
				context_tokens: 1500,
				input_tokens: 700,
				output_tokens: 150,
				steps: [],
				code: 0,
			});

			const hits = db.searchTurns("rockets");
			expect(hits.length).toBe(1);
			expect(hits[0].message).toContain("rockets");

			const mins = db.todayActiveMinutes("sam", "UTC");
			expect(mins).toBe(2);
		} finally {
			db.close();
		}
	});
});
