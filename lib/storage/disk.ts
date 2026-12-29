/** Storage on this computer's disk: used when there is no DATABASE_URL. For one server only. */
import { EventEmitter } from "events";
import { promises as fs } from "fs";
import path from "path";
import { topicOf } from "./topics";
import type { Backend } from "./types";

// On globalThis, so a code reload in development keeps them.
const g = globalThis as unknown as {
  __diskBus?: EventEmitter;
  __diskLeases?: Map<string, { owner: string; until: number }>;
  __diskLocks?: Map<string, Promise<unknown>>;
};
const bus = (g.__diskBus ??= new EventEmitter().setMaxListeners(0));
const leases = (g.__diskLeases ??= new Map());
const locks = (g.__diskLocks ??= new Map());

const fileOf = (key: string) => {
  const file = path.join(process.cwd(), key);
  if (!file.startsWith(process.cwd() + path.sep)) throw new Error("Bad storage key.");
  return file;
};
const missing = (e: unknown) => ["ENOENT", "ENOTDIR"].includes((e as NodeJS.ErrnoException).code ?? "");
const orNull = (e: unknown) => {
  if (missing(e)) return null;
  throw e;
};

/** One change at a time per document, so two participants never overwrite each other. */
function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const next = (locks.get(key) ?? Promise.resolve()).then(fn, fn);
  locks.set(key, next.catch(() => {}));
  return next;
}

async function save(key: string, data: unknown) {
  const file = fileOf(key);
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  // On Windows, OneDrive or an antivirus can hold the file for a moment (EPERM / EBUSY / EACCES): retry briefly.
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.rename(tmp, file);
      break;
    } catch (e) {
      if (attempt >= 20 || !["EPERM", "EBUSY", "EACCES"].includes((e as NodeJS.ErrnoException).code ?? "")) {
        await fs.rm(tmp, { force: true }).catch(() => {});
        throw e;
      }
      await new Promise((r) => setTimeout(r, 50 + attempt * 50));
    }
  }
  const topic = topicOf(key);
  if (topic) bus.emit("change", topic);
}

const readJson = async <T>(key: string): Promise<T | null> => {
  const raw = await fs.readFile(fileOf(key), "utf8").catch(orNull);
  return raw === null ? null : (JSON.parse(raw) as T);
};

export const disk: Backend = {
  readJson,
  writeJson: (key, data) => withLock(key, () => save(key, data)),
  createJson: (key, data) =>
    withLock(key, async () => {
      if ((await readJson(key)) !== null) return false;
      await save(key, data);
      return true;
    }),
  updateJson: <T>(key: string, fn: (data: T) => void | Promise<void>) =>
    withLock(key, async () => {
      const data = await readJson<T>(key);
      if (data === null) return null;
      await fn(data);
      await save(key, data);
      return data;
    }),

  readFile: (key) => fs.readFile(fileOf(key)).catch(orNull),
  async writeFile(key, data) {
    await fs.mkdir(path.dirname(fileOf(key)), { recursive: true });
    await fs.writeFile(fileOf(key), data);
  },
  removeFile: (key) => fs.rm(fileOf(key), { force: true }),
  async renameFile(from, to) {
    await fs.mkdir(path.dirname(fileOf(to)), { recursive: true });
    return fs.rename(fileOf(from), fileOf(to)).then(() => true, (e) => orNull(e) ?? false);
  },
  fileTime: (key) => fs.stat(fileOf(key)).then((s) => s.mtimeMs, orNull),

  async list(prefix) {
    const found = await fs.readdir(fileOf(prefix), { recursive: true, withFileTypes: true }).catch(orNull);
    return (found ?? [])
      .filter((d) => d.isFile() && !d.name.endsWith(".tmp"))
      .map((d) => path.relative(process.cwd(), path.join(d.parentPath, d.name)).split(path.sep).join("/"));
  },

  async claimLease(key, owner, ttlMs) {
    const held = leases.get(key);
    if (held && held.owner !== owner && held.until > Date.now()) return false;
    leases.set(key, { owner, until: Date.now() + ttlMs });
    return true;
  },
  async releaseLease(key, owner) {
    if (leases.get(key)?.owner === owner) leases.delete(key);
  },
  leaseHeld: async (key) => (leases.get(key)?.until ?? 0) > Date.now(),

  async publish(topic) {
    bus.emit("change", topic);
  },
  async subscribe(fn) {
    bus.on("change", fn);
    return () => void bus.off("change", fn);
  },
};
