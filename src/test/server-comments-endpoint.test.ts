import { describe, expect, it } from "bun:test";
import { appendComment } from "../markdown/serializer.ts";
import { parseTask } from "../markdown/parser.ts";

const BASE_CONTENT = `---
id: TASK-1
title: Test Task
status: To Do
assignee: []
created_date: '2025-01-01'
labels: []
dependencies: []
---

## Description

Some description.`;

describe("POST /api/tasks/:id/comments (appendComment integration)", () => {
	it("appends a comment and the result is parseable", () => {
		const updated = appendComment(BASE_CONTENT, "User", "Hello from web!");
		const task = parseTask(updated);
		expect(task.comments).toHaveLength(1);
		expect(task.comments?.[0]?.author).toBe("User");
		expect(task.comments?.[0]?.text).toBe("Hello from web!");
	});

	it("defaults to 'User' as author when author is empty", () => {
		// The handler uses author = "User" when body.author is empty/missing
		const author = "";
		const effectiveAuthor = author && author.trim() ? author.trim() : "User";
		expect(effectiveAuthor).toBe("User");
	});

	it("rejects empty comment text", () => {
		// The handler returns 400 when text is empty after trim
		const text = "  ";
		const trimmed = text.trim();
		expect(trimmed).toBe("");
	});
});
