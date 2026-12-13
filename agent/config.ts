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
		kid_safe: boolean;
	};
};

type RawConfig = {
	companion?: Partial<InstanceConfig["companion"]>;
	learner?: Partial<InstanceConfig["learner"]>;
	guides?: GuideEntry[];
	// Legacy Timabot config.json shape (supported seamlessly)
	child?: Partial<InstanceConfig["learner"]>;
	parent?: { id?: string; name?: string };
	urls?: Partial<InstanceConfig["urls"]>;
	guardrails?: Partial<InstanceConfig["guardrails"]>;
};

export function loadConfig(stateDir: string): InstanceConfig {
	const configPath = join(stateDir, "config.json");
	let raw: RawConfig = {};
	if (existsSync(configPath)) {
		try {
			raw = JSON.parse(readFileSync(configPath, "utf8")) as RawConfig;
		} catch (err) {
			console.error(`Failed to parse ${configPath}, falling back to defaults:`, err);
		}
	}

	const envShare = process.env.KUKAI_SHARE_URL ?? process.env.TIMABOT_SHARE_URL;
	const envVoice = process.env.KUKAI_TTS_VOICE ?? process.env.TIMABOT_TTS_VOICE;
	const envVoiceStyle = process.env.KUKAI_TTS_STYLE;
	const envLangs = process.env.KUKAI_LANGUAGES
		? process.env.KUKAI_LANGUAGES.split(",").map((s) => s.trim()).filter(Boolean)
		: undefined;

	const rawLearner = raw.learner ?? raw.child ?? {};
	const learnerAge = process.env.KUKAI_LEARNER_AGE ?? process.env.KUKAI_CHILD_AGE;
	const parsedAge = learnerAge ? Number(learnerAge) : rawLearner.age;
	const age = typeof parsedAge === "number" && Number.isFinite(parsedAge) && parsedAge > 0 ? parsedAge : undefined;

	const learner: InstanceConfig["learner"] = {
		id: (process.env.KUKAI_LEARNER_ID ?? process.env.KUKAI_CHILD_ID ?? rawLearner.id ?? "learner").toLowerCase(),
		name: process.env.KUKAI_LEARNER_NAME ?? process.env.KUKAI_CHILD_NAME ?? rawLearner.name ?? "Explorer",
		age,
		languages: envLangs ?? (rawLearner.languages?.length ? rawLearner.languages : ["English"]),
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
	const kidSafe = raw.guardrails?.kid_safe ?? (typeof age === "number" ? age < 16 : true);

	return {
		companion: {
			name: process.env.KUKAI_COMPANION_NAME ?? raw.companion?.name ?? "Kukai",
			voice: envVoice ?? raw.companion?.voice ?? "Puck",
			voice_style: envVoiceStyle ?? raw.companion?.voice_style ?? "Warm, curious, lively conversational pace",
		},
		learner,
		guides,
		urls: { share },
		guardrails: {
			daily_minutes: raw.guardrails?.daily_minutes,
			quiet_hours: raw.guardrails?.quiet_hours,
			kid_safe: kidSafe,
		},
	};
}

export function primaryGuide(cfg: InstanceConfig): GuideEntry {
	return cfg.guides.find((g) => g.role === "guardian") ?? cfg.guides[0] ?? { id: "guide", name: "Guide", role: "self" };
}

export function saveConfig(stateDir: string, cfg: InstanceConfig): void {
	atomicWriteFileSync(join(stateDir, "config.json"), JSON.stringify(cfg, null, 2) + "\n");
}
