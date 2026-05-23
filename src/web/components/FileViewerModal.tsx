import { useEffect, useState } from "react";
import MDEditor from "@uiw/react-md-editor";
import Modal from "./Modal";
import { useTheme } from "../contexts/ThemeContext";

interface Props {
	filePath: string | null; // null = closed
	onClose: () => void;
}

function getLanguageFromPath(filePath: string): string {
	const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
	const MAP: Record<string, string> = {
		ts: "typescript",
		tsx: "typescript",
		js: "javascript",
		jsx: "javascript",
		json: "json",
		py: "python",
		yaml: "yaml",
		yml: "yaml",
		sh: "bash",
		css: "css",
		html: "html",
		xml: "xml",
		sql: "sql",
	};
	return MAP[ext] ?? "text";
}

export default function FileViewerModal({ filePath, onClose }: Props) {
	const { theme } = useTheme();
	const [content, setContent] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!filePath) {
			setContent(null);
			setError(null);
			return;
		}
		setLoading(true);
		setError(null);
		setContent(null);
		fetch(`/api/file?path=${encodeURIComponent(filePath)}`)
			.then(async (res) => {
				if (!res.ok) {
					const body = await res.json().catch(() => ({}));
					throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
				}
				return res.text();
			})
			.then((text) => {
				setContent(text);
				setLoading(false);
			})
			.catch((err: unknown) => {
				setError(err instanceof Error ? err.message : "Failed to load file");
				setLoading(false);
			});
	}, [filePath]);

	const isMd = filePath?.toLowerCase().endsWith(".md") ?? false;
	const source =
		content === null
			? ""
			: isMd
				? content
				: `\`\`\`${getLanguageFromPath(filePath!)}
${content}
\`\`\``;

	const title = filePath ? filePath.split("/").pop() ?? filePath : "File Viewer";

	return (
		<Modal isOpen={!!filePath} onClose={onClose} title={title} maxWidthClass="max-w-5xl">
			{loading && (
				<div className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">Loading...</div>
			)}
			{error && (
				<div className="py-8 text-center text-sm text-red-500 dark:text-red-400">{error}</div>
			)}
			{!loading && !error && content !== null && (
				<div data-color-mode={theme} className="overflow-auto max-h-[75vh]">
					<MDEditor.Markdown source={source} />
				</div>
			)}
		</Modal>
	);
}
