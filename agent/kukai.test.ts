import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AUTH_COOKIE_NAME, buildAuthCookieHeader, extractAuthToken, resolveAuthRole } from "./auth.ts";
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
import { compileSessionContext, stripMarkdownForSpeech } from "./prompt.ts";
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

describe("stream status lifecycle", () => {
	test("setStreamStatus parks and wakes streams while keeping nodes intact", () => {
		const dir = mkdtempSync(join(tmpdir(), "kukai-stream-status-"));
		try {
			const gs = new GraphStore(dir);
			gs.upsertStream({ id: "jazz", title: "Jazz Harmony" });
			gs.lightNode({ id: "chords", stream_id: "jazz", title: "7th Chords" });
			expect(gs.get().streams[0].status).toBe("active");

			expect(gs.setStreamStatus("jazz", "resting")).toBe(true);
			expect(gs.get().streams[0].status).toBe("resting");
			expect(gs.get().nodes.length).toBe(1);

			expect(gs.setStreamStatus("jazz", "active")).toBe(true);
			expect(gs.get().streams[0].status).toBe("active");
			expect(gs.setStreamStatus("missing", "resting")).toBe(false);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe("auth helpers", () => {
	test("extractAuthToken prefers Bearer, then query token, then cookie without falling back on explicit invalid creds", () => {
		const urlWithToken = new URL("https://example.test/api/state?token=query-tok");
		const urlNoToken = new URL("https://example.test/api/media/a.png");

		const bearerReq = new Request(urlWithToken, {
			headers: {
				authorization: "Bearer bearer-tok",
				cookie: `${AUTH_COOKIE_NAME}=cookie-tok`,
			},
		});
		expect(extractAuthToken(bearerReq, urlWithToken)).toBe("bearer-tok");

		const invalidBearerReq = new Request(urlNoToken, {
			headers: {
				authorization: "Bearer ",
				cookie: `${AUTH_COOKIE_NAME}=cookie-tok`,
			},
		});
		expect(extractAuthToken(invalidBearerReq, urlNoToken)).toBe("");

		const queryReq = new Request(urlWithToken, {
			headers: { cookie: `${AUTH_COOKIE_NAME}=cookie-tok` },
		});
		expect(extractAuthToken(queryReq, urlWithToken)).toBe("query-tok");

		const emptyQueryUrl = new URL("https://example.test/api/media/a.png?token=");
		const emptyQueryReq = new Request(emptyQueryUrl, {
			headers: { cookie: `${AUTH_COOKIE_NAME}=cookie-tok` },
		});
		expect(extractAuthToken(emptyQueryReq, emptyQueryUrl)).toBe("");

		const cookieReq = new Request(urlNoToken, {
			headers: { cookie: `other=1; ${AUTH_COOKIE_NAME}=cookie%2Btok` },
		});
		expect(extractAuthToken(cookieReq, urlNoToken)).toBe("cookie+tok");
	});

	test("resolveAuthRole distinguishes guide, learner, and invalid tokens", () => {
		expect(resolveAuthRole("guide-secret", "guide-secret", "learner-secret")).toBe("guide");
		expect(resolveAuthRole("learner-secret", "guide-secret", "learner-secret")).toBe("learner");
		expect(resolveAuthRole("wrong", "guide-secret", "learner-secret")).toBeNull();
		expect(resolveAuthRole("", "guide-secret", "learner-secret")).toBeNull();
	});

	test("buildAuthCookieHeader sets HttpOnly, SameSite=Lax, Path=/api/, and Secure for HTTPS", () => {
		const httpReq = new Request("http://127.0.0.1:8787/api/state");
		expect(buildAuthCookieHeader(httpReq, "tok/1+2")).toBe(
			`${AUTH_COOKIE_NAME}=tok%2F1%2B2; HttpOnly; SameSite=Lax; Path=/api/`,
		);

		const httpsReq = new Request("https://api.example.test/api/state");
		expect(buildAuthCookieHeader(httpsReq, "tok")).toBe(
			`${AUTH_COOKIE_NAME}=tok; HttpOnly; SameSite=Lax; Path=/api/; Secure`,
		);

		const proxiedReq = new Request("http://127.0.0.1:8787/api/state", {
			headers: { "x-forwarded-proto": "https" },
		});
		expect(buildAuthCookieHeader(proxiedReq, "tok")).toBe(
			`${AUTH_COOKIE_NAME}=tok; HttpOnly; SameSite=Lax; Path=/api/; Secure`,
		);
	});
});

describe("media CLI", () => {
	// 1x1 transparent PNG
	const PNG_1X1 = Buffer.from(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
		"base64",
	);

	function runMedia(args: string[], stateDir: string, publicDir: string) {
		const proc = Bun.spawnSync(["bun", join(REPO, "agent", "media"), ...args], {
			env: {
				...process.env,
				KUKAI_STATE_DIR: stateDir,
				KUKAI_PUBLIC_DIR: publicDir,
			},
			stdout: "pipe",
			stderr: "pipe",
		});
		return {
			code: proc.exitCode,
			stdout: proc.stdout.toString().trim(),
			stderr: proc.stderr.toString().trim(),
		};
	}

	test("saves valid local PNG to state media dir and returns /api/media path", () => {
		const dir = makeTempDir();
		const stateDir = join(dir, "state");
		const publicDir = join(dir, "public");
		const src = join(dir, "dot.png");
		writeFileSync(src, PNG_1X1);

		const res = runMedia(["save", src, "--name", "sample-dot"], stateDir, publicDir);
		expect(res.code).toBe(0);
		expect(res.stdout).toBe("/api/media/sample-dot.png");
		expect(existsSync(join(stateDir, "media", "sample-dot.png"))).toBe(true);

		const jsonRes = runMedia(["save", src, "--name", "sample-json", "--json"], stateDir, publicDir);
		expect(jsonRes.code).toBe(0);
		const parsed = JSON.parse(jsonRes.stdout);
		expect(parsed.url).toBe("/api/media/sample-json.png");
		expect(parsed.mime).toBe("image/png");
		expect(parsed.bytes).toBe(PNG_1X1.length);
	});

	test("saves valid local PNG to public project assets with --slug", () => {
		const dir = makeTempDir();
		const stateDir = join(dir, "state");
		const publicDir = join(dir, "public");
		const src = join(dir, "sprite.png");
		writeFileSync(src, PNG_1X1);

		const res = runMedia(["save", src, "--slug", "demo", "--name", "hero"], stateDir, publicDir);
		expect(res.code).toBe(0);
		expect(res.stdout).toBe("./assets/hero.png");
		expect(existsSync(join(publicDir, "demo", "assets", "hero.png"))).toBe(true);
	});

	test("rejects non-image files and private hosts", () => {
		const dir = makeTempDir();
		const stateDir = join(dir, "state");
		const publicDir = join(dir, "public");
		const txt = join(dir, "not-an-image.txt");
		writeFileSync(txt, "hello world");

		const badFile = runMedia(["save", txt], stateDir, publicDir);
		expect(badFile.code).not.toBe(0);
		expect(badFile.stderr).toContain("Not a supported image");

		for (const url of [
			"http://127.0.0.1/a.png",
			"http://169.254.169.254/a.png",
			"http://[::ffff:127.0.0.1]/a.png",
			"http://0x7f000001/a.png",
			"http://127.1/a.png",
		]) {
			const res = runMedia(["save", url], stateDir, publicDir);
			expect(res.code).not.toBe(0);
			expect(res.stderr).toContain("Refused private/local host");
		}
	});
});

describe("prompt & stream CLI safeguards", () => {
	test("compileSessionContext inlines AGENT.md and includes frontier node IDs", () => {
		const dir = makeTempDir();
		const gs = new GraphStore(dir);
		gs.upsertStream({ id: "physics", title: "Physics", emoji: "🚀" });
		gs.sproutNode({ id: "egg-boom", stream_id: "physics", from_id: "", title: "Why do eggs pop?" });
		const cfg = loadConfig(dir);
		const ctx = compileSessionContext({
			stateDir: dir,
			repoDir: REPO,
			config: cfg,
			graph: gs.get(),
			handoff: [],
		});
		expect(ctx).toContain("<companion_instructions>");
		expect(ctx).toContain("canvas html");
		expect(ctx).toContain("Why do eggs pop? [egg-boom]");
		expect(ctx).toContain("Keep final spoken replies to 1–3 short natural sentences");
	});

	test("stream CLI prints flag usage on --help and rejects positional misuse", () => {
		const help = Bun.spawnSync(["bash", join(REPO, "agent", "stream"), "--help"], {
			stdout: "pipe",
			stderr: "pipe",
		});
		expect(help.exitCode).toBe(0);
		expect(help.stdout.toString()).toContain("--stream");
		expect(help.stdout.toString()).toContain("--title");

		const bad = Bun.spawnSync(
			["bash", join(REPO, "agent", "stream"), "light", "game-design", "moto-powers", "Moto Powers"],
			{
				env: { ...process.env, KUKAI_INTERNAL_TOKEN: "dummy-token" },
				stdout: "pipe",
				stderr: "pipe",
			},
		);
		expect(bad.exitCode).not.toBe(0);
		expect(bad.stderr.toString()).toContain("unknown argument");
	});
});
