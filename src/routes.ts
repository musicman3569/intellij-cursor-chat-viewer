import archiver from "archiver";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { renderChatMarkdown } from "./markdown.js";
import { Registry } from "./registry.js";
import { renderChatPage, renderIndexPage } from "./views.js";

interface ChatParams {
  workspace: string;
  agentId: string;
}

interface ToolsQuery {
  tools?: string;
}

function readIncludeTools(req: FastifyRequest): boolean {
  const q = req.query as ToolsQuery | undefined;
  const v = q?.tools;
  if (v === undefined) return false;
  const s = String(v).toLowerCase();
  return s === "1" || s === "true" || s === "yes" || s === "on";
}

export function registerRoutes(app: FastifyInstance, registry: Registry): void {
  app.get("/", (req, reply) => {
    const includeTools = readIncludeTools(req);
    const summaries = registry.getSummaries();
    const html = renderIndexPage({
      root: registry.rootPath,
      summaries,
      includeTools,
    });
    reply.header("content-type", "text/html; charset=utf-8");
    reply.send(html);
  });

  app.get<{ Params: ChatParams }>(
    "/chat/:workspace/:agentId",
    (req, reply) => {
      const { workspace, agentId } = req.params;
      const includeTools = readIncludeTools(req);
      try {
        const chat = registry.getChat(workspace, agentId);
        const html = renderChatPage({
          chat,
          workspaceHash: workspace,
          includeTools,
        });
        reply.header("content-type", "text/html; charset=utf-8");
        reply.send(html);
      } catch (err) {
        reply.code(404).send((err as Error).message);
      }
    },
  );

  app.get("/api/chats", (_req, reply) => {
    reply.send(registry.getSummaries());
  });

  app.get<{ Params: ChatParams }>(
    "/api/chats/:workspace/:agentId",
    (req, reply) => {
      const { workspace, agentId } = req.params;
      try {
        const chat = registry.getChat(workspace, agentId);
        reply.send(chat);
      } catch (err) {
        reply.code(404).send({ error: (err as Error).message });
      }
    },
  );

  app.get<{ Params: ChatParams }>(
    "/api/chats/:workspace/:agentId/export.md",
    (req, reply) => {
      const { workspace, agentId } = req.params;
      const includeTools = readIncludeTools(req);
      try {
        const chat = registry.getChat(workspace, agentId);
        const md = renderChatMarkdown(chat, { includeTools });
        const filename = buildFilename(workspace, chat.title, chat.meta.agentId, chat.meta.createdAt);
        reply.header("content-type", "text/markdown; charset=utf-8");
        reply.header(
          "content-disposition",
          `attachment; filename="${filename}"`,
        );
        reply.send(md);
      } catch (err) {
        reply.code(404).send((err as Error).message);
      }
    },
  );

  app.get("/api/export-all.zip", (req, reply) => {
    const includeTools = readIncludeTools(req);
    const archive = archiver("zip", { zlib: { level: 9 } });
    reply.header("content-type", "application/zip");
    reply.header(
      "content-disposition",
      `attachment; filename="cursor-chats-${new Date().toISOString().slice(0, 10)}.zip"`,
    );
    reply.send(archive);

    archive.on("warning", (err) => {
      app.log.warn({ err }, "archive warning");
    });
    archive.on("error", (err) => {
      app.log.error({ err }, "archive error");
    });

    for (const s of registry.getSummaries()) {
      try {
        const chat = registry.getChat(s.workspaceHash, s.agentId);
        const md = renderChatMarkdown(chat, { includeTools });
        const filename = buildFilename(
          s.workspaceHash,
          chat.title,
          chat.meta.agentId,
          chat.meta.createdAt,
        );
        archive.append(md, { name: filename });
      } catch (err) {
        app.log.warn(
          { err, key: `${s.workspaceHash}/${s.agentId}` },
          "skipped chat in zip",
        );
      }
    }
    archive.finalize();
  });
}

function buildFilename(
  workspaceHash: string,
  title: string,
  agentId: string,
  createdAt: number,
): string {
  const date = createdAt
    ? new Date(createdAt).toISOString().slice(0, 10)
    : "0000-00-00";
  const safeTitle = sanitizeForFilename(title) || agentId.slice(0, 8);
  const safeWs = workspaceHash.slice(0, 8);
  return `${date}__${safeWs}__${safeTitle}__${agentId.slice(0, 8)}.md`;
}

function sanitizeForFilename(s: string): string {
  return s
    .replace(/[\/\\:*?"<>|]/g, "_")
    .replace(/\s+/g, "-")
    .replace(/[^A-Za-z0-9._-]/g, "")
    .slice(0, 80);
}
