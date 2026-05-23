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
