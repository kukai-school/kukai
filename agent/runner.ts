import { spawn, type Subprocess } from "bun";

const VALID_EFFORTS = new Set(["none", "minimal", "low", "medium", "high", "xhigh", "max"]);

export type RunnerTurnInput = {
	turnId: string;
	promptText: string;
	resumeId: string | null;
	model: string;
	effort?: string;
	builderModel?: string;
	builderEffort?: string;
	cwd: string;
	internalToken: string;
	apiPort: number;
	shareUrl: string;
	onDelta: (text: string) => void;
	onStep: (stepType: string, state: string) => void;
	onSpawn?: (proc: Subprocess) => void;
};

export type RunnerTurnResult = {
	code: number;
	stderr: string;
	rawOut: string;
	resultObj: any;
	lastStepContextTokens: number;
	stepTypes: string[];
};

export function normalizeEffort(effort?: string): string {
	const clean = (effort ?? "").trim().toLowerCase();
	return VALID_EFFORTS.has(clean) ? clean : "";
}

export function buildSubprocessEnv(opts: {
	internalToken: string;
	apiPort: number;
	shareUrl: string;
	turnId?: string;
	builderModel?: string;
	builderEffort?: string;
}): Record<string, string | undefined> {
	const env: Record<string, string | undefined> = {
		...process.env,
		KUKAI_INTERNAL_TOKEN: opts.internalToken,
		KUKAI_API_URL: `http://127.0.0.1:${opts.apiPort}`,
		KUKAI_SHARE_URL: opts.shareUrl,
		...(opts.turnId ? { KUKAI_TURN_ID: opts.turnId } : {}),
		...(opts.builderModel ? { KUKAI_BUILDER_MODEL: opts.builderModel } : {}),
		...(normalizeEffort(opts.builderEffort) ? { KUKAI_BUILDER_EFFORT: normalizeEffort(opts.builderEffort) } : {}),
	};

	// Never leak user-facing auth tokens or GEMINI_API_KEY into the agy subprocess
	delete env.KUKAI_API_TOKEN;
	delete env.PARENT_TOKEN;
	delete env.CHILD_TOKEN;
	delete env.GUARDIAN_TOKEN;
	delete env.LEARNER_TOKEN;
	delete env.GEMINI_API_KEY;
	delete env.GOOGLE_API_KEY;
	return env;
}

export async function runAgyTurn(input: RunnerTurnInput): Promise<RunnerTurnResult> {
	const effort = normalizeEffort(input.effort);
	const args = [
		"agy",
		"-p",
		input.promptText,
		"--model",
		input.model,
		...(effort ? ["--effort", effort] : []),
		"--output-format",
		"stream-json",
		"--dangerously-skip-permissions",
		...(input.resumeId ? ["--resume", input.resumeId] : []),
	];

	const env = buildSubprocessEnv({
		internalToken: input.internalToken,
		apiPort: input.apiPort,
		shareUrl: input.shareUrl,
		turnId: input.turnId,
		builderModel: input.builderModel,
		builderEffort: input.builderEffort,
	});

	const proc = spawn(args, { cwd: input.cwd, env, stdin: "ignore", stdout: "pipe", stderr: "pipe" });
	input.onSpawn?.(proc);

	let resultObj: any = null;
	let lastStepContextTokens = 0;
	const stepTypes: string[] = [];
	let rawOut = "";
	const stderrPromise = new Response(proc.stderr).text();

	const reader = proc.stdout.getReader();
	const decoder = new TextDecoder();
	let buf = "";

	while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		const chunk = decoder.decode(value, { stream: true });
		rawOut += chunk;
		buf += chunk;
		let nl: number;
		while ((nl = buf.indexOf("\n")) !== -1) {
			const line = buf.slice(0, nl).trim();
			buf = buf.slice(nl + 1);
			if (!line) continue;
			try {
				const ev = JSON.parse(line);
				if (ev.event === "step_update" && ev.step_update) {
					const su = ev.step_update;
					if (su.usage) {
						const stepCtx = (su.usage.input_tokens ?? 0) + (su.usage.cache_read_tokens ?? 0);
						if (stepCtx > 0) lastStepContextTokens = stepCtx;
					}
					if (su.step_type && su.state === "DONE" && su.step_type !== "user_input") {
						stepTypes.push(String(su.step_type));
					}
					if (su.step_type === "agent_response" && typeof su.text_delta === "string" && su.text_delta) {
						input.onDelta(su.text_delta);
					} else if (su.step_type && su.step_type !== "user_input") {
						input.onStep(String(su.step_type), String(su.state ?? ""));
					}
				} else if (ev.event === "result" && ev.result) {
					resultObj = ev.result;
				}
			} catch {}
		}
	}
	if (buf.trim()) {
		try {
			const ev = JSON.parse(buf.trim());
			if (ev.event === "result" && ev.result) resultObj = ev.result;
		} catch {}
	}

	const stderr = await stderrPromise;
	const code = await proc.exited;
	return { code, stderr, rawOut, resultObj, lastStepContextTokens, stepTypes };
}
