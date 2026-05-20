import os from "node:os";
import path from "node:path";

export interface AppConfig {
  root: string;
  port: number;
  open: boolean;
}

export function defaultChatsRoot(): string {
  return path.join(os.homedir(), ".cursor", "chats");
}

export function parseArgs(argv: string[]): AppConfig {
  let root = process.env.CURSOR_CHATS_ROOT ?? defaultChatsRoot();
  let port = process.env.PORT ? Number(process.env.PORT) : 5173;
  let open = true;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--root") {
      const value = argv[++i];
      if (!value) throw new Error("--root requires a path");
      root = value;
    } else if (arg?.startsWith("--root=")) {
      root = arg.slice("--root=".length);
    } else if (arg === "--port") {
      const value = argv[++i];
      if (!value) throw new Error("--port requires a number");
      port = Number(value);
    } else if (arg?.startsWith("--port=")) {
      port = Number(arg.slice("--port=".length));
    } else if (arg === "--no-open") {
      open = false;
    } else if (arg === "-h" || arg === "--help") {
      printHelp();
      process.exit(0);
    }
  }

  if (!Number.isFinite(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid port: ${port}`);
  }

  return { root: path.resolve(root), port, open };
}

export function printHelp(): void {
  const help = `cursor-chats — browse and export Cursor IDE chats

Usage:
  cursor-chats [options]

Options:
  --root <path>   Chats directory to scan (default: ${defaultChatsRoot()})
  --port <n>      HTTP port (default: 5173)
  --no-open       Don't open the browser automatically
  -h, --help      Show this help

Environment:
  CURSOR_CHATS_ROOT   Equivalent to --root
  PORT                Equivalent to --port
`;
  process.stdout.write(help);
}
