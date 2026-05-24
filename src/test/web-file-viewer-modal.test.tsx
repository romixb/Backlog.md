import { describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { renderToString } from "react-dom/server";
import { ThemeProvider } from "../web/contexts/ThemeContext";
import FileViewerModal from "../web/components/FileViewerModal";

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
	it("renders nothing when filePath is null (modal closed)", () => {
		setupDom();
		const html = renderToString(
			<ThemeProvider>
				<FileViewerModal filePath={null} onClose={() => {}} />
			</ThemeProvider>,
		);
		expect(html).not.toContain("File Viewer");
	});

	it("shows filename in the modal title when open", () => {
		setupDom();
		const html = renderToString(
			<ThemeProvider>
				<FileViewerModal filePath="docs/README.md" onClose={() => {}} />
			</ThemeProvider>,
		);
		expect(html).toContain("README.md");
	});

	it("renders title when open with a non-markdown file path", () => {
		setupDom();
		const html = renderToString(
			<ThemeProvider>
				<FileViewerModal filePath="some/file.ts" onClose={() => {}} />
			</ThemeProvider>,
		);
		expect(html).toContain("file.ts");
	});
});
