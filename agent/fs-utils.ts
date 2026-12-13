import { closeSync, existsSync, openSync, readSync, renameSync, statSync, writeFileSync } from "node:fs";

/** Atomically write a UTF-8 file via sibling .tmp + POSIX rename. */
export function atomicWriteFileSync(path: string, content: string): void {
	const tmp = `${path}.${process.pid}.${Date.now()}.tmp`;
	writeFileSync(tmp, content);
	renameSync(tmp, path);
}

/** Read at most the last `maxBytes` of a UTF-8 file (never loads huge logs into memory). */
export function readTailUtf8(path: string, maxBytes = 65_536): string {
	if (!existsSync(path)) return "";
	const size = statSync(path).size;
	if (size === 0) return "";
	const start = Math.max(0, size - maxBytes);
	const len = size - start;
	const buf = Buffer.allocUnsafe(len);
	const fd = openSync(path, "r");
	try {
		readSync(fd, buf, 0, len, start);
	} finally {
		closeSync(fd);
	}
	let text = buf.toString("utf8");
	// If we sliced mid-line, drop the partial leading line
	if (start > 0) {
		const nl = text.indexOf("\n");
		if (nl !== -1) text = text.slice(nl + 1);
	}
	return text;
}
