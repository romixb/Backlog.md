# Design: Clickable References with File Viewer + Task Comments

**Date:** 2025-05-23  
**Status:** Approved

---

## Overview

Two independent features added to the forked Backlog.md repo:

1. **Clickable References** — local file paths in task references open a built-in file viewer (Markdown or syntax-highlighted code) inside the web UI.
2. **Task Comments** — a structured `## Comments` section in each task's markdown file, readable and writable by both the web UI and Claude via MCP. Enables async human↔AI collaboration on task content.

---

## Feature 1: Clickable References with File Viewer

### What already exists

- `Task.references: string[]` is present in the type, MCP schema, parser, serializer, and web UI.
- HTTP/HTTPS URLs already render as `<a>` links in `TaskDetailsModal.tsx`.
- Non-URL strings render as `<code>` blocks — not clickable.

### Reference classification

A shared utility classifies each reference string:

| Pattern | Behavior |
|---|---|
| Starts with `http://` or `https://` | Opens in new browser tab (existing) |
| Anything else | Treated as project-relative file path → opens inline viewer |

### Server: new route

```
GET /api/file?path=<project-relative-path>
```

- "Project root" = the directory containing `backlog.config.yml` (same root the web server already knows).
- Resolves the path against the project root directory.
- Rejects any path that escapes the project root (path traversal guard — `path.resolve` + `startsWith` check).
- Returns `{ content: string, mimeType: string }` for text files.
- Returns `400` for binary files or paths outside the project root.

### Web UI changes

**`TaskDetailsModal.tsx`** — local-path references render as a `<button>` instead of a `<code>` block.

**`FileViewerModal` (new component)** — modal that:
- Fetches `GET /api/file?path=...` on open.
- Uses `@uiw/react-markdown-preview` (already a project dependency) for all content.
- `.md` / `.mdx` files: passed directly to the renderer.
- All other text files: wrapped in a markdown code fence with the appropriate language tag (derived from file extension) before passing to the renderer — no new dependency needed.
- Shows a loading state while fetching; shows an error message if the file is not found or outside the project root.

### MCP impact

None. References are already read via `task_view` (rawContent) and written via `task_edit` (addReferences / removeReferences).

---

## Feature 2: Task Comments

### Storage format

Comments are stored as a `## Comments` section at the end of the task markdown body. The section is only created when the first comment is added.

```markdown
## Comments

### 2025-05-23 14:30 | Roman
I prefer approach 2 here — less coupling.

### 2025-05-23 14:45 | Claude
Noted. I've revised the plan accordingly.
```

- Delimiter: `### YYYY-MM-DD HH:MM | Author` heading.
- Comment body: everything between one delimiter and the next (or end of file).
- The format is readable in raw markdown and renders well in any Markdown viewer.

### Parser changes (`src/markdown/parser.ts`)

Extend the existing parser to detect the `## Comments` section and return:

```ts
comments: Array<{ author: string; timestamp: string; text: string }>
```

Added to the `Task` type as an optional field. Comments are parsed from `rawContent` — no frontmatter changes.

### Serializer helper (`src/markdown/serializer.ts`)

New function `appendComment(taskFilePath, author, text)`:

1. Reads the task file.
2. Appends a new `### <timestamp> | <author>\n<text>` block under `## Comments` (creates the section if absent).
3. Writes the file back.

This is a targeted append — it does not round-trip through the full task serializer to avoid clobbering unrelated in-flight edits.

### MCP: new tool `task_comment`

```
task_comment(id: string, text: string, author?: string)
```

- `author` defaults to `"Claude"` when omitted.
- Calls `appendComment` internally.
- Returns the updated task (including parsed comments array) on success.

**`task_view` enhancement:** response includes a parsed `comments` array in addition to `rawContent`, so Claude can read comment history without parsing raw markdown. This change is additive — existing consumers that ignore unknown fields are unaffected.

### Web UI changes

**`CommentsSection` (new component)** inside `TaskDetailsModal`:

- Renders `task.comments[]` as a chronological feed: author chip + timestamp + text.
- Textarea + submit button to post a new comment.
  - Author = first element of `defaultAssignee` array from project config, falling back to `"User"` if unset.
- Optimistic update on post (append to local state immediately).
- Persists via: `POST /api/tasks/:id/comments` → body `{ text: string, author: string }`.

**New server route:**

```
POST /api/tasks/:id/comments
Body: { text: string, author: string }
```

Calls `appendComment` and returns the updated comments array.

---

## Files to change / create

| File | Change |
|---|---|
| `src/types/index.ts` | Add `comments?: Comment[]` to `Task` |
| `src/markdown/parser.ts` | Parse `## Comments` section |
| `src/markdown/serializer.ts` | Add `appendComment()` helper |
| `src/mcp/tools/tasks/handlers.ts` | Add `commentTask()` handler |
| `src/mcp/tools/tasks/index.ts` | Register `task_comment` tool |
| `src/mcp/tools/tasks/schemas.ts` | Add `taskCommentSchema` |
| `src/server/` (web server routes) | Add `GET /api/file` and `POST /api/tasks/:id/comments` |
| `src/web/components/TaskDetailsModal.tsx` | Wire local refs to viewer; add CommentsSection |
| `src/web/components/FileViewerModal.tsx` | New component |
| `src/web/components/CommentsSection.tsx` | New component |

---

## Out of scope

- Editing or deleting individual comments (append-only for now).
- Threaded/nested replies.
- Comment search or filtering.
- Binary file viewing.
- File editing from within the viewer.
