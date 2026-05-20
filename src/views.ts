import { marked } from "marked";
import hljs from "highlight.js";
import type { Chat, ContentPart, Role } from "./messages.js";
import type { ChatSummary } from "./registry.js";

const ROLE_LABELS: Record<Role, string> = {
  system: "System",
  user: "User",
  assistant: "Assistant",
  tool: "Tool",
};

marked.use({
  gfm: true,
  breaks: false,
  renderer: {
    code(this: unknown, { text, lang }: { text: string; lang?: string }) {
      const language = lang && hljs.getLanguage(lang) ? lang : "plaintext";
      let highlighted: string;
      try {
        highlighted = hljs.highlight(text, { language }).value;
      } catch {
        highlighted = escapeHtml(text);
      }
      return `<pre><code class="hljs language-${escapeHtml(language)}">${highlighted}</code></pre>`;
    },
  },
});

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderMarkdownToHtml(md: string): string {
  return marked.parse(md, { async: false }) as string;
}

function layout(opts: {
  title: string;
  body: string;
  activeNav?: string;
  includeTools: boolean;
}): string {
  const nav = ["index"].map((id) => {
    const active = id === opts.activeNav ? ' class="active"' : "";
    return `<a href="/"${active}>Chats</a>`;
  });
  const bodyClass = opts.includeTools ? "" : "tools-hidden";
  const exportAllHref = opts.includeTools
    ? "/api/export-all.zip?tools=1"
    : "/api/export-all.zip";
  const checked = opts.includeTools ? " checked" : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(opts.title)}</title>
<link rel="stylesheet" href="/static/style.css">
<link rel="stylesheet" href="/static/hljs.css">
</head>
<body class="${bodyClass}">
<header class="topbar">
  <div class="brand"><a href="/">Cursor Chats</a></div>
  <nav>${nav.join("")}</nav>
  <div class="actions">
    <label class="toggle" title="Show and include tool calls and tool results in views and exports">
      <input type="checkbox" id="include-tools"${checked}>
      <span>Include tool calls/results</span>
    </label>
    <a href="${escapeHtml(exportAllHref)}" class="btn" data-export-link>Export all (.zip)</a>
  </div>
</header>
<main>${opts.body}</main>
<script src="/static/app.js" defer></script>
</body>
</html>`;
}

export function renderIndexPage(opts: {
  root: string;
  summaries: ChatSummary[];
  includeTools: boolean;
}): string {
  const groups = new Map<string, ChatSummary[]>();
  for (const s of opts.summaries) {
    const list = groups.get(s.workspaceHash) ?? [];
    list.push(s);
    groups.set(s.workspaceHash, list);
  }
  const totalChats = opts.summaries.length;
  const totalWorkspaces = groups.size;
  const toolsSuffix = opts.includeTools ? "?tools=1" : "";

  const groupHtml = [...groups.entries()]
    .map(([workspaceHash, chats]) => {
      const rows = chats
        .map((c) => {
          const created = c.createdAt
            ? new Date(c.createdAt).toISOString().replace("T", " ").slice(0, 16)
            : "";
          const url = `/chat/${encodeURIComponent(c.workspaceHash)}/${encodeURIComponent(c.agentId)}${toolsSuffix}`;
          const exportUrl = `/api/chats/${encodeURIComponent(c.workspaceHash)}/${encodeURIComponent(c.agentId)}/export.md${toolsSuffix}`;
          const haystack = `${c.title} ${c.name} ${c.mode} ${c.agentId}`.toLowerCase();
          return `<tr class="chat-row" data-search="${escapeHtml(haystack)}">
  <td class="title"><a href="${escapeHtml(url)}" data-chat-link>${escapeHtml(c.title)}</a></td>
  <td class="mode">${escapeHtml(c.mode)}</td>
  <td class="count">${c.messageCount}</td>
  <td class="created">${escapeHtml(created)}</td>
  <td class="id"><code>${escapeHtml(c.agentId.slice(0, 8))}</code></td>
  <td class="export"><a class="btn small" href="${escapeHtml(exportUrl)}" data-export-link>.md</a></td>
</tr>`;
        })
        .join("\n");

      return `<details class="workspace" open>
  <summary><span class="ws-hash"><code>${escapeHtml(workspaceHash)}</code></span> <span class="ws-count">(${chats.length})</span></summary>
  <table class="chats">
    <thead><tr><th>Title</th><th>Mode</th><th>Msgs</th><th>Created</th><th>ID</th><th></th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
</details>`;
    })
    .join("\n");

  const body = `
<section class="summary">
  <div><strong>${totalChats}</strong> chats across <strong>${totalWorkspaces}</strong> workspaces.</div>
  <div class="root">Scanning <code>${escapeHtml(opts.root)}</code></div>
</section>
<section class="search">
  <input type="search" id="search" placeholder="Filter by title, mode, or agent id…" autocomplete="off">
  <span id="search-count"></span>
</section>
${groupHtml}
`;

  return layout({
    title: "Cursor Chats",
    body,
    activeNav: "index",
    includeTools: opts.includeTools,
  });
}

export function renderChatPage(opts: {
  chat: Chat;
  workspaceHash: string;
  includeTools: boolean;
}): string {
  const { chat, workspaceHash, includeTools } = opts;
  const created = chat.meta.createdAt
    ? new Date(chat.meta.createdAt).toISOString()
    : "(unknown)";
  const toolsSuffix = includeTools ? "?tools=1" : "";
  const exportUrl = `/api/chats/${encodeURIComponent(workspaceHash)}/${encodeURIComponent(chat.meta.agentId)}/export.md${toolsSuffix}`;

  const messagesHtml = chat.messages
    .map((msg) => {
      const partsHtml = msg.parts.map((p) => renderPartHtml(p)).join("\n");
      const isToolsOnly = msg.parts.every(
        (p) => p.type === "tool-call" || p.type === "tool-result",
      );
      const toolsOnlyClass = isToolsOnly ? " msg-tools-only" : "";
      return `<article class="msg msg-${msg.role}${toolsOnlyClass}">
  <header><span class="role">${ROLE_LABELS[msg.role]}</span></header>
  <div class="body">${partsHtml}</div>
</article>`;
    })
    .join("\n");

  const body = `
<section class="chat-header">
  <h1>${escapeHtml(chat.title)}</h1>
  <dl>
    <dt>Agent ID</dt><dd><code>${escapeHtml(chat.meta.agentId)}</code></dd>
    <dt>Workspace</dt><dd><code>${escapeHtml(workspaceHash)}</code></dd>
    <dt>Created</dt><dd>${escapeHtml(created)}</dd>
    <dt>Mode</dt><dd>${escapeHtml(chat.meta.mode)}</dd>
    <dt>Messages</dt><dd>${chat.messages.length}</dd>
  </dl>
  <div class="actions">
    <a class="btn" href="${escapeHtml(exportUrl)}" data-export-link>Export to Markdown</a>
    <a class="btn" href="/${toolsSuffix}" data-chat-link>Back to list</a>
  </div>
</section>
<section class="messages">
${messagesHtml}
</section>
`;

  return layout({
    title: chat.title,
    body,
    includeTools,
  });
}

function renderPartHtml(part: ContentPart): string {
  switch (part.type) {
    case "text":
      return `<div class="part text">${renderMarkdownToHtml(part.text)}</div>`;

    case "reasoning":
      return `<details class="part reasoning"><summary>Reasoning</summary>${renderMarkdownToHtml(part.text)}</details>`;

    case "tool-call": {
      const argsJson = JSON.stringify(part.args, null, 2);
      const md = `### Tool call: \`${part.toolName}\`\n\n\`\`\`json\n${argsJson}\n\`\`\``;
      return `<div class="part tool-call">${renderMarkdownToHtml(md)}</div>`;
    }

    case "tool-result": {
      const md = `\`\`\`\n${part.result}\n\`\`\``;
      return `<details class="part tool-result"><summary>Result: <code>${escapeHtml(part.toolName)}</code></summary>${renderMarkdownToHtml(md)}</details>`;
    }
  }
}
