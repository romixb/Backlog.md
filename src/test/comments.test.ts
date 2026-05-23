import { describe, expect, it } from "bun:test";
import { parseTask } from "../markdown/parser.ts";
import { appendComment } from "../markdown/serializer.ts";

const FRONTMATTER = `---
id: TASK-1
title: Test Task
status: To Do
assignee: []
created_date: '2025-01-01'
labels: []
dependencies: []
---`;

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

describe("appendComment", () => {
	it("creates a Comments section when none exists", () => {
		const result = appendComment(BASE_CONTENT, "Roman", "Hello!");
		expect(result).toContain("## Comments");
		expect(result).toContain("| Roman");
		expect(result).toContain("Hello!");
	});

	it("appends to an existing Comments section", () => {
		const once = appendComment(BASE_CONTENT, "Roman", "First comment");
		const twice = appendComment(once, "Claude", "Second comment");
		expect(twice).toContain("| Roman");
		expect(twice).toContain("First comment");
		expect(twice).toContain("| Claude");
		expect(twice).toContain("Second comment");
	});

	it("trims the comment text before writing", () => {
		const result = appendComment(BASE_CONTENT, "Roman", "  Hello  ");
		expect(result).not.toContain("  Hello  ");
		expect(result).toContain("Hello");
	});

	it("preserves CRLF line endings when input uses CRLF", () => {
		const crlfContent = BASE_CONTENT.replace(/\n/g, "\r\n");
		const result = appendComment(crlfContent, "Roman", "Hello");
		expect(result).toContain("\r\n");
	});

	it("produces output parseable by parseTask (round-trip)", () => {
		const updated = appendComment(BASE_CONTENT, "Roman", "Round-trip check");
		const task = parseTask(updated);
		expect(task.comments).toHaveLength(1);
		expect(task.comments?.[0]?.author).toBe("Roman");
		expect(task.comments?.[0]?.text).toBe("Round-trip check");
	});
});

describe("parseComments", () => {
	it("returns empty array when no Comments section exists", () => {
		const task = parseTask(`${FRONTMATTER}\n\n## Description\n\nSome description.`);
		expect(task.comments).toEqual([]);
	});

	it("parses a single comment", () => {
		const content = `${FRONTMATTER}\n\n## Comments\n\n### 2025-05-23 14:30 | Roman\n\nGreat task!\n`;
		const task = parseTask(content);
		expect(task.comments).toHaveLength(1);
		expect(task.comments?.[0]).toMatchObject({
			timestamp: "2025-05-23 14:30",
			author: "Roman",
			text: "Great task!",
		});
	});

	it("parses multiple comments in order", () => {
		const content = `${FRONTMATTER}\n\n## Comments\n\n### 2025-05-23 14:30 | Roman\n\nFirst.\n\n### 2025-05-23 14:45 | Claude\n\nSecond.\n`;
		const task = parseTask(content);
		expect(task.comments).toHaveLength(2);
		expect(task.comments?.[0]?.author).toBe("Roman");
		expect(task.comments?.[1]?.author).toBe("Claude");
		expect(task.comments?.[1]?.text).toBe("Second.");
	});

	it("trims whitespace from comment text", () => {
		const content = `${FRONTMATTER}\n\n## Comments\n\n### 2025-05-23 14:30 | Roman\n\n  Hello  \n`;
		const task = parseTask(content);
		expect(task.comments?.[0]?.text).toBe("Hello");
	});
});
