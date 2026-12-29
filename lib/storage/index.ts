/**
 * Everything the app saves goes through here: Postgres when DATABASE_URL is set, otherwise this computer's disk.
 * Keys are the same in both, so a project saved on disk can be copied into the database as it is (npm run db:import).
 * Server only.
 */
import { randomUUID } from "crypto";
import { disk } from "./disk";
import { postgres } from "./postgres";
import type { Backend } from "./types";

export const usesDatabase = () => !!(process.env.DATABASE_URL || process.env.POSTGRES_URL);

function backend(): Backend {
  if (usesDatabase()) return postgres;
  // Vercel's disk is read-only and not shared: say so instead of losing what people write.
  if (process.env.VERCEL) throw new Error("No database is connected. Add a Postgres database to this project on Vercel and deploy again.");
  return disk;
}

/** Always the backend of this moment, so it is chosen when it is used and not during the build. */
export const storage = new Proxy({} as Backend, { get: (_t, name) => backend()[name as keyof Backend] });

// ---------- jobs that must run once, whichever server got the request ----------

const TTL = 45_000;
const RENEW = 10_000;

/** Takes the job, or returns null when it is already running somewhere. Renewed while this server lives, so a crash frees it within a minute. */
export async function claim(key: string): Promise<(() => Promise<void>) | null> {
  const owner = randomUUID();
  if (!(await storage.claimLease(key, owner, TTL))) return null;
  const timer = setInterval(() => storage.claimLease(key, owner, TTL).catch((e) => console.warn(`[storage] could not renew ${key}:`, e.message)), RENEW);
  return async () => {
    clearInterval(timer);
    await storage.releaseLease(key, owner);
  };
}

/** Runs `work` unless it is running already; then waits for that one to end. Check inside `work` whether it is still needed. */
export async function runOnce(key: string, work: () => Promise<void>, maxWaitMs = 170_000) {
  const release = await claim(key);
  if (release) {
    try {
      await work();
    } finally {
      await release();
    }
    return;
  }
  const until = Date.now() + maxWaitMs;
  while (Date.now() < until && (await storage.leaseHeld(key))) await new Promise((r) => setTimeout(r, 700));
}
