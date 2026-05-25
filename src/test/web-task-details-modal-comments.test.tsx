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
	it("renders the Comments section header with count badge when comments exist", () => {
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
		// Comments section header is always rendered (collapsed by default)
		expect(html).toContain("Comments");
		// Count badge visible in collapsed header
		expect(html).toContain(">1<");
	});

	it("renders Comments section header even with no comments", () => {
		setupDom();
		const html = renderToString(
			<ThemeProvider>
				<TaskDetailsModal task={BASE_TASK} isOpen={true} onClose={() => {}} />
			</ThemeProvider>,
		);
		// Section header always rendered; content hidden until expanded
		expect(html).toContain("Comments");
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
