import React, { useEffect, useState } from "react";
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
	const [submitError, setSubmitError] = useState<string | null>(null);

	useEffect(() => {
		setSubmitError(null);
	}, [taskId]);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		const trimmed = text.trim();
		if (!trimmed || submitting) return;
		setSubmitting(true);
		setSubmitError(null);
		try {
			const res = await fetch(`/api/tasks/${taskId}/comments`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ text: trimmed, author: authorName }),
			});
			if (res.ok) {
				const data = (await res.json()) as { comments?: Comment[] };
				const taskComments = data.comments ?? [];
				const last = taskComments[taskComments.length - 1];
				if (last) onCommentAdded(last);
				setText("");
			} else {
				setSubmitError("Failed to post comment. Please try again.");
			}
		} catch {
			setSubmitError("Network error. Please try again.");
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
					{submitError && (
						<p className="text-xs text-red-500 dark:text-red-400">{submitError}</p>
					)}
				</form>
			)}
		</div>
	);
};
