// Kūkai HTTP + SSE server. Runs on a persistent boxd VM under Bun (systemd).
//
// Two listeners:
// - API_PORT (8787, proxied as api.<vm>.boxd.sh): authenticated API, SSE live events, media, and Studio UI.
// - SHARE_PORT (8788, proxied as share.<vm>.boxd.sh): public static server for shareable web creations in ~/public/<slug>/.
//
// All instance-specific state (config, philosophy, nudge seeds, knowledge graph, memory, logs) lives in ~/agent-state/.

import { type Subprocess } from "bun";
import { createHash, randomBytes } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	realpathSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { hostname } from "node:os";
import { extname, join, resolve } from "node:path";
import {
	type AuthRole,
	buildAuthCookieHeader,
	extractAuthToken,
	resolveAuthRole,
	safeEqual,
} from "./auth.ts";
import {
	GEMINI_TTS_VOICES,
	isInQuietHours,
	isSoloInstance,
	isValidQuietHours,
	isValidTimezone,
	loadConfig,
	primaryGuide,
	saveConfig,
} from "./config.ts";
import { KukaiDB } from "./db.ts";
import { atomicWriteFileSync } from "./fs-utils.ts";
import { GraphStore } from "./graph.ts";
import {
	appendNudgeSeed,
	applyPreset,
	ensureLearnerProfileFile,
	ensureNudgeSeedsFile,
	ensurePhilosophyFile,
	listPresets,
	readLearnerProfile,
	readNudgeSeeds,
	readPhilosophy,
	writeLearnerProfile,
	writePhilosophyYaml,
} from "./philosophy.ts";
import { compileSessionContext, stripMarkdownForSpeech } from "./prompt.ts";
import { readRecentDigests, runReflectionPass } from "./reflect.ts";
import { normalizeEffort, runAgyTurn } from "./runner.ts";

const HOME = process.env.HOME!;
const REPO = process.env.KUKAI_REPO ?? resolve(import.meta.dir, "..");
const STATE = process.env.KUKAI_STATE_DIR ?? join(HOME, "agent-state");
const MEMORY_DIR = join(STATE, "memory");
const MEDIA_DIR = join(STATE, "media");
const CANVAS_DIR = join(STATE, "canvas");
const TOOLS_DIR = join(STATE, "tools");
const PUBLIC_DIR = process.env.KUKAI_PUBLIC_DIR ?? join(HOME, "public");
const API_PORT = Number(process.env.KUKAI_API_PORT ?? 8787);
const SHARE_PORT = Number(process.env.KUKAI_SHARE_PORT ?? 8788);

for (const d of [STATE, MEMORY_DIR, MEDIA_DIR, CANVAS_DIR, TOOLS_DIR, PUBLIC_DIR]) {
	mkdirSync(d, { recursive: true });
}

const CONFIG_PATH = join(STATE, "config.json");
let CONFIG = loadConfig(STATE);
let configMtimeMs = existsSync(CONFIG_PATH) ? statSync(CONFIG_PATH).mtimeMs : 0;
const SHARE_URL = CONFIG.urls.share;
const GUIDE_TOKEN = process.env.GUARDIAN_TOKEN ?? process.env.PARENT_TOKEN ?? process.env.KUKAI_API_TOKEN ?? "";
const LEARNER_TOKEN = process.env.LEARNER_TOKEN ?? process.env.CHILD_TOKEN ?? "";
const GEMINI_API_KEY = process.env.GEMINI_API_KEY ?? "";
const DEFAULT_MAIN_MODEL = CONFIG.companion.model || "gemini-4-hydrogen-low";
const STT_MODEL = process.env.KUKAI_STT_MODEL ?? "gemini-3.8-flash";
const TTS_MODEL = process.env.KUKAI_TTS_MODEL ?? "gemini-3.8-flash-tts";
let currentVoice = CONFIG.companion.voice;
let currentVoiceStyle = CONFIG.companion.voice_style ?? "Warm, curious, lively conversational pace";
const IMAGE_MODEL = process.env.KUKAI_IMAGE_MODEL ?? "gemini-nano-banana-3";
const MAX_CONTEXT = Number(process.env.KUKAI_MAX_CONTEXT ?? 120_000);
const INTERNAL_TOKEN = randomBytes(24).toString("hex");
const STARTED_AT = Date.now();

const activeMainModel = () => CONFIG.companion.model || DEFAULT_MAIN_MODEL;
const activeMainEffort = () => normalizeEffort(CONFIG.companion.effort);
const activeBuilderModel = () => CONFIG.companion.builder_model || "gemini-4-neon-medium";
const activeBuilderEffort = () => normalizeEffort(CONFIG.companion.builder_effort);
const activeGuide = () => primaryGuide(CONFIG);

function persistConfig(): void {
	saveConfig(STATE, CONFIG);
	if (existsSync(CONFIG_PATH)) configMtimeMs = statSync(CONFIG_PATH).mtimeMs;
}

/** Hot-reload ~/agent-state/config.json if edited externally (e.g., by Kūkai itself). */
function refreshConfigIfChanged(): void {
	if (!existsSync(CONFIG_PATH)) return;
	const mtime = statSync(CONFIG_PATH).mtimeMs;
	if (mtime === configMtimeMs) return;
	configMtimeMs = mtime;
	const next = loadConfig(STATE);
	const voiceChanged =
		next.companion.voice !== currentVoice || (next.companion.voice_style ?? "") !== currentVoiceStyle;
	CONFIG = next;
	currentVoice = next.companion.voice;
	currentVoiceStyle = next.companion.voice_style ?? "Warm, curious, lively conversational pace";
	if (voiceChanged) ttsCache.clear();
	contextDirty = true;
	log({ kind: "config_reloaded", voice: currentVoice, model: activeMainModel() });
}

ensurePhilosophyFile(STATE, REPO);
ensureLearnerProfileFile(STATE);
ensureNudgeSeedsFile(STATE);
const graphStore = new GraphStore(STATE);
const db = new KukaiDB(STATE);

if (!existsSync(join(MEMORY_DIR, "MEMORY.md"))) {
	const agePart = CONFIG.learner.age ? ` (${CONFIG.learner.age} years old)` : "";
	writeFileSync(
		join(MEMORY_DIR, "MEMORY.md"),
		`# ${CONFIG.learner.name}'s Memory\n\n- Name: ${CONFIG.learner.name}${agePart}\n- Languages: ${CONFIG.learner.languages.join(", ")}\n`,
	);
}
if (!existsSync(join(MEMORY_DIR, "journal.md"))) {
	writeFileSync(join(MEMORY_DIR, "journal.md"), `# ${CONFIG.companion.name} Journal\n\n`);
}
if (!GUIDE_TOKEN && !LEARNER_TOKEN) {
	console.error("missing GUARDIAN_TOKEN/PARENT_TOKEN/KUKAI_API_TOKEN and LEARNER_TOKEN/CHILD_TOKEN");
	process.exit(1);
}

// ---------- structured SQLite logging (kukai.db) ----------

const log = (event: Record<string, unknown>) => {
	const kind = typeof event.kind === "string" ? event.kind : "event";
	db.insertEvent(kind, event);
};

// ---------- session state (with auto-rollover past MAX_CONTEXT) ----------

type SessionState = {
	conversation_id: string | null;
	turns: number;
	last_context_tokens: number;
	handoff: string[];
	started_at?: string;
	updated_at: string;
};

const SESSION_FILE = join(STATE, "session.json");
function loadJsonSafe<T>(path: string, fallback: T): T {
	if (!existsSync(path)) return fallback;
	try {
		return JSON.parse(readFileSync(path, "utf8")) as T;
	} catch {
		return fallback;
	}
}
let session: SessionState = loadJsonSafe<SessionState>(SESSION_FILE, {
	conversation_id: null,
	turns: 0,
	last_context_tokens: 0,
	handoff: [],
	updated_at: new Date().toISOString(),
});

const saveSession = () => {
	session.updated_at = new Date().toISOString();
	atomicWriteFileSync(SESSION_FILE, JSON.stringify(session, null, 2));
};

const resetSessionState = () => {
	session.conversation_id = null;
	session.turns = 0;
	session.last_context_tokens = 0;
	session.handoff = [];
	session.started_at = new Date().toISOString();
	saveSession();
};

// ---------- canvas state ----------

type CanvasState = {
	kind: "empty" | "html" | "image" | "url" | "video";
	title: string;
	url?: string;
	shareable?: boolean;
	updated_at: string;
};

const CANVAS_FILE = join(CANVAS_DIR, "current.json");
let currentCanvas: CanvasState = loadJsonSafe<CanvasState>(CANVAS_FILE, {
	kind: "empty",
	title: "",
	updated_at: new Date().toISOString(),
});

const saveCanvas = (next: CanvasState) => {
	currentCanvas = next;
	atomicWriteFileSync(CANVAS_FILE, JSON.stringify(currentCanvas, null, 2));
};

// ---------- SSE broadcast ----------

const sseClients = new Set<ReadableStreamDefaultController<Uint8Array>>();
const encoder = new TextEncoder();

function broadcast(event: Record<string, unknown>) {
	const payload = encoder.encode(`data: ${JSON.stringify({ t: new Date().toISOString(), ...event })}\n\n`);
	for (const ctrl of sseClients) {
		try {
			ctrl.enqueue(payload);
		} catch {
			sseClients.delete(ctrl);
		}
	}
}

// ---------- auth helpers ----------

function getAuthRole(req: Request, url: URL): AuthRole | null {
	return resolveAuthRole(extractAuthToken(req, url), GUIDE_TOKEN, LEARNER_TOKEN);
}

function isInternalAuthorized(req: Request, ip: string): boolean {
	const isLoopback = ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
	const tok = req.headers.get("x-kukai-internal-token") ?? "";
	return isLoopback && safeEqual(tok, INTERNAL_TOKEN);
}

const CORS_HEADERS: Record<string, string> = {
	"access-control-allow-origin": "*",
	"access-control-allow-headers": "authorization, content-type",
	"access-control-allow-methods": "GET, POST, OPTIONS",
};

function jsonRes(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json; charset=utf-8", ...CORS_HEADERS, ...extraHeaders },
	});
}

// ---------- turn queue & runner ----------

type QueueItem = {
	id: string;
	sender: string;
	message: string;
	stream?: string;
	canvas_state?: Record<string, unknown> | string;
};

const queue: QueueItem[] = [];
let busy = false;
let runningProc: Subprocess | null = null;
let stopped = false;
let authOk = true;

let turnsSinceReflect = 0;
let reflectTimer: ReturnType<typeof setTimeout> | null = null;
let reflecting = false;
let contextDirty = false;

function scheduleIdleReflection() {
	if (reflectTimer) clearTimeout(reflectTimer);
	if (turnsSinceReflect < 2) return;
	reflectTimer = setTimeout(() => {
		void triggerReflection("idle");
	}, 10 * 60 * 1000);
}

async function triggerReflection(reason: string): Promise<{ ok: boolean; digest: string; error?: string }> {
	if (reflecting || busy) return { ok: false, digest: "", error: "busy" };
	const turns = recentHistory(Math.min(Math.max(turnsSinceReflect, 4), 12));
	if (turns.length === 0) return { ok: true, digest: "" };
	reflecting = true;
	const started = Date.now();
	try {
		const res = await runReflectionPass({
			repoDir: REPO,
			stateDir: STATE,
			companionName: CONFIG.companion.name,
			internalToken: INTERNAL_TOKEN,
			apiPort: API_PORT,
			shareUrl: SHARE_URL,
			model: process.env.KUKAI_REFLECT_MODEL ?? activeMainModel(),
			effort: process.env.KUKAI_REFLECT_MODEL ? undefined : activeMainEffort(),
			recentTurns: turns,
		});
		if (res.ok) turnsSinceReflect = 0;
		log({ kind: "reflection", reason, ok: res.ok, ms: Date.now() - started, error: res.error });
		return res;
	} finally {
		reflecting = false;
	}
}

function buildNewSessionNote(): string {
	return compileSessionContext({
		stateDir: STATE,
		repoDir: REPO,
		config: CONFIG,
		graph: graphStore.get(),
		handoff: session.handoff,
	});
}

function extractHtmlTitle(filePath: string): string {
	if (!existsSync(filePath)) return "";
	try {
		const head = readFileSync(filePath, "utf8").slice(0, 4096);
		const m = head.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
		if (!m) return "";
		return m[1]
			.replace(/&amp;/g, "&")
			.replace(/&lt;/g, "<")
			.replace(/&gt;/g, ">")
			.replace(/&quot;/g, '"')
			.replace(/&#39;/g, "'")
			.replace(/&mdash;/g, "—")
			.replace(/&ndash;/g, "–")
			.replace(/\s+/g, " ")
			.trim();
	} catch {
		return "";
	}
}

function listProjects(): { slug: string; title: string; url: string; updated_at: string }[] {
	if (!existsSync(PUBLIC_DIR)) return [];
	const entries = readdirSync(PUBLIC_DIR, { withFileTypes: true });
	const out: { slug: string; title: string; url: string; updated_at: string }[] = [];
	for (const e of entries) {
		if (!e.isDirectory() || e.name.startsWith(".")) continue;
		const st = statSync(join(PUBLIC_DIR, e.name));
		const title = extractHtmlTitle(join(PUBLIC_DIR, e.name, "index.html")) || e.name;
		out.push({ slug: e.name, title, url: `${SHARE_URL}/${e.name}/`, updated_at: st.mtime.toISOString() });
	}
	return out.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

function recentHistory(limit = 30, sinceIso?: string): Array<{ t: string; sender: string; message: string; reply: string }> {
	const rows = db.recentTurns(limit).map((r) => ({ t: r.t, sender: r.sender, message: r.message, reply: r.reply }));
	return sinceIso ? rows.filter((r) => r.t >= sinceIso) : rows;
}

async function drain() {
	if (busy || queue.length === 0) return;
	refreshConfigIfChanged();
	busy = true;
	stopped = false;
	const item = queue.shift()!;
	const started = Date.now();
	const isNewSession = !session.conversation_id;
	const streamAttr = item.stream ? ` stream="${item.stream}"` : "";
	let canvasBlock = "";
	if (currentCanvas.kind !== "empty") {
		canvasBlock = `\n<current_canvas kind="${currentCanvas.kind}" title="${currentCanvas.title || ""}"${currentCanvas.url ? ` url="${currentCanvas.url}"` : ""} />`;
	}
	let canvasStateBlock = "";
	if (item.canvas_state !== undefined) {
		const rawState =
			typeof item.canvas_state === "string"
				? item.canvas_state
				: JSON.stringify(item.canvas_state);
		if (rawState && rawState !== "{}") {
			canvasStateBlock = `\n<canvas_state title="${currentCanvas.title || "Canvas"}">${rawState.slice(0, 2000)}</canvas_state>`;
		}
	}
	const tagged = `<message from="${item.sender}"${streamAttr} time="${new Date().toISOString()}">\n${item.message}${canvasBlock}${canvasStateBlock}\n</message>`;
	let prefix = "";
	if (isNewSession) {
		prefix = buildNewSessionNote();
		contextDirty = false;
	} else if (contextDirty) {
		contextDirty = false;
		const phil = readPhilosophy(STATE, REPO);
		prefix =
			`<guide_update>\nGuide updated instance settings mid-session. Active philosophy (${phil.preset}):\n` +
			`${phil.yaml.trim()}\n\nLearner profile:\n${readLearnerProfile(STATE).trim()}\n\nNudge seeds:\n${readNudgeSeeds(STATE).trim()}\n</guide_update>\n\n`;
	}
	const prompt = prefix + tagged;

	broadcast({ type: "turn_start", turn_id: item.id, sender: item.sender, message: item.message, stream: item.stream });

	const invoke = (promptText: string, resumeId: string | null) =>
		runAgyTurn({
			turnId: item.id,
			promptText,
			resumeId,
			model: activeMainModel(),
			effort: activeMainEffort(),
			builderModel: activeBuilderModel(),
			builderEffort: activeBuilderEffort(),
			cwd: REPO,
			internalToken: INTERNAL_TOKEN,
			apiPort: API_PORT,
			shareUrl: SHARE_URL,
			onDelta: (text) => broadcast({ type: "delta", turn_id: item.id, text }),
			onStep: (step_type, state) => broadcast({ type: "step", turn_id: item.id, step_type, state }),
			onSpawn: (proc) => {
				runningProc = proc;
			},
		});

	try {
		let res = await invoke(prompt, session.conversation_id);

		if (
			!stopped &&
			res.code !== 0 &&
			session.conversation_id &&
			/not found|no conversation|invalid conversation/i.test(res.stderr + res.rawOut)
		) {
			log({ kind: "session_lost", old_conversation_id: session.conversation_id });
			session.conversation_id = null;
			saveSession();
			res = await invoke(buildNewSessionNote() + tagged, null);
		}

		const ms = Date.now() - started;
		const r = res.resultObj;
		const reply = (r?.response ?? "").trim();
		const usage = r?.usage ?? {};
		const contextTokens = res.lastStepContextTokens || (usage.input_tokens ?? 0) + (usage.cache_read_tokens ?? 0);

		if (stopped) {
			log({ kind: "turn_stopped", turn_id: item.id, sender: item.sender, message: item.message, ms });
			broadcast({ type: "stopped", turn_id: item.id });
			return;
		}

		if (r?.conversation_id) {
			session.turns += 1;
			session.last_context_tokens = contextTokens;
			session.handoff.push(
				`${item.sender}: ${item.message.slice(0, 200)} | ${CONFIG.companion.name.toLowerCase()}: ${reply.slice(0, 240)}`,
			);
			if (session.handoff.length > 4) session.handoff = session.handoff.slice(-4);

			if (contextTokens > MAX_CONTEXT) {
				log({
					kind: "session_rollover",
					old_conversation_id: r.conversation_id,
					context_tokens: contextTokens,
					max_context: MAX_CONTEXT,
				});
				session.conversation_id = null;
				session.turns = 0;
				broadcast({ type: "session_rollover", context_tokens: contextTokens });
			} else {
				session.conversation_id = r.conversation_id;
			}
			saveSession();
		}

		const isErr = res.code !== 0 || r?.status === "ERROR";
		refreshConfigIfChanged();
		const errMsg = isErr ? (r?.error || res.stderr.trim().slice(-500) || `exit ${res.code}`) : undefined;
		const isAuthErr = Boolean(
			isErr && /authentication required|authentication failed|not logged in|oauth/i.test(`${errMsg ?? ""} ${res.stderr}`),
		);
		if (isAuthErr) {
			authOk = false;
			log({ kind: "auth_error", turn_id: item.id, error: errMsg });
		} else if (!isErr) {
			authOk = true;
		}

		db.insertTurn({
			id: item.id,
			t: new Date().toISOString(),
			sender: item.sender,
			stream: item.stream ?? null,
			message: item.message,
			reply,
			ms,
			conversation_id: r?.conversation_id ?? null,
			context_tokens: contextTokens,
			input_tokens: usage.input_tokens ?? 0,
			output_tokens: usage.output_tokens ?? 0,
			steps: res.stepTypes,
			code: res.code,
			error: errMsg,
		});

		if (isAuthErr) {
			broadcast({
				type: "error",
				turn_id: item.id,
				auth_error: true,
				error: `Antigravity login expired on ${hostname()}. Ask ${activeGuide().name} to run: boxd manage integrations connect antigravity`,
			});
		} else if (isErr) {
			broadcast({ type: "error", turn_id: item.id, error: errMsg });
		} else {
			turnsSinceReflect += 1;
			scheduleIdleReflection();
			broadcast({
				type: "reply",
				turn_id: item.id,
				text: reply,
				ms,
				context_tokens: contextTokens,
				projects: listProjects(),
				graph: graphStore.get(),
			});
		}
	} catch (e) {
		const errMsg = String(e).slice(0, 500);
		log({ kind: "turn_exception", turn_id: item.id, error: errMsg });
		broadcast({ type: "error", turn_id: item.id, error: errMsg });
	} finally {
		runningProc = null;
		busy = false;
		void drain();
	}
}

// ---------- MIME helper ----------

const MIME: Record<string, string> = {
	".html": "text/html; charset=utf-8",
	".htm": "text/html; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".js": "application/javascript; charset=utf-8",
	".mjs": "application/javascript; charset=utf-8",
	".json": "application/json; charset=utf-8",
	".svg": "image/svg+xml",
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".webp": "image/webp",
	".avif": "image/avif",
	".gif": "image/gif",
	".ico": "image/x-icon",
	".mp3": "audio/mpeg",
	".wav": "audio/wav",
	".ogg": "audio/ogg",
	".mp4": "video/mp4",
	".woff2": "font/woff2",
	".txt": "text/plain; charset=utf-8",
};

const mimeFor = (path: string) => MIME[extname(path).toLowerCase()] ?? "application/octet-stream";

// ---------- Gemini API helpers (STT, TTS, Image Gen — isolated from agy) ----------

function pcm16ToWav(pcm: Buffer, sampleRate = 24000, channels = 1, bitsPerSample = 16): Buffer {
	const header = Buffer.alloc(44);
	const byteRate = (sampleRate * channels * bitsPerSample) / 8;
	const blockAlign = (channels * bitsPerSample) / 8;
	header.write("RIFF", 0);
	header.writeUInt32LE(36 + pcm.length, 4);
	header.write("WAVE", 8);
	header.write("fmt ", 12);
	header.writeUInt32LE(16, 16);
	header.writeUInt16LE(1, 20);
	header.writeUInt16LE(channels, 22);
	header.writeUInt32LE(sampleRate, 24);
	header.writeUInt32LE(byteRate, 28);
	header.writeUInt16LE(blockAlign, 32);
	header.writeUInt16LE(bitsPerSample, 34);
	header.write("data", 36);
	header.writeUInt32LE(pcm.length, 40);
	return Buffer.concat([header, pcm]);
}

async function geminiTranscribe(audioBytes: Uint8Array, mimeType: string): Promise<string> {
	if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY not configured on server");
	const cleanMime = mimeType.split(";")[0].trim() || "audio/webm";
	const res = await fetch(
		`https://generativelanguage.googleapis.com/v1beta/models/${STT_MODEL}:generateContent`,
		{
			method: "POST",
			headers: { "x-goog-api-key": GEMINI_API_KEY, "content-type": "application/json" },
			body: JSON.stringify({
				contents: [
					{
						parts: [
							{
								text: `Transcribe this voice message verbatim in the language(s) spoken (usually ${CONFIG.learner.languages.join(", ")}). Output ONLY the transcript text, with no extra commentary or quotes. If there is only silence or noise, output an empty string.`,
							},
							{
								inlineData: {
									mimeType: cleanMime,
									data: Buffer.from(audioBytes).toString("base64"),
								},
							},
						],
					},
				],
				generationConfig: { temperature: 0 },
			}),
		},
	);
	const data = (await res.json().catch(() => null)) as any;
	if (!res.ok) throw new Error(data?.error?.message || `Gemini STT HTTP ${res.status}`);
	return (data?.candidates?.[0]?.content?.parts ?? [])
		.map((p: any) => p.text ?? "")
		.join("")
		.trim();
}

const ttsCache = new Map<string, Buffer>();
const ttsInflight = new Map<string, Promise<Buffer>>();

async function geminiSpeakCached(
	text: string,
	voice = currentVoice,
	style = currentVoiceStyle,
): Promise<{ wav: Buffer; cached: boolean }> {
	const key = `${voice}:${style}:${text}`;
	const hit = ttsCache.get(key);
	if (hit) return { wav: hit, cached: true };
	const pending = ttsInflight.get(key);
	if (pending) return { wav: await pending, cached: true };
	const p = geminiSpeak(text, voice, style)
		.then((wav) => {
			ttsCache.set(key, wav);
			if (ttsCache.size > 24) ttsCache.delete(ttsCache.keys().next().value!);
			return wav;
		})
		.finally(() => ttsInflight.delete(key));
	ttsInflight.set(key, p);
	return { wav: await p, cached: false };
}

async function geminiSpeak(text: string, voice = currentVoice, style = currentVoiceStyle): Promise<Buffer> {
	if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY not configured on server");
	const spoken = stripMarkdownForSpeech(text);
	if (!spoken) throw new Error("empty spoken text");
	let lastErr = "Gemini TTS failed";
	let useStyleMetadata = Boolean(style && style.trim());
	for (let attempt = 1; attempt <= 2; attempt++) {
		const part: Record<string, unknown> = { text: spoken };
		if (useStyleMetadata && style.trim()) {
			part.speechMetadata = { style: style.trim() };
		}
		const res = await fetch(
			`https://generativelanguage.googleapis.com/v1beta/models/${TTS_MODEL}:generateContent`,
			{
				method: "POST",
				headers: { "x-goog-api-key": GEMINI_API_KEY, "content-type": "application/json" },
				body: JSON.stringify({
					contents: [{ parts: [part] }],
					generationConfig: {
						responseModalities: ["AUDIO"],
						speechConfig: {
							voiceConfig: {
								prebuiltVoiceConfig: { voiceName: voice },
							},
						},
					},
				}),
			},
		);
		const data = (await res.json().catch(() => null)) as any;
		if (!res.ok) {
			lastErr = data?.error?.message || `Gemini TTS HTTP ${res.status}`;
			// If the model rejects speechMetadata, retry with plain verbatim text only.
			if (res.status === 400 && useStyleMetadata) {
				useStyleMetadata = false;
			}
			continue;
		}
		const outPart = (data?.candidates?.[0]?.content?.parts ?? []).find((p: any) => p?.inlineData?.data);
		if (!outPart?.inlineData?.data) {
			lastErr = "Gemini TTS returned no audio";
			continue;
		}
		const raw = Buffer.from(outPart.inlineData.data, "base64");
		const mime = String(outPart.inlineData.mimeType ?? "");
		if (mime.includes("wav")) return raw;
		const rateMatch = mime.match(/rate=(\d+)/i);
		const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
		return pcm16ToWav(raw, sampleRate, 1, 16);
	}
	throw new Error(lastErr);
}

async function geminiImagine(prompt: string, aspect = "1:1", transparent = false): Promise<Buffer> {
	if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY not configured on server");
	const res = await fetch(
		`https://generativelanguage.googleapis.com/v1beta/models/${IMAGE_MODEL}:generateContent`,
		{
			method: "POST",
			headers: { "x-goog-api-key": GEMINI_API_KEY, "content-type": "application/json" },
			body: JSON.stringify({
				contents: [{ parts: [{ text: prompt }] }],
				generationConfig: {
					responseModalities: ["IMAGE"],
					imageConfig: {
						aspectRatio: aspect,
						background: transparent ? "TRANSPARENT" : "AUTO",
					},
				},
			}),
		},
	);
	const data = (await res.json().catch(() => null)) as any;
	if (!res.ok) throw new Error(data?.error?.message || `Gemini image HTTP ${res.status}`);
	const part = (data?.candidates?.[0]?.content?.parts ?? []).find((p: any) => p?.inlineData?.data);
	if (!part?.inlineData?.data) throw new Error("Gemini image returned no image data");
	return Buffer.from(part.inlineData.data, "base64");
}

// ---------- API server (port 8787) ----------

const UI_DIST_DIR = join(REPO, "agent/dist");
const UI_DIST_INDEX = join(UI_DIST_DIR, "index.html");
const UI_HTML_PATH = join(REPO, "agent/ui.html");

function computeUiVersion(): string {
	const target = existsSync(UI_DIST_INDEX) ? UI_DIST_INDEX : existsSync(UI_HTML_PATH) ? UI_HTML_PATH : "";
	if (!target) return "api";
	try {
		return createHash("sha256").update(readFileSync(target)).digest("hex").slice(0, 12);
	} catch {
		return "unknown";
	}
}
const UI_VERSION = computeUiVersion();

Bun.serve({
	port: API_PORT,
	idleTimeout: 255,
	async fetch(req, server) {
		const url = new URL(req.url);

		if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });

		if (url.pathname === "/health") {
			return jsonRes({
				ok: true,
				companion: CONFIG.companion.name,
				auth_ok: authOk,
				busy,
				running: runningProc ? 1 : 0,
				queued: queue.length,
				conversation_id: session.conversation_id,
				last_context_tokens: session.last_context_tokens,
				uptime_s: Math.floor((Date.now() - STARTED_AT) / 1000),
			});
		}

		// Localhost-only internal event hook for `canvas` and `say` CLIs
		if (url.pathname === "/internal/event" && req.method === "POST") {
			const ip = server.requestIP(req)?.address ?? "";
			if (!isInternalAuthorized(req, ip)) return jsonRes({ error: "forbidden" }, 403);
			const body = (await req.json().catch(() => null)) as any;
			if (!body || typeof body.type !== "string") return jsonRes({ error: "bad payload" }, 400);

			if (body.type === "status") {
				broadcast({ type: "status", text: String(body.text ?? "") });
				return jsonRes({ ok: true });
			}
			if (body.type === "speak") {
				const text = String(body.text ?? "").trim();
				if (text) {
					log({ kind: "speak", text });
					broadcast({ type: "speak", text });
				}
				return jsonRes({ ok: true });
			}
			if (body.type === "canvas") {
				const next: CanvasState = {
					kind: body.kind ?? "empty",
					title: String(body.title ?? ""),
					url: body.url ? String(body.url) : undefined,
					shareable: Boolean(body.shareable),
					updated_at: new Date().toISOString(),
				};
				saveCanvas(next);
				log({ kind: "canvas", ...next });
				broadcast({ type: "canvas", canvas: next, projects: listProjects() });
				return jsonRes({ ok: true });
			}
			return jsonRes({ error: "unknown event type" }, 400);
		}

		// Localhost-only graph mutation hook for `stream` CLI
		if (url.pathname === "/internal/graph" && req.method === "POST") {
			const ip = server.requestIP(req)?.address ?? "";
			if (!isInternalAuthorized(req, ip)) return jsonRes({ error: "forbidden" }, 403);
			const body = (await req.json().catch(() => null)) as any;
			if (!body || typeof body.action !== "string") return jsonRes({ error: "bad payload" }, 400);

			if (body.action === "stream") {
				const s = graphStore.upsertStream({
					id: body.id,
					title: String(body.title ?? ""),
					emoji: body.emoji,
					color: body.color,
					description: body.description,
					plan: body.plan,
				});
				log({ kind: "graph_stream", stream: s.id, title: s.title });
				broadcast({ type: "graph", graph: graphStore.get() });
				return jsonRes({ ok: true, stream: s });
			}
			if (body.action === "light") {
				const n = graphStore.lightNode({
					id: body.id,
					stream_id: String(body.stream_id ?? "general"),
					title: String(body.title ?? body.id ?? "Topic"),
					kind: body.kind === "artifact" ? "artifact" : "topic",
					summary: body.summary,
					artifact_url: body.artifact_url,
				});
				log({ kind: "graph_light", node: n.id, stream: n.stream_id, title: n.title });
				broadcast({ type: "graph", graph: graphStore.get() });
				return jsonRes({ ok: true, node: n });
			}
			if (body.action === "sprout") {
				const n = graphStore.sproutNode({
					id: body.id,
					stream_id: String(body.stream_id ?? "general"),
					from_id: body.from_id,
					bridge_from_id: body.bridge_from_id,
					title: String(body.title ?? body.id ?? "Next idea"),
					summary: body.summary,
				});
				log({ kind: "graph_sprout", node: n.id, stream: n.stream_id, from: body.from_id ?? null });
				broadcast({ type: "graph", graph: graphStore.get() });
				return jsonRes({ ok: true, node: n });
			}
			if (body.action === "status") {
				const id = String(body.id ?? "").trim();
				const status = body.status === "resting" ? "resting" : "active";
				if (!id || !graphStore.setStreamStatus(id, status)) return jsonRes({ error: "stream not found" }, 404);
				log({ kind: "graph_stream_status", stream: id, status });
				broadcast({ type: "graph", graph: graphStore.get() });
				return jsonRes({ ok: true, graph: graphStore.get() });
			}
			return jsonRes({ error: "unknown graph action" }, 400);
		}

		// Localhost-only image generation hook for `imagine` CLI
		if (url.pathname === "/internal/imagine" && req.method === "POST") {
			const ip = server.requestIP(req)?.address ?? "";
			if (!isInternalAuthorized(req, ip)) return jsonRes({ error: "forbidden" }, 403);
			const body = (await req.json().catch(() => null)) as any;
			const prompt = String(body?.prompt ?? "").trim();
			const aspect = String(body?.aspect ?? "1:1");
			const transparent = Boolean(body?.transparent);
			if (!prompt) return jsonRes({ error: "empty prompt" }, 400);
			try {
				const started = Date.now();
				const img = await geminiImagine(prompt, aspect, transparent);
				log({ kind: "imagine", model: IMAGE_MODEL, aspect, transparent, ms: Date.now() - started, bytes: img.length });
				return new Response(img, { headers: { "content-type": "image/png" } });
			} catch (e) {
				log({ kind: "imagine_error", error: String(e).slice(0, 400) });
				return jsonRes({ error: String(e).slice(0, 400) }, 502);
			}
		}

		// Studio UI (built React app in agent/dist/, fallback to agent/ui.html)
		if (url.pathname === "/" && req.method === "GET") {
			if (existsSync(UI_DIST_INDEX)) {
				return new Response(Bun.file(UI_DIST_INDEX), {
					headers: {
						"content-type": "text/html; charset=utf-8",
						"cache-control": "no-cache, no-store, must-revalidate",
					},
				});
			}
			if (existsSync(UI_HTML_PATH)) {
				return new Response(Bun.file(UI_HTML_PATH), {
					headers: {
						"content-type": "text/html; charset=utf-8",
						"cache-control": "no-cache, no-store, must-revalidate",
					},
				});
			}
			return new Response(`${CONFIG.companion.name} API`, { headers: { "content-type": "text/plain" } });
		}

		if (url.pathname.startsWith("/assets/") && req.method === "GET") {
			const rel = url.pathname.slice("/assets/".length).replace(/[^a-zA-Z0-9._/-]/g, "");
			if (!rel || rel.startsWith(".") || rel.includes("..")) return new Response("Forbidden", { status: 403 });
			const assetPath = join(UI_DIST_DIR, "assets", rel);
			if (!existsSync(assetPath)) return new Response("Not found", { status: 404 });
			return new Response(Bun.file(assetPath), {
				headers: {
					"content-type": mimeFor(assetPath),
					"cache-control": "public, max-age=31536000, immutable",
					"x-content-type-options": "nosniff",
				},
			});
		}

		if (url.pathname === "/logo.svg" && req.method === "GET") {
			const logoPath = join(REPO, "agent/logo.svg");
			if (existsSync(logoPath)) {
				return new Response(Bun.file(logoPath), {
					headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=3600" },
				});
			}
		}

		if (url.pathname === "/manifest.json" && req.method === "GET") {
			return jsonRes({
				name: `${CONFIG.companion.name} Studio`,
				short_name: CONFIG.companion.name,
				start_url: "/",
				display: "standalone",
				background_color: "#F6F6F3",
				theme_color: "#F6F6F3",
				icons: [{ src: "/logo.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }],
			});
		}

		// Everything below requires LEARNER_TOKEN or GUIDE_TOKEN
		const role = getAuthRole(req, url);
		if (!role) return jsonRes({ error: "unauthorized" }, 401);

		if (url.pathname === "/api/events" && req.method === "GET") {
			let ctrlRef: ReadableStreamDefaultController<Uint8Array> | null = null;
			let pingTimer: ReturnType<typeof setInterval> | null = null;
			const stream = new ReadableStream<Uint8Array>({
				start(ctrl) {
					ctrlRef = ctrl;
					sseClients.add(ctrl);
					ctrl.enqueue(
						encoder.encode(
							`data: ${JSON.stringify({
								type: "hello",
								ui_version: UI_VERSION,
								busy,
								canvas: currentCanvas,
								projects: listProjects(),
								graph: graphStore.get(),
								context_tokens: session.last_context_tokens,
							})}\n\n`,
						),
					);
					pingTimer = setInterval(() => {
						try {
							ctrl.enqueue(encoder.encode(": ping\n\n"));
						} catch {
							if (pingTimer) clearInterval(pingTimer);
							sseClients.delete(ctrl);
						}
					}, 20_000);
				},
				cancel() {
					if (pingTimer) clearInterval(pingTimer);
					if (ctrlRef) sseClients.delete(ctrlRef);
				},
			});
			return new Response(stream, {
				headers: {
					"content-type": "text/event-stream; charset=utf-8",
					"cache-control": "no-cache",
					connection: "keep-alive",
					...CORS_HEADERS,
				},
			});
		}

		if (url.pathname === "/api/state" && req.method === "GET") {
			refreshConfigIfChanged();
			const phil = readPhilosophy(STATE, REPO);
			const authToken = extractAuthToken(req, url);
			return jsonRes(
				{
					role,
					ui_version: UI_VERSION,
					solo: isSoloInstance(CONFIG),
					instance: {
						companion: CONFIG.companion.name,
						learner: { id: CONFIG.learner.id, name: CONFIG.learner.name },
						guides: CONFIG.guides,
						primary_guide: activeGuide(),
					},
					philosophy: {
						preset: phil.preset,
						presets: listPresets(REPO),
					},
					guardrails: {
						daily_minutes: CONFIG.guardrails.daily_minutes,
						quiet_hours: CONFIG.guardrails.quiet_hours,
						timezone: CONFIG.guardrails.timezone,
					},
					graph: graphStore.get(),
					model: activeMainModel(),
					effort: activeMainEffort(),
					busy,
					queued: queue.length,
					canvas: currentCanvas,
					projects: listProjects(),
					history: recentHistory(30, session.started_at),
					session: {
						active: Boolean(session.conversation_id),
						turns: session.turns,
						context_tokens: session.last_context_tokens,
						max_context: MAX_CONTEXT,
					},
				},
				200,
				{ "set-cookie": buildAuthCookieHeader(req, authToken) },
			);
		}

		if (url.pathname === "/api/graph" && req.method === "GET") {
			return jsonRes(graphStore.get());
		}

		// Guide / owner endpoints (philosophy, nudge seeds, memory, digests, reflection, guardrails, model, voice)
		if (url.pathname === "/api/guide/state" && req.method === "GET") {
			if (role !== "guide") return jsonRes({ error: "forbidden" }, 403);
			refreshConfigIfChanged();
			const phil = readPhilosophy(STATE, REPO);
			const memoryPath = join(MEMORY_DIR, "MEMORY.md");
			const solo = isSoloInstance(CONFIG);
			return jsonRes({
				solo,
				config: CONFIG,
				setup_token: solo ? GUIDE_TOKEN : LEARNER_TOKEN,
				philosophy: phil,
				presets: listPresets(REPO),
				learner_profile: readLearnerProfile(STATE),
				nudge_seeds: readNudgeSeeds(STATE),
				memory: existsSync(memoryPath) ? readFileSync(memoryPath, "utf8") : "",
				digests: readRecentDigests(STATE),
				guardrails: CONFIG.guardrails,
				today_minutes: db.todayActiveMinutes(CONFIG.learner.id, CONFIG.guardrails.timezone),
				models: {
					model: activeMainModel(),
					effort: activeMainEffort(),
					builder_model: activeBuilderModel(),
					builder_effort: activeBuilderEffort(),
				},
				voice: {
					current: currentVoice,
					style: currentVoiceStyle,
					model: TTS_MODEL,
					available: GEMINI_TTS_VOICES,
				},
			});
		}

		if (url.pathname === "/api/guide/guardrails" && req.method === "POST") {
			if (role !== "guide") return jsonRes({ error: "forbidden" }, 403);
			const body = (await req.json().catch(() => null)) as any;
			if (body?.daily_minutes !== undefined) {
				const dm = body.daily_minutes === null || body.daily_minutes === "" ? 0 : Number(body.daily_minutes);
				if (!Number.isFinite(dm) || dm < 0) return jsonRes({ error: "invalid daily_minutes" }, 400);
				CONFIG.guardrails.daily_minutes = dm > 0 ? Math.round(dm) : undefined;
			}
			if (body?.quiet_hours !== undefined) {
				const qh = String(body.quiet_hours ?? "").trim();
				if (qh && !isValidQuietHours(qh)) {
					return jsonRes({ error: "quiet_hours must be valid HH:MM-HH:MM with distinct start and end" }, 400);
				}
				CONFIG.guardrails.quiet_hours = qh || undefined;
			}
			if (body?.timezone !== undefined) {
				const tz = String(body.timezone ?? "").trim();
				if (!isValidTimezone(tz)) return jsonRes({ error: `Invalid timezone: ${tz}` }, 400);
				CONFIG.guardrails.timezone = tz;
			}
			if (typeof body?.kid_safe === "boolean") {
				CONFIG.guardrails.kid_safe = body.kid_safe;
			}
			persistConfig();
			contextDirty = true;
			log({ kind: "guardrails_update", guardrails: CONFIG.guardrails });
			return jsonRes({
				ok: true,
				guardrails: CONFIG.guardrails,
				today_minutes: db.todayActiveMinutes(CONFIG.learner.id, CONFIG.guardrails.timezone),
			});
		}

		if (url.pathname === "/api/guide/model" && req.method === "POST") {
			if (role !== "guide") return jsonRes({ error: "forbidden" }, 403);
			const body = (await req.json().catch(() => null)) as any;
			if (typeof body?.model === "string" && body.model.trim()) {
				CONFIG.companion.model = body.model.trim();
			}
			if (body?.effort !== undefined) {
				CONFIG.companion.effort = normalizeEffort(String(body.effort ?? ""));
			}
			if (typeof body?.builder_model === "string" && body.builder_model.trim()) {
				CONFIG.companion.builder_model = body.builder_model.trim();
			}
			if (body?.builder_effort !== undefined) {
				CONFIG.companion.builder_effort = normalizeEffort(String(body.builder_effort ?? ""));
			}
			persistConfig();
			log({
				kind: "model_update",
				model: activeMainModel(),
				effort: activeMainEffort(),
				builder_model: activeBuilderModel(),
				builder_effort: activeBuilderEffort(),
			});
			return jsonRes({
				ok: true,
				models: {
					model: activeMainModel(),
					effort: activeMainEffort(),
					builder_model: activeBuilderModel(),
					builder_effort: activeBuilderEffort(),
				},
			});
		}

		if (url.pathname === "/api/stream/status" && req.method === "POST") {
			const body = (await req.json().catch(() => null)) as any;
			const id = String(body?.id ?? "").trim();
			const status = body?.status === "resting" ? "resting" : "active";
			if (!id) return jsonRes({ error: "missing stream id" }, 400);
			if (!graphStore.setStreamStatus(id, status)) return jsonRes({ error: "stream not found" }, 404);
			log({ kind: "graph_stream_status", stream: id, status });
			broadcast({ type: "graph", graph: graphStore.get() });
			return jsonRes({ ok: true, graph: graphStore.get() });
		}

		if (url.pathname === "/api/guide/stream/delete" && req.method === "POST") {
			if (role !== "guide") return jsonRes({ error: "forbidden" }, 403);
			const body = (await req.json().catch(() => null)) as any;
			const id = String(body?.id ?? "").trim();
			if (!id) return jsonRes({ error: "missing stream id" }, 400);
			const removed = graphStore.removeStream(id);
			if (!removed) return jsonRes({ error: "stream not found" }, 404);
			log({ kind: "graph_stream_delete", stream: id });
			broadcast({ type: "graph", graph: graphStore.get() });
			return jsonRes({ ok: true, graph: graphStore.get() });
		}

		if (url.pathname === "/api/guide/voice" && req.method === "POST") {
			if (role !== "guide") return jsonRes({ error: "forbidden" }, 403);
			const body = (await req.json().catch(() => null)) as any;
			if (typeof body?.voice === "string" && body.voice.trim()) {
				const v = body.voice.trim();
				if (!(GEMINI_TTS_VOICES as readonly string[]).includes(v)) {
					return jsonRes({ error: `Unknown Gemini TTS voice: ${v}` }, 400);
				}
				currentVoice = v;
				CONFIG.companion.voice = v;
			}
			if (typeof body?.voice_style === "string") {
				currentVoiceStyle = body.voice_style.trim().slice(0, 240);
				CONFIG.companion.voice_style = currentVoiceStyle;
			}
			persistConfig();
			ttsCache.clear();
			log({ kind: "voice_update", voice: currentVoice, voice_style: currentVoiceStyle });
			return jsonRes({ ok: true, voice: currentVoice, voice_style: currentVoiceStyle });
		}

		if (url.pathname === "/api/guide/profile" && req.method === "POST") {
			if (role !== "guide") return jsonRes({ error: "forbidden" }, 403);
			const body = (await req.json().catch(() => null)) as any;
			const content = String(body?.learner_profile ?? "").trim();
			if (!content) return jsonRes({ error: "empty learner_profile" }, 400);
			writeLearnerProfile(STATE, content);
			contextDirty = true;
			log({ kind: "learner_profile_update" });
			return jsonRes({ ok: true, learner_profile: readLearnerProfile(STATE) });
		}

		if (url.pathname === "/api/guide/reflect" && req.method === "POST") {
			if (role !== "guide") return jsonRes({ error: "forbidden" }, 403);
			const res = await triggerReflection("manual");
			return jsonRes(res, res.ok ? 200 : 409);
		}

		if (url.pathname === "/api/guide/nudge" && req.method === "POST") {
			if (role !== "guide") return jsonRes({ error: "forbidden" }, 403);
			const body = (await req.json().catch(() => null)) as any;
			const seed = String(body?.seed ?? "").trim();
			if (!seed) return jsonRes({ error: "empty seed" }, 400);
			const stream = typeof body?.stream === "string" && body.stream.trim() ? body.stream.trim() : undefined;
			const updated = appendNudgeSeed(STATE, seed, stream, activeGuide().name);
			contextDirty = true;
			log({ kind: "nudge_seed", seed, stream: stream ?? null, by: activeGuide().id });
			return jsonRes({ ok: true, nudge_seeds: updated });
		}

		if (url.pathname === "/api/guide/philosophy" && req.method === "POST") {
			if (role !== "guide") return jsonRes({ error: "forbidden" }, 403);
			const body = (await req.json().catch(() => null)) as any;
			try {
				if (typeof body?.preset === "string" && body.preset.trim()) {
					const yaml = applyPreset(STATE, REPO, body.preset.trim());
					contextDirty = true;
					log({ kind: "philosophy_preset", preset: body.preset.trim() });
					return jsonRes({ ok: true, preset: body.preset.trim(), yaml });
				}
				if (typeof body?.yaml === "string" && body.yaml.trim()) {
					writePhilosophyYaml(STATE, body.yaml);
					contextDirty = true;
					const phil = readPhilosophy(STATE, REPO);
					log({ kind: "philosophy_update", preset: phil.preset });
					return jsonRes({ ok: true, ...phil });
				}
				return jsonRes({ error: "provide preset or yaml" }, 400);
			} catch (e) {
				return jsonRes({ error: String(e) }, 400);
			}
		}

		if (url.pathname === "/api/transcribe" && req.method === "POST") {
			try {
				const started = Date.now();
				const contentType = req.headers.get("content-type") ?? "audio/webm";
				let audioBytes: Uint8Array;
				let mimeType = contentType;
				if (contentType.includes("multipart/form-data")) {
					const form = await req.formData();
					const file = form.get("audio");
					if (!(file instanceof Blob)) return jsonRes({ error: "missing audio file" }, 400);
					audioBytes = new Uint8Array(await file.arrayBuffer());
					mimeType = file.type || "audio/webm";
				} else {
					audioBytes = new Uint8Array(await req.arrayBuffer());
				}
				if (audioBytes.length === 0) return jsonRes({ error: "empty audio" }, 400);
				const text = await geminiTranscribe(audioBytes, mimeType);
				const ms = Date.now() - started;
				log({ kind: "stt", model: STT_MODEL, bytes: audioBytes.length, ms, chars: text.length });
				return jsonRes({ ok: true, text, ms });
			} catch (e) {
				const err = String(e).slice(0, 400);
				log({ kind: "stt_error", error: err });
				return jsonRes({ error: err }, 502);
			}
		}

		if (url.pathname === "/api/speak" && req.method === "POST") {
			refreshConfigIfChanged();
			try {
				const started = Date.now();
				const body = (await req.json().catch(() => null)) as any;
				const text = String(body?.text ?? "").trim();
				if (!text) return jsonRes({ error: "empty text" }, 400);
				const voice = typeof body?.voice === "string" && body.voice ? body.voice : currentVoice;
				const style = typeof body?.voice_style === "string" ? body.voice_style : currentVoiceStyle;
				const { wav, cached } = await geminiSpeakCached(text.slice(0, 2000), voice, style);
				const ms = Date.now() - started;
				log({ kind: "tts", model: TTS_MODEL, voice, chars: text.length, ms, bytes: wav.length, cached });
				return new Response(wav, {
					headers: {
						"content-type": "audio/wav",
						"cache-control": "no-store",
						...CORS_HEADERS,
					},
				});
			} catch (e) {
				const err = String(e).slice(0, 400);
				log({ kind: "tts_error", error: err });
				return jsonRes({ error: err }, 502);
			}
		}

		if (url.pathname === "/api/chat" && req.method === "POST") {
			refreshConfigIfChanged();
			if (role === "learner" && isInQuietHours(CONFIG.guardrails.quiet_hours, CONFIG.guardrails.timezone)) {
				return jsonRes(
					{
						error: `${CONFIG.companion.name} is resting during quiet hours (${CONFIG.guardrails.quiet_hours}). Let's pick up again tomorrow!`,
						quiet_hours: true,
					},
					403,
				);
			}
			if (
				role === "learner" &&
				typeof CONFIG.guardrails.daily_minutes === "number" &&
				CONFIG.guardrails.daily_minutes > 0 &&
				db.todayActiveMinutes(CONFIG.learner.id, CONFIG.guardrails.timezone) >= CONFIG.guardrails.daily_minutes
			) {
				return jsonRes(
					{
						error: `Great session today! You've reached today's ${CONFIG.guardrails.daily_minutes}-minute rhythm budget — let's pick up again tomorrow.`,
						daily_limit: true,
					},
					403,
				);
			}
			const body = (await req.json().catch(() => null)) as any;
			const message = String(body?.message ?? "").trim();
			if (!message) return jsonRes({ error: "empty message" }, 400);
			const requestedSender = typeof body?.sender === "string" ? body.sender.toLowerCase() : "";
			const matchedGuide = CONFIG.guides.find((g) => g.id === requestedSender);
			const sender =
				role === "guide" && (requestedSender === "guide" || requestedSender === "parent" || matchedGuide)
					? (matchedGuide?.id ?? activeGuide().id)
					: CONFIG.learner.id;
			const stream = typeof body?.stream === "string" && body.stream.trim() ? body.stream.trim() : undefined;
			const canvas_state =
				body?.canvas_state && (typeof body.canvas_state === "object" || typeof body.canvas_state === "string")
					? body.canvas_state
					: undefined;
			if (body?.reset_session === true) {
				resetSessionState();
				log({ kind: "session_reset", reason: "topic_switch" });
				broadcast({ type: "session_reset" });
			}
			const turnId = `t_${Date.now()}_${randomBytes(3).toString("hex")}`;
			queue.push({ id: turnId, sender, message, stream, canvas_state });
			void drain();
			return jsonRes({ ok: true, turn_id: turnId, sender, stream: stream ?? null, queued: queue.length });
		}

		if (url.pathname === "/api/canvas" && req.method === "POST") {
			const body = (await req.json().catch(() => null)) as any;
			const kind = String(body?.kind ?? "").trim();
			if (kind === "empty") {
				saveCanvas({ kind: "empty", title: "", updated_at: new Date().toISOString() });
				log({ kind: "canvas_clear" });
				broadcast({ type: "canvas", canvas: currentCanvas, projects: listProjects() });
				return jsonRes({ ok: true, canvas: currentCanvas });
			}
			if (kind === "url") {
				const targetUrl = String(body?.url ?? "").trim();
				if (!targetUrl || (!targetUrl.startsWith("https://") && !targetUrl.startsWith("http://") && !targetUrl.startsWith("/"))) {
					return jsonRes({ error: "invalid canvas url" }, 400);
				}
				saveCanvas({
					kind: "url",
					title: String(body?.title ?? "").trim(),
					url: targetUrl,
					shareable: Boolean(body?.shareable),
					updated_at: new Date().toISOString(),
				});
				log({ kind: "canvas_open", title: currentCanvas.title, url: targetUrl });
				broadcast({ type: "canvas", canvas: currentCanvas, projects: listProjects() });
				return jsonRes({ ok: true, canvas: currentCanvas });
			}
			return jsonRes({ error: "unsupported canvas kind" }, 400);
		}

		if (url.pathname === "/api/stop" && req.method === "POST") {
			queue.length = 0;
			if (runningProc) {
				stopped = true;
				runningProc.kill("SIGINT");
				return jsonRes({ ok: true, stopped: true });
			}
			return jsonRes({ ok: true, stopped: false });
		}

		if (url.pathname === "/api/session/reset" && req.method === "POST") {
			resetSessionState();
			log({ kind: "session_reset" });
			broadcast({ type: "session_reset" });
			return jsonRes({ ok: true });
		}

		if (url.pathname.startsWith("/api/canvas/") && req.method === "GET") {
			const name = url.pathname.slice("/api/canvas/".length).replace(/[^a-zA-Z0-9._-]/g, "");
			if (!name || name.startsWith(".") || name.includes("..")) return new Response("Forbidden", { status: 403 });
			const filePath = join(CANVAS_DIR, name);
			if (!existsSync(filePath)) return new Response("Not found", { status: 404 });
			const authToken = extractAuthToken(req, url);
			return new Response(Bun.file(filePath), {
				headers: {
					"content-type": mimeFor(filePath),
					"x-content-type-options": "nosniff",
					"cache-control": "private, no-store",
					"set-cookie": buildAuthCookieHeader(req, authToken),
					...CORS_HEADERS,
				},
			});
		}

		if (url.pathname.startsWith("/api/media/") && req.method === "GET") {
			const name = url.pathname.slice("/api/media/".length).replace(/[^a-zA-Z0-9._-]/g, "");
			if (!name || name.startsWith(".") || name.includes("..")) return new Response("Forbidden", { status: 403 });
			const filePath = join(MEDIA_DIR, name);
			if (!existsSync(filePath)) return new Response("Not found", { status: 404 });
			return new Response(Bun.file(filePath), {
				headers: {
					"content-type": mimeFor(filePath),
					"x-content-type-options": "nosniff",
					"content-security-policy": "default-src 'none'; sandbox",
					"cache-control": "private, no-cache",
					...CORS_HEADERS,
				},
			});
		}

		return jsonRes({ error: "not found" }, 404);
	},
});

// ---------- Public share server (port 8788, ~/public/<slug>/) ----------

const PUBLIC_REAL = realpathSync(PUBLIC_DIR);

Bun.serve({
	port: SHARE_PORT,
	fetch(req) {
		if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
		const url = new URL(req.url);
		let decoded: string;
		try {
			decoded = decodeURIComponent(url.pathname);
		} catch {
			return new Response("Bad Request", { status: 400 });
		}

		if (decoded === "/" || decoded === "") {
			return new Response(`${CONFIG.companion.name} Share — open a project link.`, {
				status: 404,
				headers: { "content-type": "text/plain; charset=utf-8" },
			});
		}

		const segments = decoded.split("/").filter(Boolean);
		if (segments.some((s) => s === ".." || s === "." || s.startsWith("."))) {
			return new Response("Forbidden", { status: 403 });
		}

		let candidate = resolve(PUBLIC_REAL, ...segments);
		if (!existsSync(candidate)) return new Response("Not found", { status: 404 });

		const realCandidate = realpathSync(candidate);
		if (realCandidate !== PUBLIC_REAL && !realCandidate.startsWith(PUBLIC_REAL + "/")) {
			return new Response("Forbidden", { status: 403 });
		}

		if (statSync(realCandidate).isDirectory()) {
			if (!url.pathname.endsWith("/")) {
				return Response.redirect(url.pathname + "/" + url.search, 301);
			}
			const idx = join(realCandidate, "index.html");
			if (!existsSync(idx)) return new Response("Not found", { status: 404 });
			candidate = idx;
		} else {
			candidate = realCandidate;
		}

		return new Response(Bun.file(candidate), {
			headers: {
				"content-type": mimeFor(candidate),
				"x-content-type-options": "nosniff",
				"referrer-policy": "no-referrer",
				"cache-control": "public, max-age=10",
			},
		});
	},
});

console.log(`${CONFIG.companion.name} API on :${API_PORT}, public share on :${SHARE_PORT} (dir ${PUBLIC_DIR})`);
