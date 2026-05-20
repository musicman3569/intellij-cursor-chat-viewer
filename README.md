# IntelliJ Cursor Chat Viewer/Exporter

A small local web app that discovers Cursor IDE chat databases on disk,
lets you browse them in your browser, and exports them as Markdown.

This was built because IntelliJ Rider's ACP integration with Cursor doesn't
expose an "Export to Markdown" option for Cursor agent chats — but the chats
themselves are stored locally in SQLite databases under `~/.cursor/chats`.

## Quick start

Requires Node.js 20+.

```sh
npm install
npm start
```

This scans `%USERPROFILE%/.cursor/chats` (or `~/.cursor/chats` on macOS/Linux)
and opens the browser at <http://127.0.0.1:5173>.

### CLI options

```
cursor-chats [options]

  --root <path>   Chats directory to scan (default: ~/.cursor/chats)
  --port <n>      HTTP port (default: 5173)
  --no-open       Don't open the browser automatically
  -h, --help      Show help

Environment:
  CURSOR_CHATS_ROOT   Equivalent to --root
  PORT                Equivalent to --port
```

Examples:

```sh
npm start -- --root "D:\path\to\chats" --port 4000
npm start -- --no-open
```

## What it does

- **Browse:** Index page groups chats by workspace hash, with derived titles
  from the first user message, search/filter, and per-chat export.
- **View:** Per-chat page renders messages with their role, reasoning blocks,
  tool calls and tool results (collapsible), and syntax-highlighted code.
- **Export one:** `Export to Markdown` button on each chat downloads a clean
  `.md` file.
- **Export all:** `Export all (.zip)` in the top bar streams a zip of every
  chat as Markdown.

## How Cursor stores chats (what this tool reads)

Cursor places each agent chat at:

```text
<root>/<workspaceHash>/<agentUuid>/store.db
                                  store.db-shm
                                  store.db-wal
```

`store.db` is a SQLite database with two tables:

| Table   | Columns       | Notes                                                                       |
|---------|---------------|-----------------------------------------------------------------------------|
| `meta`  | `key, value`  | One row. `value` is hex-encoded UTF-8 JSON: `{agentId, latestRootBlobId, name, mode, createdAt}`. |
| `blobs` | `id, data`    | Content-addressed (sha256 hex). Two kinds of blobs.                         |

Blobs come in two flavors:

- **JSON blobs** — start with `{`. They are the actual messages
  (`{role: "system"|"user"|"assistant"|"tool", content: ...}`).
- **Binary blobs** — protobuf-like wire format. The blob whose id matches
  `meta.latestRootBlobId` is the root of the conversation; its bytes start
  with a repeating pattern `0x0a 0x20 <32-byte sha256>` — protobuf field 1
  (length-prefixed bytes), 34 bytes per entry. Walking that list in order
  gives the message blob ids in conversation order.

The renderer normalizes the four content part types it sees in JSON blobs:

- `text` — `{type: "text", text}`
- `reasoning` — `{type: "reasoning", text, ...}`
- `tool-call` — `{type: "tool-call", toolCallId, toolName, args}`
- `tool-result` — `{type: "tool-result", toolCallId, toolName, result}`

The DB is opened read-only; this tool never writes to your chats.

## Project layout

```
src/
  server.ts        Fastify entry, CLI args, browser auto-open
  config.ts        Resolves chats root, port, etc.
  discovery.ts     Walks the chats directory tree
  store.ts         Opens a store.db read-only, returns meta + blobs
  parser.ts        Extracts ordered message blob ids from the root blob
  messages.ts      Normalizes JSON message shapes; derives titles
  markdown.ts      Chat -> Markdown string (for export)
  views.ts         HTML templates (index + chat detail)
  routes.ts        HTTP routes: index, chat, JSON API, .md export, zip
  registry.ts     In-memory cache of discovered chats
public/
  style.css        Dark/light styling
  app.js           Client-side search filter
```

## Limitations / out of scope

- Only `meta.latestRootBlobId` is used — no branch history.
- Binary "state" blobs other than the root are ignored. The JSON blobs already
  carry the full conversation; the binary blobs appear to be Cursor's internal
  agent state / tool snapshots.
- Read-only — never writes back to a `store.db`.

## License

Personal/utility code. Use at your own risk.
