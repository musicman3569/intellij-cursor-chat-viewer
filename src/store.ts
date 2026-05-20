import Database from "better-sqlite3";

export interface ChatMeta {
  agentId: string;
  latestRootBlobId: string;
  name: string;
  mode: string;
  createdAt: number;
  [extra: string]: unknown;
}

export interface RawChatStore {
  meta: ChatMeta;
  blobs: Map<string, Buffer>;
}

export function readChatStore(dbPath: string): RawChatStore {
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  try {
    const metaRow = db
      .prepare("SELECT value FROM meta LIMIT 1")
      .get() as { value: unknown } | undefined;
    if (!metaRow) {
      throw new Error(`No meta row in ${dbPath}`);
    }
    const meta = decodeMetaValue(metaRow.value);

    const blobs = new Map<string, Buffer>();
    const rows = db
      .prepare("SELECT id, data FROM blobs")
      .all() as Array<{ id: string; data: unknown }>;
    for (const row of rows) {
      blobs.set(row.id, toBuffer(row.data));
    }
    return { meta, blobs };
  } finally {
    db.close();
  }
}

function decodeMetaValue(value: unknown): ChatMeta {
  let text: string;
  if (typeof value === "string") {
    text = Buffer.from(value, "hex").toString("utf8");
  } else if (value instanceof Buffer) {
    text = value.toString("utf8");
    if (!text.trimStart().startsWith("{")) {
      text = Buffer.from(text, "hex").toString("utf8");
    }
  } else if (
    value &&
    typeof value === "object" &&
    "type" in value &&
    (value as { type: string }).type === "Buffer"
  ) {
    const data = (value as unknown as { data: number[] }).data;
    text = Buffer.from(data).toString("utf8");
  } else {
    throw new Error(`Unrecognized meta value type: ${typeof value}`);
  }
  return JSON.parse(text) as ChatMeta;
}

function toBuffer(data: unknown): Buffer {
  if (data instanceof Buffer) return data;
  if (data instanceof Uint8Array) return Buffer.from(data);
  if (typeof data === "string") return Buffer.from(data, "binary");
  throw new Error(`Unrecognized blob data type: ${typeof data}`);
}
