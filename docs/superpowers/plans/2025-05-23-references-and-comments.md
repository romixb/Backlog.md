# References File Viewer + Task Comments Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a built-in file viewer for local references in the Backlog web UI, and add an append-only comment thread to each task (readable and writable by both the web UI and Claude via MCP).

**Architecture:** Comments are stored as a `## Comments` section in each task's `.md` file — consistent with the existing markdown-first design. The file viewer is a new modal component that fetches file content from a new server endpoint. Both features are self-contained with no changes to existing task frontmatter or MCP create/edit tools.

**Tech Stack:** Bun + TypeScript 5, React 18, `@uiw/react-md-editor` (already installed), Biome (tabs + double quotes), Bun test runner.

---

## File Map

| File | Action | Responsibility |
|---|---|---|
| `src/types/index.ts` | Modify | Add `Comment` interface; add `comments?` to `Task` |
| `src/markdown/parser.ts` | Modify | Add `parseComments()` and wire into `parseTask()` |
| `src/markdown/serializer.ts` | Modify | Add `appendComment()` — pure string-level append |
| `src/formatters/task-plain-text.ts` | Modify | Render comments in MCP plain-text output |
| `src/mcp/tools/tasks/schemas.ts` | Modify | Add `taskCommentSchema` |
| `src/mcp/tools/tasks/handlers.ts` | Modify | Add `commentTask()` method |
| `src/mcp/tools/tasks/index.ts` | Modify | Register `task_comment` tool |
| `src/server/index.ts` | Modify | Add `GET /api/file` and `POST /api/tasks/:id/comments` routes |
| `src/web/components/FileViewerModal.tsx` | Create | Fetch + render local file (MD or code) |
| `src/web/components/CommentsSection.tsx` | Create | Display + post comments in the web UI |
| `src/web/components/TaskDetailsModal.tsx` | Modify | Wire local-path refs → FileViewerModal; add CommentsSection |
| `src/test/comments.test.ts` | Create | Unit tests for parser + serializer |
| `src/test/mcp-task-comment.test.ts` | Create | Integration tests for `task_comment` MCP tool |
| `src/test/server-file-endpoint.test.ts` | Create | Integration tests for `GET /api/file` |
| `src/test/server-comments-endpoint.test.ts` | Create | Integration tests for `POST /api/tasks/:id/comments` |
| `src/test/web-file-viewer-modal.test.tsx` | Create | SSR render test for FileViewerModal |
| `src/test/web-comments-section.test.tsx` | Create | SSR render test for CommentsSection |
| `src/test/web-task-details-modal-comments.test.tsx` | Create | SSR render test for wired TaskDetailsModal |

---

## Task 1: Add `Comment` type + parse comments in parser

**Files:**
- Modify: `src/types/index.ts`
- Modify: `src/markdown/parser.ts`
- Create: `src/test/comments.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/test/comments.test.ts`:

```typescript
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
```

- [ ] **Step 2: Run test to confirm it fails**

```bash
cd /Users/romanbogatov/Backlog.md && bun test src/test/comments.test.ts
```

Expected: FAIL — `task.comments` is undefined.

- [ ] **Step 3: Add `Comment` interface to types**

In `src/types/index.ts`, add after the `AcceptanceCriterionInput` interface (before the `Task` interface):

```typescript
export interface Comment {
	author: string;
	timestamp: string;
	text: string;
}
```

Then add `comments?: Comment[];` as a field in the `Task` interface (after `definitionOfDoneItems?`):

```typescript
	comments?: Comment[];
```

- [ ] **Step 4: Add `parseComments` and wire into parser**

In `src/markdown/parser.ts`, add `Comment` to the import from `../types/index.ts`:

```typescript
import type { AcceptanceCriterion, Comment, Decision, Document, Milestone, ParsedMarkdown, Task } from "../types/index.ts";
```

Add this function at the bottom of the file (after `extractSection`):

```typescript
export function parseComments(rawContent: string): Comment[] {
	const src = rawContent.replace(/\r\n/g, "\n");
	const commentsSection = extractSection(src, "Comments");
	if (!commentsSection) return [];

	const comments: Comment[] = [];
	const blocks = commentsSection.split(/(?=^### )/m);
	for (const block of blocks.filter((b) => b.trim())) {
		const match = block.match(/^### (\d{4}-\d{2}-\d{2} \d{2}:\d{2}) \| (.+?)\n([\s\S]*)$/);
		if (!match) continue;
		const [, timestamp, author, text] = match;
		comments.push({
			timestamp: timestamp!,
			author: author!.trim(),
			text: text!.trim(),
		});
	}
	return comments;
}
```

In `parseTask()`, add `comments` to the returned object (after `ordinal`):

```typescript
		comments: parseComments(rawContent),
```

- [ ] **Step 5: Run test to confirm it passes**

```bash
cd /Users/romanbogatov/Backlog.md && bun test src/test/comments.test.ts
```

Expected: all 4 tests PASS.

- [ ] **Step 6: Type-check**

```bash
cd /Users/romanbogatov/Backlog.md && bunx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 7: Commit**

```bash
cd /Users/romanbogatov/Backlog.md && git add src/types/index.ts src/markdown/parser.ts src/test/comments.test.ts && git commit -m "feat: add Comment type and parseComments to task parser"
```

---

## Task 2: Add `appendComment` to serializer

**Files:**
- Modify: `src/markdown/serializer.ts`
- Modify: `src/test/comments.test.ts` (add more tests)

- [ ] **Step 1: Add failing tests for `appendComment`**

Append to `src/test/comments.test.ts`:

```typescript
import { appendComment } from "../markdown/serializer.ts";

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
		expect(result).toContain("Hello");
		expect(result).not.toMatch(/\|\s+Hello\s+\|/);
	});

	it("produces output parseable by parseComments (round-trip)", () => {
		const updated = appendComment(BASE_CONTENT, "Roman", "Round-trip check");
		const task = parseTask(updated);
		expect(task.comments).toHaveLength(1);
		expect(task.comments?.[0]?.author).toBe("Roman");
		expect(task.comments?.[0]?.text).toBe("Round-trip check");
	});
});
```

- [ ] **Step 2: Run test to confirm it fails**

```bash
cd /Users/romanbogatov/Backlog.md && bun test src/test/comments.test.ts
```

Expected: FAIL — `appendComment` is not exported from serializer.

- [ ] **Step 3: Implement `appendComment` in serializer**

Add at the end of `src/markdown/serializer.ts`:

```typescript
export function appendComment(content: string, author: string, text: string): string {
	const useCRLF = /\r\n/.test(content);
	const src = content.replace(/\r\n/g, "\n");
	const timestamp = new Date().toISOString().slice(0, 16).replace("T", " ");
	const block = `\n### ${timestamp} | ${author}\n\n${text.trim()}\n`;
	const hasCommentsSection = /^## Comments\s*$/m.test(src);
	const out = hasCommentsSection
		? `${src.trimEnd()}${block}`
		: `${src.trimEnd()}\n\n## Comments${block}`;
	return useCRLF ? out.replace(/\n/g, "\r\n") : out;
}
```

- [ ] **Step 4: Run test to confirm it passes**

```bash
cd /Users/romanbogatov/Backlog.md && bun test src/test/comments.test.ts
```

Expected: all tests PASS.

- [ ] **Step 5: Run full test suite to check for regressions**

```bash
cd /Users/romanbogatov/Backlog.md && bun test --timeout 30000 2>&1 | tail -20
```

Expected: same pass/fail counts as before.

- [ ] **Step 6: Commit**

```bash
cd /Users/romanbogatov/Backlog.md && git add src/markdown/serializer.ts src/test/comments.test.ts && git commit -m "feat: add appendComment to serializer"
```

---

## Task 3: Add `task_comment` MCP tool + enhance `task_view` output

**Files:**
- Modify: `src/mcp/tools/tasks/schemas.ts`
- Modify: `src/mcp/tools/tasks/handlers.ts`
- Modify: `src/mcp/tools/tasks/index.ts`
- Modify: `src/formatters/task-plain-text.ts`
- Create: `src/test/mcp-task-comment.test.ts`

- [ ] **Step 1: Write failing MCP integration test**

Create `src/test/mcp-task-comment.test.ts`:

```typescript
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { $ } from "bun";
import { McpServer } from "../mcp/server.ts";
import { registerTaskTools } from "../mcp/tools/tasks/index.ts";
import { createUniqueTestDir, initializeTestProject, safeCleanup } from "./test-utils.ts";

const getText = (content: unknown[] | undefined, index = 0): string => {
	const item = content?.[index] as { text?: string } | undefined;
	return item?.text ?? "";
};

let TEST_DIR: string;
let mcpServer: McpServer;

describe("MCP task_comment tool", () => {
	beforeEach(async () => {
		TEST_DIR = createUniqueTestDir("mcp-task-comment");
		mcpServer = new McpServer(TEST_DIR, "Test instructions");
		await mcpServer.filesystem.ensureBacklogStructure();
		await $`git init -b main`.cwd(TEST_DIR).quiet();
		await $`git config user.name "Test User"`.cwd(TEST_DIR).quiet();
		await $`git config user.email test@example.com`.cwd(TEST_DIR).quiet();
		await initializeTestProject(mcpServer, "Test Project");
		const config = await mcpServer.filesystem.loadConfig();
		registerTaskTools(mcpServer, config!);
	});

	afterEach(async () => {
		try {
			await mcpServer.stop();
		} catch {
			// ignore
		}
		await safeCleanup(TEST_DIR);
	});

	it("adds a comment to a task and shows it in the response", async () => {
		await mcpServer.testInterface.callTool({
			params: { name: "task_create", arguments: { title: "Task to comment on" } },
		});

		const result = await mcpServer.testInterface.callTool({
			params: {
				name: "task_comment",
				arguments: { id: "TASK-1", text: "This is my comment", author: "Roman" },
			},
		});

		const text = getText(result.content);
		expect(text).toContain("Comment added to task TASK-1.");
		expect(text).toContain("Roman:");
		expect(text).toContain("This is my comment");
	});

	it("defaults author to Claude when omitted", async () => {
		await mcpServer.testInterface.callTool({
			params: { name: "task_create", arguments: { title: "Task for Claude comment" } },
		});

		const result = await mcpServer.testInterface.callTool({
			params: {
				name: "task_comment",
				arguments: { id: "TASK-1", text: "Automated observation" },
			},
		});

		const text = getText(result.content);
		expect(text).toContain("Claude:");
		expect(text).toContain("Automated observation");
	});

	it("accumulates multiple comments in order", async () => {
		await mcpServer.testInterface.callTool({
			params: { name: "task_create", arguments: { title: "Multi-comment task" } },
		});
		await mcpServer.testInterface.callTool({
			params: { name: "task_comment", arguments: { id: "TASK-1", text: "First", author: "Roman" } },
		});
		const result = await mcpServer.testInterface.callTool({
			params: { name: "task_comment", arguments: { id: "TASK-1", text: "Second", author: "Claude" } },
		});

		const text = getText(result.content);
		expect(text).toContain("Roman:");
		expect(text).toContain("First");
		expect(text).toContain("Claude:");
		expect(text).toContain("Second");
	});

	it("task_view shows comments added by task_comment", async () => {
		await mcpServer.testInterface.callTool({
			params: { name: "task_create", arguments: { title: "View comments test" } },
		});
		await mcpServer.testInterface.callTool({
			params: { name: "task_comment", arguments: { id: "TASK-1", text: "Visible comment", author: "Roman" } },
		});

		const result = await mcpServer.testInterface.callTool({
			params: { name: "task_view", arguments: { id: "TASK-1" } },
		});

		const text = getText(result.content);
		expect(text).toContain("Comments:");
		expect(text).toContain("Roman:");
		expect(text).toContain("Visible comment");
	});
});
```

- [ ] **Step 2: Run test to confirm it fails**

```bash
cd /Users/romanbogatov/Backlog.md && bun test src/test/mcp-task-comment.test.ts
```

Expected: FAIL — `task_comment` tool is not registered.

- [ ] **Step 3: Add `taskCommentSchema` to schemas**

Add to `src/mcp/tools/tasks/schemas.ts`:

```typescript
export const taskCommentSchema: JsonSchema = {
	type: "object",
	properties: {
		id: {
			type: "string",
			minLength: 1,
			maxLength: 50,
			description: "The task ID to comment on",
		},
		text: {
			type: "string",
			minLength: 1,
			maxLength: 10000,
			description: "The comment text",
		},
		author: {
			type: "string",
			maxLength: 100,
			description: "The comment author. Defaults to 'Claude' if omitted.",
		},
	},
	required: ["id", "text"],
	additionalProperties: false,
};
```

- [ ] **Step 4: Add `commentTask` to handlers**

Add this import at the top of `src/mcp/tools/tasks/handlers.ts` (after existing imports):

```typescript
import { appendComment } from "../../../markdown/serializer.ts";
```

Add this type after `TaskListArgs`:

```typescript
export type TaskCommentArgs = {
	id: string;
	text: string;
	author?: string;
};
```

Add this method to the `TaskHandlers` class (after `viewTask`):

```typescript
	async commentTask(args: TaskCommentArgs): Promise<CallToolResult> {
		const task = await this.loadTaskOrThrow(args.id);
		if (!task.filePath) {
			throw new BacklogToolError(`Task has no file path: ${args.id}`, "OPERATION_FAILED");
		}
		const content = await Bun.file(task.filePath).text();
		const author = args.author ?? "Claude";
		const updated = appendComment(content, author, args.text);
		await Bun.write(task.filePath, updated);
		const refreshed = await this.loadTaskOrThrow(args.id);
		return await formatTaskCallResult(refreshed, [`Comment added to task ${args.id}.`]);
	}
```

- [ ] **Step 5: Register `task_comment` tool in index**

In `src/mcp/tools/tasks/index.ts`, add `taskCommentSchema` to the schema import:

```typescript
import { taskArchiveSchema, taskCommentSchema, taskCompleteSchema, taskListSchema, taskSearchSchema, taskViewSchema } from "./schemas.ts";
```

Add `TaskCommentArgs` to the handler type import:

```typescript
import type { TaskCommentArgs, TaskCreateArgs, TaskEditRequest, TaskListArgs, TaskSearchArgs } from "./handlers.ts";
```

Register the tool (add before `server.addTool(createTaskTool)`):

```typescript
	const commentTaskTool: McpToolHandler = createSimpleValidatedTool(
		{
			name: "task_comment",
			description:
				"Add a comment to a Backlog.md task. Comments are stored in the task's markdown file and visible to both humans and Claude.",
			inputSchema: taskCommentSchema,
			annotations: { title: "Comment on Task", destructiveHint: false },
		},
		taskCommentSchema,
		async (input) => handlers.commentTask(input as TaskCommentArgs),
	);
```

Add to the registration calls:

```typescript
	server.addTool(commentTaskTool);
```

Also add to the exports at the bottom:

```typescript
export { taskArchiveSchema, taskCommentSchema, taskCompleteSchema, taskListSchema, taskSearchSchema, taskViewSchema } from "./schemas.ts";
```

- [ ] **Step 6: Add comments to the plain-text formatter**

In `src/formatters/task-plain-text.ts`, add after the `finalSummary` block (before `return lines.join("\n")`):

```typescript
	if (task.comments?.length) {
		lines.push("Comments:");
		lines.push("-".repeat(50));
		for (const comment of task.comments) {
			lines.push(`[${comment.timestamp}] ${comment.author}:`);
			lines.push(comment.text);
			lines.push("");
		}
	}
```

- [ ] **Step 7: Run MCP test to confirm it passes**

```bash
cd /Users/romanbogatov/Backlog.md && bun test src/test/mcp-task-comment.test.ts
```

Expected: all 4 tests PASS.

- [ ] **Step 8: Type-check**

```bash
cd /Users/romanbogatov/Backlog.md && bunx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 9: Run full test suite for regressions**

```bash
cd /Users/romanbogatov/Backlog.md && bun test --timeout 30000 2>&1 | tail -20
```

Expected: same pass/fail pattern as before (no new failures).

- [ ] **Step 10: Commit**

```bash
cd /Users/romanbogatov/Backlog.md && git add src/mcp/tools/tasks/schemas.ts src/mcp/tools/tasks/handlers.ts src/mcp/tools/tasks/index.ts src/formatters/task-plain-text.ts src/test/mcp-task-comment.test.ts && git commit -m "feat: add task_comment MCP tool and surface comments in task_view"
```

---

## Task 4: Add server routes — `GET /api/file` and `POST /api/tasks/:id/comments`

**Files:**
- Modify: `src/server/index.ts`
- Create: `src/test/server-file-endpoint.test.ts`
- Create: `src/test/server-comments-endpoint.test.ts`

- [ ] **Step 1: Write failing tests for `GET /api/file`**

Create `src/test/server-file-endpoint.test.ts`:

```typescript
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { FileSystem } from "../file-system/operations.ts";
import { BacklogServer } from "../server/index.ts";
import { createUniqueTestDir, retry, safeCleanup } from "./test-utils.ts";

let TEST_DIR: string;
let server: BacklogServer | null = null;
let serverPort = 0;

describe("BacklogServer GET /api/file", () => {
	beforeEach(async () => {
		TEST_DIR = createUniqueTestDir("server-file");
		const filesystem = new FileSystem(TEST_DIR);
		await filesystem.ensureBacklogStructure();
		await filesystem.saveConfig({
			projectName: "File Endpoint Test",
			statuses: ["To Do"],
			labels: [],
			dateFormat: "YYYY-MM-DD",
			remoteOperations: false,
		});
		server = new BacklogServer(TEST_DIR);
		await server.start(0, false);
		serverPort = server.getPort() ?? 0;
		await retry(async () => {
			const res = await fetch(`http://127.0.0.1:${serverPort}/api/status`);
			if (!res.ok) throw new Error("not ready");
		});
	});

	afterEach(async () => {
		if (server) {
			await server.stop();
			server = null;
		}
		await safeCleanup(TEST_DIR);
	});

	it("serves a markdown file within the project root", async () => {
		await writeFile(join(TEST_DIR, "README.md"), "# Hello World");
		const res = await fetch(`http://127.0.0.1:${serverPort}/api/file?path=README.md`);
		expect(res.status).toBe(200);
		const data = await res.json() as { content: string; ext: string };
		expect(data.content).toBe("# Hello World");
		expect(data.ext).toBe(".md");
	});

	it("serves a TypeScript file within a subdirectory", async () => {
		await mkdir(join(TEST_DIR, "src"), { recursive: true });
		await writeFile(join(TEST_DIR, "src", "main.ts"), "const x = 1;");
		const res = await fetch(`http://127.0.0.1:${serverPort}/api/file?path=src/main.ts`);
		expect(res.status).toBe(200);
		const data = await res.json() as { content: string; ext: string };
		expect(data.content).toBe("const x = 1;");
		expect(data.ext).toBe(".ts");
	});

	it("returns 403 for path traversal attempts", async () => {
		const res = await fetch(`http://127.0.0.1:${serverPort}/api/file?path=../../../etc/passwd`);
		expect(res.status).toBe(403);
	});

	it("returns 404 for a non-existent file", async () => {
		const res = await fetch(`http://127.0.0.1:${serverPort}/api/file?path=no-such-file.md`);
		expect(res.status).toBe(404);
	});

	it("returns 400 when the path parameter is missing", async () => {
		const res = await fetch(`http://127.0.0.1:${serverPort}/api/file`);
		expect(res.status).toBe(400);
	});
});
```

- [ ] **Step 2: Write failing tests for `POST /api/tasks/:id/comments`**

Create `src/test/server-comments-endpoint.test.ts`:

```typescript
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { $ } from "bun";
import { FileSystem } from "../file-system/operations.ts";
import { BacklogServer } from "../server/index.ts";
import type { Comment } from "../types/index.ts";
import { createUniqueTestDir, retry, safeCleanup } from "./test-utils.ts";

let TEST_DIR: string;
let server: BacklogServer | null = null;
let serverPort = 0;

describe("BacklogServer POST /api/tasks/:id/comments", () => {
	beforeEach(async () => {
		TEST_DIR = createUniqueTestDir("server-comments");
		const filesystem = new FileSystem(TEST_DIR);
		await filesystem.ensureBacklogStructure();
		await filesystem.saveConfig({
			projectName: "Comments Endpoint Test",
			statuses: ["To Do"],
			labels: [],
			dateFormat: "YYYY-MM-DD",
			remoteOperations: false,
		});
		await $`git init -b main`.cwd(TEST_DIR).quiet();
		await $`git config user.name "Test User"`.cwd(TEST_DIR).quiet();
		await $`git config user.email test@example.com`.cwd(TEST_DIR).quiet();
		server = new BacklogServer(TEST_DIR);
		await server.start(0, false);
		serverPort = server.getPort() ?? 0;
		await retry(async () => {
			const res = await fetch(`http://127.0.0.1:${serverPort}/api/tasks`);
			if (!res.ok) throw new Error("not ready");
		});
		// Create a task to comment on
		await fetch(`http://127.0.0.1:${serverPort}/api/tasks`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ title: "Task for commenting" }),
		});
	});

	afterEach(async () => {
		if (server) {
			await server.stop();
			server = null;
		}
		await safeCleanup(TEST_DIR);
	});

	it("adds a comment and returns the updated comments array", async () => {
		const res = await fetch(`http://127.0.0.1:${serverPort}/api/tasks/TASK-1/comments`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ text: "Hello from web UI", author: "Roman" }),
		});
		expect(res.status).toBe(200);
		const data = await res.json() as { comments: Comment[] };
		expect(data.comments).toHaveLength(1);
		expect(data.comments[0]?.author).toBe("Roman");
		expect(data.comments[0]?.text).toBe("Hello from web UI");
	});

	it("returns 400 when text is missing", async () => {
		const res = await fetch(`http://127.0.0.1:${serverPort}/api/tasks/TASK-1/comments`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ author: "Roman" }),
		});
		expect(res.status).toBe(400);
	});

	it("returns 404 for a non-existent task", async () => {
		const res = await fetch(`http://127.0.0.1:${serverPort}/api/tasks/TASK-999/comments`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ text: "Ghost comment", author: "Roman" }),
		});
		expect(res.status).toBe(404);
	});

	it("defaults author to User when author is omitted", async () => {
		const res = await fetch(`http://127.0.0.1:${serverPort}/api/tasks/TASK-1/comments`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ text: "Anonymous comment" }),
		});
		expect(res.status).toBe(200);
		const data = await res.json() as { comments: Comment[] };
		expect(data.comments[0]?.author).toBe("User");
	});
});
```

- [ ] **Step 3: Run tests to confirm they fail**

```bash
cd /Users/romanbogatov/Backlog.md && bun test src/test/server-file-endpoint.test.ts src/test/server-comments-endpoint.test.ts
```

Expected: FAIL — routes don't exist yet.

- [ ] **Step 4: Update imports in `src/server/index.ts`**

Change the existing path import on line 1 from:

```typescript
import { dirname, join } from "node:path";
```

To:

```typescript
import { dirname, extname, join, resolve, sep } from "node:path";
```

Add this import after the existing imports (near line 20):

```typescript
import { appendComment } from "../markdown/serializer.ts";
```

- [ ] **Step 5: Add `handleGetFile` private method to `BacklogServer` class**

Add this method inside the `BacklogServer` class (place it alongside the other `handle*` methods, e.g. after `handleGetTask`):

```typescript
	private async handleGetFile(req: Request): Promise<Response> {
		try {
			const url = new URL(req.url);
			const relativePath = url.searchParams.get("path");
			if (!relativePath) {
				return Response.json({ error: "Missing path parameter" }, { status: 400 });
			}
			const projectRoot = this.core.filesystem.rootDir;
			const resolved = resolve(projectRoot, relativePath);
			if (!resolved.startsWith(projectRoot + sep) && resolved !== projectRoot) {
				return Response.json({ error: "Path outside project root" }, { status: 403 });
			}
			const file = Bun.file(resolved);
			if (!(await file.exists())) {
				return Response.json({ error: "File not found" }, { status: 404 });
			}
			const content = await file.text();
			const ext = extname(resolved).toLowerCase();
			return Response.json({ content, ext });
		} catch {
			return Response.json({ error: "Internal server error" }, { status: 500 });
		}
	}
```

- [ ] **Step 6: Add `handleAddTaskComment` private method**

Add this method in the same area:

```typescript
	private async handleAddTaskComment(req: Request, taskId: string): Promise<Response> {
		try {
			const body = await req.json() as { text?: unknown; author?: unknown };
			const text = typeof body.text === "string" ? body.text.trim() : "";
			if (!text) {
				return Response.json({ error: "text is required" }, { status: 400 });
			}
			const author =
				typeof body.author === "string" && body.author.trim() ? body.author.trim() : "User";
			const task = await this.core.filesystem.loadTask(taskId);
			if (!task?.filePath) {
				return Response.json({ error: "Task not found" }, { status: 404 });
			}
			const content = await Bun.file(task.filePath).text();
			const updated = appendComment(content, author, text);
			await Bun.write(task.filePath, updated);
			const refreshed = await this.core.filesystem.loadTask(taskId);
			return Response.json({ comments: refreshed?.comments ?? [] });
		} catch {
			return Response.json({ error: "Internal server error" }, { status: 500 });
		}
	}
```

- [ ] **Step 7: Register the routes in the `routes` object**

Inside the `routes` object in the `serveOptions` (around line 303, after the existing `/api/tasks/:id/complete` entry), add:

```typescript
						"/api/file": {
							GET: async (req: Request) => await this.handleGetFile(req),
						},
						"/api/tasks/:id/comments": {
							POST: async (req: Request & { params: { id: string } }) =>
								await this.handleAddTaskComment(req, req.params.id),
						},
```

- [ ] **Step 8: Run the server endpoint tests**

```bash
cd /Users/romanbogatov/Backlog.md && bun test src/test/server-file-endpoint.test.ts src/test/server-comments-endpoint.test.ts
```

Expected: all tests PASS.

- [ ] **Step 9: Type-check + regression check**

```bash
cd /Users/romanbogatov/Backlog.md && bunx tsc --noEmit && bun test --timeout 30000 2>&1 | tail -20
```

Expected: no type errors; no new test failures.

- [ ] **Step 10: Commit**

```bash
cd /Users/romanbogatov/Backlog.md && git add src/server/index.ts src/test/server-file-endpoint.test.ts src/test/server-comments-endpoint.test.ts && git commit -m "feat: add GET /api/file and POST /api/tasks/:id/comments server routes"
```

---

## Task 5: Create `FileViewerModal` web component

**Files:**
- Create: `src/web/components/FileViewerModal.tsx`
- Create: `src/test/web-file-viewer-modal.test.tsx`

- [ ] **Step 1: Write the failing SSR render test**

Create `src/test/web-file-viewer-modal.test.tsx`:

```typescript
import { describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { renderToString } from "react-dom/server";
import { ThemeProvider } from "../web/contexts/ThemeContext";
import { FileViewerModal } from "../web/components/FileViewerModal";

const setupDom = () => {
	const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
	globalThis.window = dom.window as unknown as Window & typeof globalThis;
	globalThis.document = dom.window.document as Document;
	globalThis.navigator = dom.window.navigator as Navigator;
	globalThis.localStorage = dom.window.localStorage;
	if (!window.matchMedia) {
		window.matchMedia = () =>
			({
				matches: false,
				media: "",
				onchange: null,
				addListener: () => {},
				removeListener: () => {},
				addEventListener: () => {},
				removeEventListener: () => {},
				dispatchEvent: () => false,
			}) as MediaQueryList;
	}
};

describe("FileViewerModal", () => {
	it("renders loading state when open", () => {
		setupDom();
		const html = renderToString(
			<ThemeProvider>
				<FileViewerModal path="src/main.ts" isOpen={true} onClose={() => {}} />
			</ThemeProvider>,
		);
		expect(html).toContain("Loading");
	});

	it("renders nothing when closed", () => {
		setupDom();
		const html = renderToString(
			<ThemeProvider>
				<FileViewerModal path="src/main.ts" isOpen={false} onClose={() => {}} />
			</ThemeProvider>,
		);
		expect(html).not.toContain("Loading");
		expect(html).not.toContain("src/main.ts");
	});

	it("renders the file path in the modal title when open", () => {
		setupDom();
		const html = renderToString(
			<ThemeProvider>
				<FileViewerModal path="docs/README.md" isOpen={true} onClose={() => {}} />
			</ThemeProvider>,
		);
		expect(html).toContain("docs/README.md");
	});
});
```

- [ ] **Step 2: Run test to confirm it fails**

```bash
cd /Users/romanbogatov/Backlog.md && bun test src/test/web-file-viewer-modal.test.tsx
```

Expected: FAIL — `FileViewerModal` module not found.

- [ ] **Step 3: Create `FileViewerModal.tsx`**

Create `src/web/components/FileViewerModal.tsx`:

```typescript
import React, { useEffect, useState } from "react";
import MDEditor from "@uiw/react-md-editor";
import Modal from "./Modal";

interface Props {
	path: string;
	isOpen: boolean;
	onClose: () => void;
}

const LANG_MAP: Record<string, string> = {
	".ts": "typescript",
	".tsx": "typescript",
	".js": "javascript",
	".jsx": "javascript",
	".py": "python",
	".go": "go",
	".rs": "rust",
	".json": "json",
	".yaml": "yaml",
	".yml": "yaml",
	".sh": "bash",
	".css": "css",
	".html": "html",
};

export const FileViewerModal: React.FC<Props> = ({ path, isOpen, onClose }) => {
	const [content, setContent] = useState<string | null>(null);
	const [ext, setExt] = useState<string>("");
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!isOpen || !path) return;
		setContent(null);
		setError(null);
		fetch(`/api/file?path=${encodeURIComponent(path)}`)
			.then((r) => r.json() as Promise<{ content?: string; ext?: string; error?: string }>)
			.then((data) => {
				if (data.error) {
					setError(data.error);
				} else {
					setContent(data.content ?? "");
					setExt(data.ext ?? "");
				}
			})
			.catch(() => setError("Failed to load file"));
	}, [isOpen, path]);

	const isMd = ext === ".md" || ext === ".mdx";
	const source = isMd
		? (content ?? "")
		: `\`\`\`${LANG_MAP[ext] ?? ""}\n${content ?? ""}\n\`\`\``;

	return (
		<Modal isOpen={isOpen} onClose={onClose} title={path} maxWidthClass="max-w-4xl">
			<div className="overflow-auto max-h-[70vh] p-4">
				{error && <p className="text-sm text-red-500">{error}</p>}
				{!error && content === null && (
					<p className="text-sm text-gray-400 dark:text-gray-500">Loading…</p>
				)}
				{!error && content !== null && <MDEditor.Markdown source={source} />}
			</div>
		</Modal>
	);
};
```

- [ ] **Step 4: Run test to confirm it passes**

```bash
cd /Users/romanbogatov/Backlog.md && bun test src/test/web-file-viewer-modal.test.tsx
```

Expected: all 3 tests PASS.

- [ ] **Step 5: Type-check**

```bash
cd /Users/romanbogatov/Backlog.md && bunx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 6: Commit**

```bash
cd /Users/romanbogatov/Backlog.md && git add src/web/components/FileViewerModal.tsx src/test/web-file-viewer-modal.test.tsx && git commit -m "feat: add FileViewerModal component for local reference viewing"
```

---

## Task 6: Create `CommentsSection` web component

**Files:**
- Create: `src/web/components/CommentsSection.tsx`
- Create: `src/test/web-comments-section.test.tsx`

- [ ] **Step 1: Write the failing SSR render test**

Create `src/test/web-comments-section.test.tsx`:

```typescript
import { describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { renderToString } from "react-dom/server";
import { ThemeProvider } from "../web/contexts/ThemeContext";
import { CommentsSection } from "../web/components/CommentsSection";
import type { Comment } from "../types/index.ts";

const setupDom = () => {
	const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
	globalThis.window = dom.window as unknown as Window & typeof globalThis;
	globalThis.document = dom.window.document as Document;
	globalThis.navigator = dom.window.navigator as Navigator;
	globalThis.localStorage = dom.window.localStorage;
	if (!window.matchMedia) {
		window.matchMedia = () =>
			({
				matches: false,
				media: "",
				onchange: null,
				addListener: () => {},
				removeListener: () => {},
				addEventListener: () => {},
				removeEventListener: () => {},
				dispatchEvent: () => false,
			}) as MediaQueryList;
	}
};

const SAMPLE_COMMENTS: Comment[] = [
	{ author: "Roman", timestamp: "2025-05-23 14:30", text: "First comment here" },
	{ author: "Claude", timestamp: "2025-05-23 14:45", text: "Second comment here" },
];

describe("CommentsSection", () => {
	it("renders all comments with author and text", () => {
		setupDom();
		const html = renderToString(
			<ThemeProvider>
				<CommentsSection taskId="TASK-1" comments={SAMPLE_COMMENTS} onCommentAdded={() => {}} />
			</ThemeProvider>,
		);
		expect(html).toContain("Roman");
		expect(html).toContain("First comment here");
		expect(html).toContain("Claude");
		expect(html).toContain("Second comment here");
	});

	it("shows empty state when there are no comments", () => {
		setupDom();
		const html = renderToString(
			<ThemeProvider>
				<CommentsSection taskId="TASK-1" comments={[]} onCommentAdded={() => {}} />
			</ThemeProvider>,
		);
		expect(html).toContain("No comments yet");
	});

	it("hides the comment form when readOnly is true", () => {
		setupDom();
		const html = renderToString(
			<ThemeProvider>
				<CommentsSection taskId="TASK-1" comments={[]} onCommentAdded={() => {}} readOnly={true} />
			</ThemeProvider>,
		);
		expect(html).not.toContain("Add a comment");
	});

	it("shows the comment form when readOnly is false", () => {
		setupDom();
		const html = renderToString(
			<ThemeProvider>
				<CommentsSection taskId="TASK-1" comments={[]} onCommentAdded={() => {}} readOnly={false} />
			</ThemeProvider>,
		);
		expect(html).toContain("Add a comment");
	});
});
```

- [ ] **Step 2: Run test to confirm it fails**

```bash
cd /Users/romanbogatov/Backlog.md && bun test src/test/web-comments-section.test.tsx
```

Expected: FAIL — `CommentsSection` module not found.

- [ ] **Step 3: Create `CommentsSection.tsx`**

Create `src/web/components/CommentsSection.tsx`:

```typescript
import React, { useState } from "react";
import type { Comment } from "../../types/index.ts";

interface Props {
	taskId: string;
	comments: Comment[];
	onCommentAdded: (comment: Comment) => void;
	authorName?: string;
	readOnly?: boolean;
}

export const CommentsSection: React.FC<Props> = ({
	taskId,
	comments,
	onCommentAdded,
	authorName = "User",
	readOnly = false,
}) => {
	const [text, setText] = useState("");
	const [submitting, setSubmitting] = useState(false);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		const trimmed = text.trim();
		if (!trimmed || submitting) return;
		setSubmitting(true);
		try {
			const res = await fetch(`/api/tasks/${taskId}/comments`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ text: trimmed, author: authorName }),
			});
			if (res.ok) {
				const data = (await res.json()) as { comments: Comment[] };
				const last = data.comments[data.comments.length - 1];
				if (last) onCommentAdded(last);
				setText("");
			}
		} finally {
			setSubmitting(false);
		}
	};

	return (
		<div className="space-y-3">
			{comments.length === 0 && (
				<p className="text-sm text-gray-500 dark:text-gray-400">No comments yet</p>
			)}
			{comments.map((c, i) => (
				<div
					key={i}
					className="border border-gray-200 dark:border-gray-700 rounded-lg p-3 space-y-1"
				>
					<div className="flex items-center gap-2">
						<span className="text-xs font-semibold text-gray-700 dark:text-gray-300">{c.author}</span>
						<span className="text-xs text-gray-400 dark:text-gray-500">{c.timestamp}</span>
					</div>
					<p className="text-sm text-gray-800 dark:text-gray-200 whitespace-pre-wrap">{c.text}</p>
				</div>
			))}
			{!readOnly && (
				<form onSubmit={(e) => void handleSubmit(e)} className="space-y-2">
					<textarea
						value={text}
						onChange={(e) => setText(e.target.value)}
						placeholder="Add a comment…"
						rows={3}
						className="w-full text-sm px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
					/>
					<button
						type="submit"
						disabled={!text.trim() || submitting}
						className="px-4 py-2 text-sm font-medium bg-blue-500 text-white rounded-md hover:bg-blue-600 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
					>
						{submitting ? "Posting…" : "Post Comment"}
					</button>
				</form>
			)}
		</div>
	);
};
```

- [ ] **Step 4: Run test to confirm it passes**

```bash
cd /Users/romanbogatov/Backlog.md && bun test src/test/web-comments-section.test.tsx
```

Expected: all 4 tests PASS.

- [ ] **Step 5: Type-check**

```bash
cd /Users/romanbogatov/Backlog.md && bunx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 6: Commit**

```bash
cd /Users/romanbogatov/Backlog.md && git add src/web/components/CommentsSection.tsx src/test/web-comments-section.test.tsx && git commit -m "feat: add CommentsSection component for task comments"
```

---

## Task 7: Wire both components into `TaskDetailsModal`

**Files:**
- Modify: `src/web/components/TaskDetailsModal.tsx`
- Create: `src/test/web-task-details-modal-comments.test.tsx`

- [ ] **Step 1: Write the failing SSR render test**

Create `src/test/web-task-details-modal-comments.test.tsx`:

```typescript
import { describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { renderToString } from "react-dom/server";
import type { Task } from "../types/index.ts";
import { ThemeProvider } from "../web/contexts/ThemeContext";
import { TaskDetailsModal } from "../web/components/TaskDetailsModal";

const setupDom = () => {
	const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
	globalThis.window = dom.window as unknown as Window & typeof globalThis;
	globalThis.document = dom.window.document as Document;
	globalThis.navigator = dom.window.navigator as Navigator;
	globalThis.localStorage = dom.window.localStorage;
	if (!window.matchMedia) {
		window.matchMedia = () =>
			({
				matches: false,
				media: "",
				onchange: null,
				addListener: () => {},
				removeListener: () => {},
				addEventListener: () => {},
				removeEventListener: () => {},
				dispatchEvent: () => false,
			}) as MediaQueryList;
	}
};

const BASE_TASK: Task = {
	id: "TASK-1",
	title: "Test Task",
	status: "To Do",
	assignee: [],
	createdDate: "2025-01-01",
	labels: [],
	dependencies: [],
};

describe("TaskDetailsModal — comments + file viewer integration", () => {
	it("renders the Comments section with existing comments", () => {
		setupDom();
		const task: Task = {
			...BASE_TASK,
			comments: [{ author: "Roman", timestamp: "2025-05-23 14:30", text: "This is a comment" }],
		};
		const html = renderToString(
			<ThemeProvider>
				<TaskDetailsModal task={task} isOpen={true} onClose={() => {}} />
			</ThemeProvider>,
		);
		expect(html).toContain("Comments");
		expect(html).toContain("Roman");
		expect(html).toContain("This is a comment");
	});

	it("renders Comments section with empty state when no comments", () => {
		setupDom();
		const html = renderToString(
			<ThemeProvider>
				<TaskDetailsModal task={BASE_TASK} isOpen={true} onClose={() => {}} />
			</ThemeProvider>,
		);
		expect(html).toContain("Comments");
		expect(html).toContain("No comments yet");
	});

	it("renders a local-path reference as a button (not a code tag)", () => {
		setupDom();
		const task: Task = { ...BASE_TASK, references: ["src/core/backlog.ts"] };
		const html = renderToString(
			<ThemeProvider>
				<TaskDetailsModal task={task} isOpen={true} onClose={() => {}} />
			</ThemeProvider>,
		);
		expect(html).toContain("src/core/backlog.ts");
		// Confirm it's inside a button, not a bare <code> tag
		expect(html).toMatch(/button[^>]*>[\s\S]*?src\/core\/backlog\.ts/);
	});

	it("still renders HTTP URLs as anchor links", () => {
		setupDom();
		const task: Task = { ...BASE_TASK, references: ["https://example.com"] };
		const html = renderToString(
			<ThemeProvider>
				<TaskDetailsModal task={task} isOpen={true} onClose={() => {}} />
			</ThemeProvider>,
		);
		expect(html).toContain('href="https://example.com"');
	});
});
```

- [ ] **Step 2: Run test to confirm it fails**

```bash
cd /Users/romanbogatov/Backlog.md && bun test src/test/web-task-details-modal-comments.test.tsx
```

Expected: FAIL — Comments section and button refs don't exist yet.

- [ ] **Step 3: Add imports to `TaskDetailsModal.tsx`**

At the top of `src/web/components/TaskDetailsModal.tsx`, add to the import on line 2:

```typescript
import type { AcceptanceCriterion, Comment, Milestone, Task } from "../../types";
```

Add these component imports after the existing component imports (after line 11):

```typescript
import { FileViewerModal } from "./FileViewerModal";
import { CommentsSection } from "./CommentsSection";
```

- [ ] **Step 4: Add `viewerPath` and `comments` state**

After the existing `useState` declarations (after `const [references, setReferences] = ...` around line 227), add:

```typescript
  const [viewerPath, setViewerPath] = useState<string | null>(null);
  const [comments, setComments] = useState<Comment[]>(task?.comments ?? []);
```

- [ ] **Step 5: Reset new state when task changes**

Inside the `useEffect` block that resets state (around line 285–304), add after `setReferences(task?.references || []);` (line 298):

```typescript
    setComments(task?.comments ?? []);
```

- [ ] **Step 6: Change local-path reference rendering**

In `TaskDetailsModal.tsx`, find the existing non-URL ref rendering (around line 704–708):

```typescript
                        ) : (
                          <code className="text-sm font-mono text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded break-all">
                            {ref}
                          </code>
                        )}
```

Replace with:

```typescript
                        ) : (
                          <button
                            type="button"
                            onClick={() => setViewerPath(ref)}
                            className="text-sm font-mono text-blue-600 dark:text-blue-400 hover:underline bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded break-all text-left"
                          >
                            {ref}
                          </button>
                        )}
```

- [ ] **Step 7: Add `CommentsSection` after the References section**

After the closing `</div>` of the References section (around line 758, after `</div>` that closes the `{/* References */}` block), add:

```typescript
          {/* Comments */}
          <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
            <SectionHeader title="Comments" />
            <CommentsSection
              taskId={task?.id ?? ""}
              comments={comments}
              onCommentAdded={(c) => setComments((prev) => [...prev, c])}
              readOnly={isFromOtherBranch || !task}
            />
          </div>
```

- [ ] **Step 8: Wrap the return in a fragment and add `FileViewerModal`**

Find the `return (` line that starts the JSX. Change it from:

```typescript
  return (
    <Modal ...>
```

To:

```typescript
  return (
    <>
      <Modal
```

Find the matching `);` that closes the `return`, and change the end of the return block from:

```typescript
    </Modal>
  );
```

To:

```typescript
      </Modal>
      <FileViewerModal
        path={viewerPath ?? ""}
        isOpen={viewerPath !== null}
        onClose={() => setViewerPath(null)}
      />
    </>
  );
```

- [ ] **Step 9: Run the wiring test**

```bash
cd /Users/romanbogatov/Backlog.md && bun test src/test/web-task-details-modal-comments.test.tsx
```

Expected: all 4 tests PASS.

- [ ] **Step 10: Type-check**

```bash
cd /Users/romanbogatov/Backlog.md && bunx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 11: Run full test suite**

```bash
cd /Users/romanbogatov/Backlog.md && bun test --timeout 30000 2>&1 | tail -30
```

Expected: no new failures introduced.

- [ ] **Step 12: Commit**

```bash
cd /Users/romanbogatov/Backlog.md && git add src/web/components/TaskDetailsModal.tsx src/test/web-task-details-modal-comments.test.tsx && git commit -m "feat: wire FileViewerModal and CommentsSection into TaskDetailsModal"
```

---

## Spec Coverage Check

| Spec requirement | Covered by |
|---|---|
| Local-path references become clickable | Task 7, Step 6 |
| Clicking opens file viewer modal in web UI | Task 7, Steps 7–8 |
| `.md` files render as Markdown | Task 5, Step 3 (isMd branch) |
| Code files render with syntax highlighting | Task 5, Step 3 (fenced code block) |
| Path traversal protection on `GET /api/file` | Task 4, Step 5 |
| External URLs still open in new tab | Unchanged — existing behavior preserved |
| Comments stored as `## Comments` section | Task 1 (type), Task 2 (serializer) |
| `appendComment` is pure + round-trippable | Task 2 |
| MCP `task_comment` tool | Task 3 |
| MCP `task_view` includes comments in output | Task 3, Step 6 |
| Web UI CommentsSection renders + posts | Task 6 |
| CommentsSection wired into TaskDetailsModal | Task 7, Step 7 |
| `POST /api/tasks/:id/comments` server route | Task 4, Step 6 |
| Author defaults: "Claude" for MCP, "User" for web | Task 3 handler, Task 4 handler |
