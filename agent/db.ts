import { Database } from "bun:sqlite";
import { join } from "node:path";
import { startOfLocalDayIso } from "./config.ts";

export type TurnRecord = {
	id: string;
	t: string;
	sender: string;
	stream: string | null;
	message: string;
	reply: string;
	ms: number;
	conversation_id: string | null;
	context_tokens: number;
	input_tokens: number;
	output_tokens: number;
	steps: string[];
	code: number;
	error?: string;
};

export class KukaiDB {
	private db: Database;

	constructor(stateDir: string) {
		const path = join(stateDir, "kukai.db");
		this.db = new Database(path, { create: true });
		this.db.exec("PRAGMA journal_mode = WAL;");
		this.db.exec("PRAGMA synchronous = NORMAL;");
		this.db.exec("PRAGMA busy_timeout = 5000;");
		this.migrate();
	}

	private migrate(): void {
		this.db.exec(`
			CREATE TABLE IF NOT EXISTS turns (
				rowid INTEGER PRIMARY KEY AUTOINCREMENT,
				id TEXT NOT NULL,
				t TEXT NOT NULL,
				sender TEXT NOT NULL,
				stream TEXT,
				message TEXT NOT NULL,
				reply TEXT NOT NULL DEFAULT '',
				ms INTEGER NOT NULL DEFAULT 0,
				conversation_id TEXT,
				context_tokens INTEGER NOT NULL DEFAULT 0,
				input_tokens INTEGER NOT NULL DEFAULT 0,
				output_tokens INTEGER NOT NULL DEFAULT 0,
				steps_json TEXT NOT NULL DEFAULT '[]',
				code INTEGER NOT NULL DEFAULT 0,
				error TEXT
			);

			CREATE INDEX IF NOT EXISTS idx_turns_t ON turns(t);
			CREATE INDEX IF NOT EXISTS idx_turns_sender ON turns(sender);
			CREATE INDEX IF NOT EXISTS idx_turns_stream ON turns(stream);

			CREATE VIRTUAL TABLE IF NOT EXISTS turns_fts USING fts5(
				message,
				reply,
				sender,
				stream,
				content='turns',
				content_rowid='rowid'
			);

			CREATE TRIGGER IF NOT EXISTS turns_ai AFTER INSERT ON turns BEGIN
				INSERT INTO turns_fts(rowid, message, reply, sender, stream)
				VALUES (new.rowid, new.message, new.reply, new.sender, coalesce(new.stream, ''));
			END;

			CREATE TABLE IF NOT EXISTS events (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				t TEXT NOT NULL,
				kind TEXT NOT NULL,
				payload_json TEXT NOT NULL
			);

			CREATE INDEX IF NOT EXISTS idx_events_t ON events(t);
			CREATE INDEX IF NOT EXISTS idx_events_kind ON events(kind);
		`);
	}

	insertTurn(rec: TurnRecord): void {
		this.db
			.prepare(
				`INSERT INTO turns (id, t, sender, stream, message, reply, ms, conversation_id, context_tokens, input_tokens, output_tokens, steps_json, code, error)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			)
			.run(
				rec.id,
				rec.t,
				rec.sender,
				rec.stream,
				rec.message,
				rec.reply,
				rec.ms,
				rec.conversation_id,
				rec.context_tokens,
				rec.input_tokens,
				rec.output_tokens,
				JSON.stringify(rec.steps ?? []),
				rec.code,
				rec.error ?? null,
			);
	}

	insertEvent(kind: string, payload: Record<string, unknown>): void {
		this.db
			.prepare("INSERT INTO events (t, kind, payload_json) VALUES (?, ?, ?)")
			.run(new Date().toISOString(), kind, JSON.stringify(payload));
	}

	recentTurns(limit = 30): Array<{ t: string; sender: string; stream: string | null; message: string; reply: string }> {
		const rows = this.db
			.prepare("SELECT t, sender, stream, message, reply FROM turns ORDER BY rowid DESC LIMIT ?")
			.all(limit) as Array<{ t: string; sender: string; stream: string | null; message: string; reply: string }>;
		return rows.reverse();
	}

	searchTurns(
		query: string,
		limit = 10,
	): Array<{ t: string; sender: string; stream: string | null; message: string; reply: string }> {
		const q = query.trim();
		if (!q) return [];
		try {
			const ftsQuery = q
				.replace(/["'*()]/g, " ")
				.split(/\s+/)
				.filter(Boolean)
				.map((w) => `"${w}"*`)
				.join(" ");
			if (ftsQuery) {
				return this.db
					.prepare(
						`SELECT t.t, t.sender, t.stream, t.message, t.reply
						 FROM turns_fts f JOIN turns t ON t.rowid = f.rowid
						 WHERE turns_fts MATCH ?
						 ORDER BY bm25(turns_fts)
						 LIMIT ?`,
					)
					.all(ftsQuery, limit) as Array<{
					t: string;
					sender: string;
					stream: string | null;
					message: string;
					reply: string;
				}>;
			}
		} catch {}
		const like = `%${q}%`;
		return this.db
			.prepare(
				`SELECT t, sender, stream, message, reply FROM turns
				 WHERE message LIKE ? OR reply LIKE ?
				 ORDER BY rowid DESC LIMIT ?`,
			)
			.all(like, like, limit) as Array<{
			t: string;
			sender: string;
			stream: string | null;
			message: string;
			reply: string;
		}>;
	}

	/** Estimate active learner minutes today in `timezone` (sum of turn durations + gaps <5m). */
	todayActiveMinutes(learnerId: string, timezone?: string): number {
		const sinceIso = startOfLocalDayIso(timezone);
		const rows = this.db
			.prepare("SELECT t, ms FROM turns WHERE sender = ? AND t >= ? ORDER BY rowid ASC")
			.all(learnerId, sinceIso) as Array<{ t: string; ms: number }>;
		if (rows.length === 0) return 0;
		let totalMs = 0;
		for (let i = 0; i < rows.length; i++) {
			totalMs += Math.max(rows[i].ms, 20_000);
			if (i > 0) {
				const gap = Date.parse(rows[i].t) - Date.parse(rows[i - 1].t);
				if (gap > 0 && gap < 5 * 60 * 1000) totalMs += gap;
			}
		}
		return Math.round(totalMs / 60_000);
	}

	close(): void {
		this.db.close();
	}
}
