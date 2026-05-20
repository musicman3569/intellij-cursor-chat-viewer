import { readMessageRefs } from "./parser.js";
import type { ChatMeta, RawChatStore } from "./store.js";

export type Role = "system" | "user" | "assistant" | "tool";

export interface TextPart {
  type: "text";
  text: string;
}
export interface ReasoningPart {
  type: "reasoning";
  text: string;
}
export interface ToolCallPart {
  type: "tool-call";
  toolCallId: string;
  toolName: string;
  args: unknown;
}
export interface ToolResultPart {
  type: "tool-result";
  toolCallId: string;
  toolName: string;
  result: string;
}

export type ContentPart = TextPart | ReasoningPart | ToolCallPart | ToolResultPart;

export interface NormalizedMessage {
  role: Role;
  id?: string;
  parts: ContentPart[];
}

export interface Chat {
  meta: ChatMeta;
  messages: NormalizedMessage[];
  title: string;
}

interface RawJsonMessage {
  role?: string;
  id?: string;
  content?: unknown;
  [k: string]: unknown;
}

export function loadChat(store: RawChatStore): Chat {
  const rootBlob = store.blobs.get(store.meta.latestRootBlobId);
  if (!rootBlob) {
    throw new Error(
      `Root blob ${store.meta.latestRootBlobId} not found in store`,
    );
  }

  const refs = readMessageRefs(rootBlob);
  const messages: NormalizedMessage[] = [];
  for (const ref of refs) {
    const blob = store.blobs.get(ref);
    if (!blob) continue;
    const text = blob.toString("utf8");
    if (!text.startsWith("{")) continue;
    let raw: RawJsonMessage;
    try {
      raw = JSON.parse(text) as RawJsonMessage;
    } catch {
      continue;
    }
    const normalized = normalizeMessage(raw);
    if (!normalized) continue;
    // Skip IDE-generated system prompts; they're noise for browsing/export.
    if (normalized.role === "system") continue;
    // Skip the IDE bootstrap user message: a "user" turn whose entire content
    // is wrapper sections like <user_info>, <git_status>, <agent_transcripts>
    // injected by the IDE rather than an actual user query.
    if (normalized.role === "user" && !hasMeaningfulUserContent(normalized)) {
      continue;
    }
    messages.push(normalized);
  }

  const title = deriveTitle(messages, store.meta);
  return { meta: store.meta, messages, title };
}

function normalizeMessage(raw: RawJsonMessage): NormalizedMessage | null {
  const role = raw.role as Role | undefined;
  if (!role || !["system", "user", "assistant", "tool"].includes(role)) {
    return null;
  }
  const parts = normalizeContent(raw.content);
  return {
    role,
    id: typeof raw.id === "string" ? raw.id : undefined,
    parts,
  };
}

function normalizeContent(content: unknown): ContentPart[] {
  if (typeof content === "string") {
    const cleaned = stripBodyNoise(content);
    return cleaned.trim() ? [{ type: "text", text: cleaned }] : [];
  }
  if (!Array.isArray(content)) return [];

  const parts: ContentPart[] = [];
  for (const item of content) {
    if (!item || typeof item !== "object") continue;
    const part = item as Record<string, unknown>;
    const type = part["type"];

    if (type === "text" && typeof part["text"] === "string") {
      const cleaned = stripBodyNoise(part["text"]);
      if (cleaned.trim()) parts.push({ type: "text", text: cleaned });
    } else if (type === "reasoning" && typeof part["text"] === "string") {
      const cleaned = stripBodyNoise(part["text"]);
      if (cleaned.trim()) parts.push({ type: "reasoning", text: cleaned });
    } else if (type === "tool-call") {
      parts.push({
        type: "tool-call",
        toolCallId: String(part["toolCallId"] ?? ""),
        toolName: String(part["toolName"] ?? "unknown"),
        args: part["args"] ?? {},
      });
    } else if (type === "tool-result") {
      parts.push({
        type: "tool-result",
        toolCallId: String(part["toolCallId"] ?? ""),
        toolName: String(part["toolName"] ?? "unknown"),
        result:
          typeof part["result"] === "string"
            ? part["result"]
            : JSON.stringify(part["result"] ?? "", null, 2),
      });
    }
  }
  return parts;
}

// Wrapper sections that are pure IDE-injected context. We remove these from
// message bodies so the rendered/exported chat shows only the user's actual
// content.
const BODY_NOISE_SECTIONS = ["system_reminder"];

function stripBodyNoise(text: string): string {
  let out = text;
  for (const name of BODY_NOISE_SECTIONS) {
    const re = new RegExp(`<${name}>[\\s\\S]*?<\\/${name}>\\s*`, "gi");
    out = out.replace(re, "");
  }
  return out;
}

const USER_QUERY_RE = /<user_query>\s*([\s\S]*?)\s*<\/user_query>/i;

const WRAPPER_SECTIONS = [
  "user_info",
  "system_reminder",
  "attached_files",
  "timestamp",
  "git_status",
  "open_and_recently_viewed_files",
  "agent_transcripts",
  "agent_skills",
  "available_skills",
  "code_selection",
  "system_notification",
  "rules",
];

export function deriveTitle(
  messages: NormalizedMessage[],
  meta: ChatMeta,
): string {
  for (const msg of messages) {
    if (msg.role !== "user") continue;
    for (const part of msg.parts) {
      if (part.type !== "text") continue;
      const cleaned = stripWrapperBlocks(part.text);
      const matched = USER_QUERY_RE.exec(cleaned);
      if (matched?.[1]) {
        const candidate = collapseWhitespace(matched[1]);
        if (candidate) return truncate(candidate, 80);
      }
      const stripped = collapseWhitespace(stripAllTags(cleaned));
      if (stripped && stripped.length >= 10) {
        return truncate(stripped, 80);
      }
    }
  }
  const fallback = meta.name && meta.name !== "New Agent" ? meta.name : null;
  if (fallback) return fallback;
  if (meta.createdAt) {
    try {
      return `Chat from ${new Date(meta.createdAt).toISOString()}`;
    } catch {
      // fall through
    }
  }
  return meta.agentId;
}

function hasMeaningfulUserContent(msg: NormalizedMessage): boolean {
  const text = msg.parts
    .filter((p): p is TextPart => p.type === "text")
    .map((p) => p.text)
    .join("\n");
  if (!text.trim()) return false;
  const cleaned = collapseWhitespace(stripAllTags(stripWrapperBlocks(text)));
  return cleaned.length > 0;
}

function stripWrapperBlocks(s: string): string {
  let out = s;
  for (const name of WRAPPER_SECTIONS) {
    const re = new RegExp(`<${name}>[\\s\\S]*?<\\/${name}>`, "gi");
    out = out.replace(re, "");
  }
  return out;
}

function stripAllTags(s: string): string {
  return s.replace(/<[^>]+>/g, " ");
}

function collapseWhitespace(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return `${s.slice(0, max - 1).trimEnd()}\u2026`;
}
