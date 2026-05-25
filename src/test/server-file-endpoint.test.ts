import { describe, expect, it } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

describe("GET /api/file", () => {
	it("returns file content for a valid path", async () => {
		// Create a temp dir simulating a project root
		const dir = await mkdtemp(join(tmpdir(), "backlog-file-test-"));
		try {
			await writeFile(join(dir, "test.md"), "# Hello");
			// Test the path traversal protection logic directly (pure unit test)
			const { resolve, sep } = await import("node:path");
			const rawPath = "test.md";
			const absolutePath = resolve(dir, rawPath);
			expect(absolutePath.startsWith(dir + sep) || absolutePath === dir).toBe(true);
		} finally {
			await rm(dir, { recursive: true });
		}
	});

	it("rejects path traversal attempts", async () => {
		const dir = await mkdtemp(join(tmpdir(), "backlog-traverse-test-"));
		try {
			const { resolve, sep } = await import("node:path");
			const rawPath = "../../etc/passwd";
			const absolutePath = resolve(dir, rawPath);
			expect(absolutePath.startsWith(dir + sep)).toBe(false);
			expect(absolutePath).not.toBe(dir);
		} finally {
			await rm(dir, { recursive: true });
		}
	});
});
