import fs from "node:fs";
import path from "node:path";

export interface DiscoveredChat {
  workspaceHash: string;
  agentId: string;
  dbPath: string;
  mtimeMs: number;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function discoverChats(root: string): DiscoveredChat[] {
  const out: DiscoveredChat[] = [];
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    return out;
  }

  for (const workspaceHash of safeReaddir(root)) {
    const workspacePath = path.join(root, workspaceHash);
    if (!isDir(workspacePath)) continue;

    for (const agentId of safeReaddir(workspacePath)) {
      if (!UUID_RE.test(agentId)) continue;
      const dbPath = path.join(workspacePath, agentId, "store.db");
      if (!fs.existsSync(dbPath)) continue;
      let mtimeMs = 0;
      try {
        mtimeMs = fs.statSync(dbPath).mtimeMs;
      } catch {
        // ignore
      }
      out.push({ workspaceHash, agentId, dbPath, mtimeMs });
    }
  }

  return out;
}

function safeReaddir(dir: string): string[] {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
}

function isDir(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}
