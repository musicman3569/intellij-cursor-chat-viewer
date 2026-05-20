import type { Chat, ContentPart, NormalizedMessage, Role } from "./messages.js";

const ROLE_HEADINGS: Record<Role, string> = {
  system: "System",
  user: "User",
  assistant: "Assistant",
  tool: "Tool Result",
};

export interface MarkdownOptions {
  includeTools?: boolean;
  includeReasoning?: boolean;
}

export function renderChatMarkdown(
  chat: Chat,
  opts: MarkdownOptions = {},
): string {
  const includeTools = opts.includeTools ?? false;
  const includeReasoning = opts.includeReasoning ?? false;
  const { meta, title, messages } = chat;
  const created = formatDate(meta.createdAt);
  const lines: string[] = [];

  lines.push(`# ${title}`);
  lines.push("");
  lines.push(`- **Agent ID:** \`${meta.agentId}\``);
  lines.push(`- **Created:** ${created}`);
  lines.push(`- **Mode:** ${meta.mode}`);
  if (meta.name && meta.name !== title) {
    lines.push(`- **Internal name:** ${meta.name}`);
  }
  lines.push("");
  lines.push("---");
  lines.push("");

  for (const msg of messages) {
    const parts = msg.parts.filter((p) => {
      if (!includeTools && (p.type === "tool-call" || p.type === "tool-result")) {
        return false;
      }
      if (!includeReasoning && p.type === "reasoning") return false;
      return true;
    });
    if (parts.length === 0) continue;
    lines.push(`## ${ROLE_HEADINGS[msg.role]}`);
    lines.push("");
    for (const part of parts) {
      lines.push(...renderPart(part, msg.role));
      lines.push("");
    }
    lines.push("---");
    lines.push("");
  }

  return lines.join("\n");
}

function renderPart(part: ContentPart, role: Role): string[] {
  switch (part.type) {
    case "text":
      return [part.text];

    case "reasoning":
      return [
        "> **Reasoning:**",
        ...part.text.split("\n").map((line) => `> ${line}`),
      ];

    case "tool-call":
      return [
        `### Tool call: \`${part.toolName}\``,
        "",
        "```json",
        JSON.stringify(part.args, null, 2),
        "```",
      ];

    case "tool-result": {
      const header = `### Result: \`${part.toolName}\``;
      const fence = fencedBlock(part.result);
      void role;
      return [header, "", fence];
    }
  }
}

function fencedBlock(content: string): string {
  const fence = pickFence(content);
  return `${fence}\n${content}\n${fence}`;
}

function pickFence(content: string): string {
  let len = 3;
  const matches = content.matchAll(/`{3,}/g);
  for (const m of matches) {
    if (m[0].length >= len) len = m[0].length + 1;
  }
  return "`".repeat(len);
}

function formatDate(ms: number | undefined): string {
  if (!ms || !Number.isFinite(ms)) return "(unknown)";
  try {
    return new Date(ms).toISOString();
  } catch {
    return String(ms);
  }
}
