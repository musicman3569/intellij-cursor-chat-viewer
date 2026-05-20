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

export interface ViewOptions {
  includeTools: boolean;
  includeReasoning: boolean;
}

export function makeQuerySuffix(view: ViewOptions): string {
  const params = new URLSearchParams();
  if (view.includeTools) params.set("tools", "1");
  if (view.includeReasoning) params.set("reasoning", "1");
  const s = params.toString();
  return s ? `?${s}` : "";
}

function layout(opts: {
  title: string;
  body: string;
  activeNav?: string;
  view: ViewOptions;
}): string {
  const nav = ["index"].map((id) => {
    const active = id === opts.activeNav ? ' class="active"' : "";
    return `<a href="/"${active}>Chats</a>`;
  });
  const bodyClasses: string[] = [];
  if (!opts.view.includeTools) bodyClasses.push("tools-hidden");
  if (!opts.view.includeReasoning) bodyClasses.push("reasoning-hidden");
  const suffix = makeQuerySuffix(opts.view);
  const exportAllHref = `/api/export-all.zip${suffix}`;
  const toolsChecked = opts.view.includeTools ? " checked" : "";
  const reasoningChecked = opts.view.includeReasoning ? " checked" : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(opts.title)}</title>
<link rel="stylesheet" href="/static/style.css">
<link rel="stylesheet" href="/static/hljs.css">
</head>
<body class="${bodyClasses.join(" ")}">
<header class="topbar">
  <div class="brand"><a href="/">Cursor Chats</a></div>
  <nav>${nav.join("")}</nav>
  <div class="actions">
    <label class="toggle" title="Show and include tool calls and tool results in views and exports">
      <input type="checkbox" id="include-tools"${toolsChecked}>
      <span>Include tool calls/results</span>
    </label>
    <label class="toggle" title="Show and include reasoning sections in views and exports">
      <input type="checkbox" id="include-reasoning"${reasoningChecked}>
      <span>Include reasoning</span>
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
  view: ViewOptions;
}): string {
  const groups = new Map<string, ChatSummary[]>();
  for (const s of opts.summaries) {
    const list = groups.get(s.workspaceHash) ?? [];
    list.push(s);
    groups.set(s.workspaceHash, list);
  }
  const totalChats = opts.summaries.length;
  const totalWorkspaces = groups.size;
  const suffix = makeQuerySuffix(opts.view);

  const groupHtml = [...groups.entries()]
    .map(([workspaceHash, chats]) => {
      const rows = chats
        .map((c) => {
          const created = c.createdAt
            ? new Date(c.createdAt).toISOString().replace("T", " ").slice(0, 16)
            : "";
          const url = `/chat/${encodeURIComponent(c.workspaceHash)}/${encodeURIComponent(c.agentId)}${suffix}`;
          const exportUrl = `/api/chats/${encodeURIComponent(c.workspaceHash)}/${encodeURIComponent(c.agentId)}/export.md${suffix}`;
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
    view: opts.view,
  });
}

export function renderChatPage(opts: {
  chat: Chat;
  workspaceHash: string;
  view: ViewOptions;
}): string {
  const { chat, workspaceHash, view } = opts;
  const created = chat.meta.createdAt
    ? new Date(chat.meta.createdAt).toISOString()
    : "(unknown)";
  const suffix = makeQuerySuffix(view);
  const exportUrl = `/api/chats/${encodeURIComponent(workspaceHash)}/${encodeURIComponent(chat.meta.agentId)}/export.md${suffix}`;

  const messagesHtml = chat.messages
    .map((msg) => {
      const partsHtml = msg.parts.map((p) => renderPartHtml(p)).join("\n");
      const presenceClasses: string[] = [];
      if (msg.parts.some((p) => p.type === "text")) {
        presenceClasses.push("msg-has-text");
      }
      if (msg.parts.some((p) => p.type === "reasoning")) {
        presenceClasses.push("msg-has-reasoning");
      }
      if (
        msg.parts.some(
          (p) => p.type === "tool-call" || p.type === "tool-result",
        )
      ) {
        presenceClasses.push("msg-has-tool");
      }
      const classes = ["msg", `msg-${msg.role}`, ...presenceClasses].join(" ");
      return `<article class="${classes}">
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
    <a class="btn" href="/${suffix}" data-chat-link>Back to list</a>
  </div>
</section>
<section class="messages">
${messagesHtml}
</section>
`;

  return layout({
    title: chat.title,
    body,
    view,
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
