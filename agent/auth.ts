import { timingSafeEqual } from "node:crypto";

export type AuthRole = "guide" | "learner";

export const AUTH_COOKIE_NAME = "kukai_token";

export function safeEqual(a: string, b: string): boolean {
	if (!a || !b) return false;
	const ba = Buffer.from(a);
	const bb = Buffer.from(b);
	if (ba.length !== bb.length) return false;
	return timingSafeEqual(ba, bb);
}

export function readCookie(req: Request, name: string): string {
	const header = req.headers.get("cookie") ?? "";
	if (!header) return "";
	for (const part of header.split(";")) {
		const eq = part.indexOf("=");
		if (eq === -1) continue;
		const k = part.slice(0, eq).trim();
		if (k !== name) continue;
		const raw = part.slice(eq + 1).trim();
		try {
			return decodeURIComponent(raw);
		} catch {
			return raw;
		}
	}
	return "";
}

/**
 * Extract auth token from Authorization: Bearer, ?token=, or the kukai_token cookie.
 * An explicit Bearer header or ?token= param takes precedence and does NOT fall back
 * to the cookie if empty or invalid.
 */
export function extractAuthToken(req: Request, url: URL): string {
	const auth = req.headers.get("authorization") ?? "";
	if (/^Bearer(?:\s|$)/i.test(auth)) {
		return auth.slice(6).trim();
	}
	const queryToken = url.searchParams.get("token");
	if (queryToken !== null) {
		return queryToken;
	}
	return readCookie(req, AUTH_COOKIE_NAME);
}

export function resolveAuthRole(token: string, guideToken: string, learnerToken: string): AuthRole | null {
	if (!token) return null;
	if (safeEqual(token, guideToken)) return "guide";
	if (safeEqual(token, learnerToken)) return "learner";
	return null;
}

export function buildAuthCookieHeader(req: Request, token: string): string {
	const forwardedProto = (req.headers.get("x-forwarded-proto") ?? "").split(",")[0].trim().toLowerCase();
	const secure = forwardedProto === "https" || new URL(req.url).protocol === "https:";
	return `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/api/${secure ? "; Secure" : ""}`;
}
