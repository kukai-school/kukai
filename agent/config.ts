import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { atomicWriteFileSync } from "./fs-utils.ts";

export type GuideRole = "self" | "guardian" | "mentor";

export type GuideEntry = {
	id: string;
	name: string;
	role: GuideRole;
};

export const GEMINI_TTS_VOICES = [
	"Puck",
	"Aoede",
	"Charon",
	"Kore",
	"Zephyr",
	"Fenrir",
	"Sulafat",
	"Leda",
	"Orus",
	"Achernar",
	"Achird",
	"Algenib",
	"Algieba",
	"Alnilam",
	"Autonoe",
	"Callirrhoe",
	"Despina",
	"Enceladus",
	"Erinome",
	"Gacrux",
	"Iapetus",
	"Laomedeia",
	"Pulcherrima",
	"Rasalgethi",
	"Sadachbia",
	"Sadaltager",
	"Schedar",
	"Umbriel",
	"Vindemiatrix",
	"Zubenelgenubi",
] as const;

export type InstanceConfig = {
	companion: {
		name: string;
		voice: string;
		voice_style?: string;
		model?: string;
		effort?: string;
		builder_model?: string;
		builder_effort?: string;
	};
	learner: {
		id: string;
		name: string;
		age?: number;
		languages: string[];
	};
	guides: GuideEntry[];
	urls: {
		share: string;
	};
	guardrails: {
		daily_minutes?: number;
		quiet_hours?: string;
		timezone?: string;
		kid_safe: boolean;
	};
};

type RawConfig = {
	companion?: Partial<InstanceConfig["companion"]>;
	learner?: Partial<InstanceConfig["learner"]>;
	guides?: GuideEntry[];
	// Also supports legacy child/parent keys in config.json
	child?: Partial<InstanceConfig["learner"]>;
	parent?: { id?: string; name?: string };
	urls?: Partial<InstanceConfig["urls"]>;
	guardrails?: Partial<InstanceConfig["guardrails"]>;
};

export function isValidTimezone(tz: string): boolean {
	const clean = tz.trim();
	if (!clean) return false;
	try {
		Intl.DateTimeFormat(undefined, { timeZone: clean });
		return true;
	} catch {
		return false;
	}
}

function resolveTimezone(tz?: string): string {
	if (tz && isValidTimezone(tz)) return tz.trim();
	return "UTC";
}

function localClockParts(now: Date, timezone?: string): {
	year: number;
	month: number;
	day: number;
	hour: number;
	minute: number;
	second: number;
} {
	const tz = resolveTimezone(timezone);
	const fmt = new Intl.DateTimeFormat("en-US", {
		timeZone: tz,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		hourCycle: "h23",
	});
	const map: Record<string, number> = {};
	for (const p of fmt.formatToParts(now)) {
		if (p.type !== "literal") map[p.type] = Number(p.value);
	}
	return {
		year: map.year,
		month: map.month,
		day: map.day,
		hour: map.hour === 24 ? 0 : map.hour,
		minute: map.minute,
		second: map.second,
	};
}

function parseQuietHours(spec?: string): { start: number; end: number } | null {
	if (!spec) return null;
	const m = spec.trim().match(/^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/);
	if (!m) return null;
	const startH = Number(m[1]);
	const startM = Number(m[2]);
	const endH = Number(m[3]);
	const endM = Number(m[4]);
	if (startH > 23 || endH > 23 || startM > 59 || endM > 59) return null;
	const start = startH * 60 + startM;
	const end = endH * 60 + endM;
	if (start === end) return null;
	return { start, end };
}

/** Validate a quiet-hours window like "21:00-07:00" (00:00–23:59, distinct start and end). */
export function isValidQuietHours(spec: string): boolean {
	return parseQuietHours(spec) !== null;
}

/** Check whether `now` falls inside a quiet-hours window like "21:00-07:00" in `timezone`. */
export function isInQuietHours(spec?: string, timezone?: string, now = new Date()): boolean {
	const parsed = parseQuietHours(spec);
	if (!parsed) return false;
	const parts = localClockParts(now, timezone);
	const cur = parts.hour * 60 + parts.minute;
	return parsed.start < parsed.end ? cur >= parsed.start && cur < parsed.end : cur >= parsed.start || cur < parsed.end;
}

/** Return the UTC ISO timestamp corresponding to 00:00:00 local time on `now`'s day in `timezone`. */
export function startOfLocalDayIso(timezone?: string, now = new Date()): string {
	const tz = resolveTimezone(timezone);
	const { year, month, day } = localClockParts(now, tz);
	const utcMidnightGuess = Date.UTC(year, month - 1, day, 0, 0, 0);
	// Two-pass offset refinement handles DST transitions accurately.
	let ts = utcMidnightGuess;
	for (let i = 0; i < 2; i++) {
		const p = localClockParts(new Date(ts), tz);
		const localAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
		const diff = utcMidnightGuess - localAsUtc;
		ts += diff;
	}
	return new Date(ts).toISOString();
}

export function loadConfig(stateDir: string): InstanceConfig {
	const configPath = join(stateDir, "config.json");
	const configExists = existsSync(configPath);
	let raw: RawConfig = {};
	if (configExists) {
		try {
			raw = JSON.parse(readFileSync(configPath, "utf8")) as RawConfig;
		} catch (err) {
			console.error(`Failed to parse ${configPath}, falling back to defaults:`, err);
		}
	}

	const envShare = process.env.KUKAI_SHARE_URL;
	const envVoice = process.env.KUKAI_TTS_VOICE;
	const envVoiceStyle = process.env.KUKAI_TTS_STYLE;
	const envModel = process.env.KUKAI_MODEL;
	const envEffort = process.env.KUKAI_EFFORT;
	const envBuilderModel = process.env.KUKAI_BUILDER_MODEL;
	const envBuilderEffort = process.env.KUKAI_BUILDER_EFFORT;
	const envTimezone = process.env.KUKAI_TIMEZONE;
	const envLangs = process.env.KUKAI_LANGUAGES
		? process.env.KUKAI_LANGUAGES.split(",").map((s) => s.trim()).filter(Boolean)
		: undefined;

	const rawLearner = raw.learner ?? raw.child ?? {};
	const learnerAge = process.env.KUKAI_LEARNER_AGE ?? process.env.KUKAI_CHILD_AGE;
	const parsedAge = rawLearner.age ?? (learnerAge ? Number(learnerAge) : undefined);
	const age = typeof parsedAge === "number" && Number.isFinite(parsedAge) && parsedAge > 0 ? parsedAge : undefined;

	const learner: InstanceConfig["learner"] = {
		id: (rawLearner.id ?? process.env.KUKAI_LEARNER_ID ?? process.env.KUKAI_CHILD_ID ?? "learner").toLowerCase(),
		name: rawLearner.name ?? process.env.KUKAI_LEARNER_NAME ?? process.env.KUKAI_CHILD_NAME ?? "Explorer",
		age,
		languages: rawLearner.languages?.length ? rawLearner.languages : (envLangs ?? ["English"]),
	};

	let guides: GuideEntry[] = [];
	if (Array.isArray(raw.guides) && raw.guides.length > 0) {
		guides = raw.guides.map((g) => ({
			id: String(g.id || "guide").toLowerCase(),
			name: String(g.name || "Guide"),
			role: g.role === "self" || g.role === "mentor" ? g.role : "guardian",
		}));
	} else if (raw.parent || process.env.KUKAI_PARENT_ID || process.env.KUKAI_PARENT_NAME) {
		guides = [
			{
				id: (process.env.KUKAI_PARENT_ID ?? raw.parent?.id ?? "parent").toLowerCase(),
				name: process.env.KUKAI_PARENT_NAME ?? raw.parent?.name ?? "Parent",
				role: "guardian",
			},
		];
	} else {
		guides = [{ id: "guide", name: "Guide", role: "self" }];
	}

	const share = (envShare ?? raw.urls?.share ?? "http://localhost:8788").replace(/\/+$/, "");
	const kidSafe = raw.guardrails?.kid_safe ?? (typeof age === "number" ? age < 16 : false);
	const rawTz = raw.guardrails?.timezone ?? envTimezone ?? "UTC";
	const timezone = resolveTimezone(rawTz);

	return {
		companion: {
			name: raw.companion?.name ?? process.env.KUKAI_COMPANION_NAME ?? "Kūkai",
			voice: raw.companion?.voice ?? envVoice ?? "Puck",
			voice_style:
				raw.companion?.voice_style ?? envVoiceStyle ?? "Warm, curious, lively conversational pace",
			model: raw.companion?.model ?? envModel ?? "gemini-4-hydrogen-low",
			effort: raw.companion?.effort ?? envEffort ?? "",
			builder_model: raw.companion?.builder_model ?? envBuilderModel ?? "gemini-4-neon-medium",
			builder_effort: raw.companion?.builder_effort ?? envBuilderEffort ?? "",
		},
		learner,
		guides,
		urls: { share },
		guardrails: {
			daily_minutes: raw.guardrails?.daily_minutes,
			quiet_hours: raw.guardrails?.quiet_hours,
			timezone,
			kid_safe: kidSafe,
		},
	};
}

export function isSoloInstance(cfg: InstanceConfig): boolean {
	return cfg.guides.length === 1 && cfg.guides[0].role === "self";
}

export function primaryGuide(cfg: InstanceConfig): GuideEntry {
	return cfg.guides.find((g) => g.role === "guardian") ?? cfg.guides[0] ?? { id: "guide", name: "Guide", role: "self" };
}

export function saveConfig(stateDir: string, cfg: InstanceConfig): void {
	atomicWriteFileSync(join(stateDir, "config.json"), JSON.stringify(cfg, null, 2) + "\n");
}
