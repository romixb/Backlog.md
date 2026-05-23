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

	it("accumulated comments are all visible after multiple appends", () => {
		const once = appendComment(BASE_CONTENT, "User", "First");
		const twice = appendComment(once, "Claude", "Second");
		const task = parseTask(twice);
		expect(task.comments).toHaveLength(2);
		expect(task.comments?.[0]?.author).toBe("User");
		expect(task.comments?.[1]?.author).toBe("Claude");
	});

	it("trims whitespace from comment text before storing", () => {
		const updated = appendComment(BASE_CONTENT, "User", "  padded  ");
		const task = parseTask(updated);
		expect(task.comments?.[0]?.text).toBe("padded");
	});
});
