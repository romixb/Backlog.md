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
