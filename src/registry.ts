import { discoverChats, type DiscoveredChat } from "./discovery.js";
import { loadChat, type Chat } from "./messages.js";
import { readChatStore } from "./store.js";

export interface ChatSummary {
  workspaceHash: string;
  agentId: string;
  title: string;
  name: string;
  mode: string;
  createdAt: number;
  mtimeMs: number;
  messageCount: number;
}

export class Registry {
  private discoveries: DiscoveredChat[] = [];
  private chatCache = new Map<string, Chat>();
  private summaries: ChatSummary[] | null = null;

  constructor(private readonly root: string) {}

  get rootPath(): string {
    return this.root;
  }

  refresh(): void {
    this.discoveries = discoverChats(this.root);
    this.chatCache.clear();
    this.summaries = null;
  }

  list(): DiscoveredChat[] {
    if (this.discoveries.length === 0) this.refresh();
    return this.discoveries;
  }

  find(workspaceHash: string, agentId: string): DiscoveredChat | undefined {
    return this.list().find(
      (d) => d.workspaceHash === workspaceHash && d.agentId === agentId,
    );
  }

  getChat(workspaceHash: string, agentId: string): Chat {
    const key = `${workspaceHash}/${agentId}`;
    const cached = this.chatCache.get(key);
    if (cached) return cached;

    const found = this.find(workspaceHash, agentId);
    if (!found) {
      throw new Error(`Chat not found: ${key}`);
    }
    const store = readChatStore(found.dbPath);
    const chat = loadChat(store);
    this.chatCache.set(key, chat);
    return chat;
  }

  getSummaries(): ChatSummary[] {
    if (this.summaries) return this.summaries;
    const out: ChatSummary[] = [];
    for (const d of this.list()) {
      try {
        const chat = this.getChat(d.workspaceHash, d.agentId);
        out.push({
          workspaceHash: d.workspaceHash,
          agentId: d.agentId,
          title: chat.title,
          name: chat.meta.name,
          mode: chat.meta.mode,
          createdAt: chat.meta.createdAt,
          mtimeMs: d.mtimeMs,
          messageCount: chat.messages.length,
        });
      } catch (err) {
        out.push({
          workspaceHash: d.workspaceHash,
          agentId: d.agentId,
          title: `(failed to load: ${(err as Error).message})`,
          name: "",
          mode: "",
          createdAt: 0,
          mtimeMs: d.mtimeMs,
          messageCount: 0,
        });
      }
    }
    out.sort((a, b) => (b.createdAt || b.mtimeMs) - (a.createdAt || a.mtimeMs));
    this.summaries = out;
    return out;
  }
}
