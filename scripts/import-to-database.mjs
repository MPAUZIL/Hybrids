/**
 * Copies what was saved on this computer (data/ and config/settings.json) into the database.
 * Run: npm run db:import        (what is already in the database stays as it is)
 *      npm run db:import -- --overwrite
 */
import { promises as fs } from "fs";
import path from "path";
import pg from "pg";

const root = path.join(import.meta.dirname, "..");
const url = process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!url) {
  console.error("DATABASE_URL is missing in .env.local.");
  process.exit(1);
}
const conflict = process.argv.includes("--overwrite") ? "do update set data = excluded.data, updated_at = now()" : "do nothing";

const found = await fs.readdir(path.join(root, "data"), { recursive: true, withFileTypes: true }).catch(() => []);
const keys = found
  .filter((d) => d.isFile() && !d.name.startsWith(".") && !d.name.endsWith(".tmp"))
  .map((d) => path.relative(root, path.join(d.parentPath, d.name)).split(path.sep).join("/"));
keys.push("config/settings.json");

const db = new pg.Client({ connectionString: url });
await db.connect();
try {
  const { sql } = JSON.parse(await fs.readFile(path.join(root, "lib/storage/schema.json"), "utf8"));
  for (const s of sql) await db.query(s);
  let copied = 0;
  await db.query("begin");
  for (const key of keys) {
    const data = await fs.readFile(path.join(root, key));
    const json = key.endsWith(".json");
    const { rowCount } = await db.query(`insert into ${json ? "documents" : "files"} (key, data) values ($1, $2) on conflict (key) ${conflict}`, [key, json ? data.toString("utf8") : data]);
    copied += rowCount;
  }
  await db.query("commit");
  console.log(`${copied} of ${keys.length} files copied${copied < keys.length ? "; the others were already in the database" : ""}.`);
} finally {
  await db.end();
}
