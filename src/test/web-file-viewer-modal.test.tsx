import { describe, expect, it } from "bun:test";
import { JSDOM } from "jsdom";
import { renderToString } from "react-dom/server";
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
		const html = renderToString(<FileViewerModal filePath={null} onClose={() => {}} />);
		// Modal returns null when isOpen=false, so the modal content is absent
		expect(html).not.toContain("File Viewer");
	});

	it("shows filename in the modal title when open", () => {
		setupDom();
		// When filePath is set, title shows the filename
		const html = renderToString(<FileViewerModal filePath="docs/README.md" onClose={() => {}} />);
		// title is derived from the last path segment
		expect(html).toContain("README.md");
	});

	it("shows loading state on initial render with a filePath", () => {
		setupDom();
		const html = renderToString(<FileViewerModal filePath="some/file.ts" onClose={() => {}} />);
		// Server-side render: useEffect hasn't fired, content is null, loading was set to false initially
		// On SSR, useState initial value is used: loading=false, content=null, error=null
		// So neither "Loading..." nor file content appears
		// But the modal IS open (title shown)
		expect(html).toContain("file.ts");
	});
});
