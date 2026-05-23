import { describe, expect, it } from "bun:test";
import { parseTask } from "../markdown/parser.ts";

const FRONTMATTER = `---
id: TASK-1
title: Test Task
status: To Do
assignee: []
created_date: '2025-01-01'
labels: []
dependencies: []
---`;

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
