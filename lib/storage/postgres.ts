/**
 * Storage in Postgres: used when DATABASE_URL is set (on Vercel, always). Works with any number of servers at
 * once: row locks keep changes apart, and LISTEN / NOTIFY tells the screens connected to every server what changed.
 */
import { attachDatabasePool } from "@vercel/functions";
import { promises as fs } from "fs";
import path from "path";
import { Client, Pool, type PoolClient } from "pg";
import schema from "./schema.json";
import { ALL_TOPIC, topicOf } from "./topics";
import type { Backend } from "./types";

const CHANNEL = "hybrids_changes";
const url = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
/** LISTEN needs a connection of its own; a pooled address (pgbouncer) doesn't pass notifications on. */
const directUrl = () => process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING || url();

// ---------- connections ----------

// On globalThis, so a code reload in development doesn't leave connections behind.
const g = globalThis as unknown as { __pgPool?: Pool; __pgReady?: Promise<void>; __pgLive?: Live };

function pool() {
  if (!g.__pgPool) {
    g.__pgPool = new Pool({ connectionString: url(), max: 10, idleTimeoutMillis: 5000, connectionTimeoutMillis: 15_000 });
    g.__pgPool.on("error", (e) => console.warn("[storage] idle connection lost:", e.message));
    attachDatabasePool(g.__pgPool);
  }
  return g.__pgPool;
}

async function transaction<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  let broken: Error | undefined;
  try {
    await c.query("begin");
    const out = await fn(c);
    await c.query("commit");
    return out;
  } catch (e) {
    await c.query("rollback").catch((err) => (broken = err));
    throw e;
  } finally {
    c.release(broken);
  }
}

/** Creates the tables the first time this server needs them. */
function ready() {
  return (g.__pgReady ??= transaction(async (c) => {
    await c.query("select pg_advisory_xact_lock(727401)"); // two servers starting together would collide
    for (const sql of schema.sql) await c.query(sql);
  }).catch((e) => {
    g.__pgReady = undefined;
    throw e;
  }));
}

async function query<R extends object>(sql: string, values: unknown[] = []) {
  await ready();
  return pool().query<R>(sql, values);
}

/** Postgres can't look inside a json value that holds the character U+0000. */
const toJson = (data: unknown) => JSON.stringify(data, (_k, v) => (typeof v === "string" ? v.replaceAll("\0", "") : v));

const notify = (c: Pick<Pool, "query">, topic: string | null) => (topic ? c.query("select pg_notify($1, $2)", [CHANNEL, topic]) : null);

// ---------- pictures that come with the app ----------

/** The prepared objects and the default settings are part of the code; what is made later is in the database and wins. */
const bundled = (key: string) => /^(mechanisms|config)\//.test(key) && !key.includes("..");
const bundledPath = (key: string) => path.join(/* turbopackIgnore: true */ process.cwd(), key);

async function bundledList(prefix: string): Promise<string[]> {
  if (!bundled(prefix)) return [];
  const found = await fs.readdir(bundledPath(prefix), { recursive: true, withFileTypes: true }).catch(() => []);
  return found.filter((d) => d.isFile()).map((d) => path.relative(process.cwd(), path.join(d.parentPath, d.name)).split(path.sep).join("/"));
}

// ---------- live changes ----------

/** One listening connection per server, shared by all its screens and open only while there are any. */
class Live {
  private listeners = new Set<(topic: string) => void>();
  private client: Client | null = null;
  private opening: Promise<void> | null = null;
  /** Goes up on every close, so a connection that was still opening then knows it is no longer wanted. */
  private round = 0;

  async add(fn: (topic: string) => void) {
    this.listeners.add(fn);
    try {
      await (this.opening ??= this.open());
    } catch (e) {
      this.remove(fn);
      throw e;
    }
    return () => this.remove(fn);
  }

  private remove(fn: (topic: string) => void) {
    this.listeners.delete(fn);
    if (!this.listeners.size) this.close();
  }

  private close() {
    this.round++;
    const c = this.client;
    this.client = this.opening = null;
    c?.end().catch(() => {});
  }

  private emit(topic: string) {
    for (const fn of [...this.listeners]) fn(topic);
  }

  private async open() {
    const round = this.round;
    const c = new Client({ connectionString: directUrl(), keepAlive: true, connectionTimeoutMillis: 15_000 });
    const lost = () => {
      if (this.client !== c) return;
      this.client = this.opening = null;
      c.end().catch(() => {});
      this.reopen();
    };
    c.on("error", lost);
    c.on("end", lost);
    c.on("notification", (m) => m.payload && this.emit(m.payload));
    try {
      await c.connect();
      await c.query(`listen ${CHANNEL}`);
    } catch (e) {
      if (round === this.round) this.opening = null;
      c.end().catch(() => {});
      throw e;
    }
    if (round !== this.round) return void c.end().catch(() => {}); // everyone left meanwhile
    this.client = c;
  }

  private async reopen(attempt = 0) {
    await new Promise((r) => setTimeout(r, Math.min(10_000, 500 * 2 ** attempt)));
    if (!this.listeners.size || this.opening) return;
    try {
      await (this.opening = this.open());
      this.emit(ALL_TOPIC); // something may have changed while nobody listened
    } catch {
      this.reopen(attempt + 1);
    }
  }
}

// ---------- the backend ----------

export const postgres: Backend = {
  async readJson<T>(key: string) {
    const { rows } = await query<{ data: T }>("select data from documents where key = $1", [key]);
    if (rows.length) return rows[0].data;
    if (!bundled(key)) return null;
    const raw = await fs.readFile(bundledPath(key), "utf8").catch(() => null);
    return raw === null ? null : (JSON.parse(raw) as T);
  },
  async writeJson(key, data) {
    await ready();
    await transaction(async (c) => {
      await c.query("insert into documents (key, data) values ($1, $2) on conflict (key) do update set data = excluded.data, updated_at = now()", [key, toJson(data)]);
      await notify(c, topicOf(key));
    });
  },
  async createJson(key, data) {
    await ready();
    return transaction(async (c) => {
      const { rowCount } = await c.query("insert into documents (key, data) values ($1, $2) on conflict (key) do nothing", [key, toJson(data)]);
      if (rowCount) await notify(c, topicOf(key));
      return !!rowCount;
    });
  },
  async updateJson<T>(key: string, fn: (data: T) => void | Promise<void>) {
    await ready();
    return transaction(async (c) => {
      // The row stays locked until the change is saved, for every server.
      const { rows } = await c.query<{ data: T }>("select data from documents where key = $1 for update", [key]);
      if (!rows.length) return null;
      const { data } = rows[0];
      await fn(data);
      await c.query("update documents set data = $2, updated_at = now() where key = $1", [key, toJson(data)]);
      await notify(c, topicOf(key));
      return data;
    });
  },

  async readFile(key) {
    const { rows } = await query<{ data: Buffer }>("select data from files where key = $1", [key]);
    if (rows.length) return rows[0].data;
    return bundled(key) ? fs.readFile(bundledPath(key)).catch(() => null) : null;
  },
  async writeFile(key, data) {
    await query("insert into files (key, data) values ($1, $2) on conflict (key) do update set data = excluded.data, updated_at = now()", [key, data]);
  },
  async removeFile(key) {
    await query("delete from files where key = $1", [key]);
  },
  async renameFile(from, to) {
    if (from === to) return (await query("select 1 from files where key = $1", [from])).rows.length > 0;
    await ready();
    return transaction(async (c) => {
      const { rows } = await c.query("select 1 from files where key = $1 for update", [from]);
      if (!rows.length) return false;
      await c.query("delete from files where key = $1", [to]);
      await c.query("update files set key = $2, updated_at = now() where key = $1", [from, to]);
      return true;
    });
  },
  async fileTime(key) {
    const { rows } = await query<{ updated_at: Date }>("select updated_at from files where key = $1", [key]);
    if (rows.length) return rows[0].updated_at.getTime();
    return bundled(key) ? fs.stat(bundledPath(key)).then((s) => s.mtimeMs, () => null) : null;
  },

  async list(prefix) {
    const { rows } = await query<{ key: string }>("select key from documents where starts_with(key, $1) union select key from files where starts_with(key, $1)", [prefix]);
    return [...new Set([...rows.map((r) => r.key), ...(await bundledList(prefix))])];
  },

  async claimLease(key, owner, ttlMs) {
    const { rowCount } = await query(
      `insert into leases (key, owner, expires_at) values ($1, $2, now() + $3 * interval '1 millisecond')
       on conflict (key) do update set owner = excluded.owner, expires_at = excluded.expires_at
       where leases.owner = excluded.owner or leases.expires_at < now()`,
      [key, owner, ttlMs],
    );
    return !!rowCount;
  },
  async releaseLease(key, owner) {
    await query("delete from leases where key = $1 and owner = $2", [key, owner]);
  },
  leaseHeld: async (key) => (await query("select 1 from leases where key = $1 and expires_at > now()", [key])).rows.length > 0,

  async publish(topic) {
    await notify(pool(), topic);
  },
  subscribe: (fn) => (g.__pgLive ??= new Live()).add(fn),
};
