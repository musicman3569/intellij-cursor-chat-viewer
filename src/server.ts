#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import open from "open";
import { parseArgs } from "./config.js";
import { Registry } from "./registry.js";
import { registerRoutes } from "./routes.js";

const require = createRequire(import.meta.url);

async function main(): Promise<void> {
  const cfg = parseArgs(process.argv.slice(2));

  if (!fs.existsSync(cfg.root)) {
    console.error(`Error: chats root does not exist: ${cfg.root}`);
    process.exit(1);
  }

  const registry = new Registry(cfg.root);
  registry.refresh();
  const discovered = registry.list();
  console.log(
    `Discovered ${discovered.length} chats under ${cfg.root}`,
  );

  const app = Fastify({
    logger: { level: "warn" },
  });

  const publicDir = resolvePublicDir();

  app.get("/static/style.css", (_req, reply) => {
    serveStatic(reply, path.join(publicDir, "style.css"), "text/css; charset=utf-8");
  });
  app.get("/static/app.js", (_req, reply) => {
    serveStatic(reply, path.join(publicDir, "app.js"), "application/javascript; charset=utf-8");
  });
  const hljsCssPath = resolveHljsCss();
  app.get("/static/hljs.css", (_req, reply) => {
    if (!hljsCssPath) {
      reply.code(404).send("highlight.js theme not found");
      return;
    }
    serveStatic(reply, hljsCssPath, "text/css; charset=utf-8");
  });

  registerRoutes(app, registry);

  try {
    const url = await app.listen({ port: cfg.port, host: "127.0.0.1" });
    console.log(`cursor-chats listening at ${url}`);
    if (cfg.open) {
      try {
        await open(url);
      } catch {
        // ignore: user may be on a server without a browser
      }
    }
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

function resolvePublicDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, "..", "public"),
    path.resolve(here, "..", "..", "public"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0]!;
}

function resolveHljsCss(): string | null {
  try {
    const pkgPath = require.resolve("highlight.js/package.json");
    const stylesDir = path.join(path.dirname(pkgPath), "styles");
    const candidates = [
      path.join(stylesDir, "github-dark.min.css"),
      path.join(stylesDir, "github-dark.css"),
      path.join(stylesDir, "default.min.css"),
      path.join(stylesDir, "default.css"),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
  } catch {
    // ignore
  }
  return null;
}

function serveStatic(
  reply: import("fastify").FastifyReply,
  filePath: string,
  contentType: string,
): void {
  if (!fs.existsSync(filePath)) {
    reply.code(404).send("Not found");
    return;
  }
  reply.header("content-type", contentType);
  reply.send(fs.readFileSync(filePath));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
