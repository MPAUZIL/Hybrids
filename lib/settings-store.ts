import { promises as fs } from "fs";
import path from "path";
import { DEFAULT_SETTINGS, mergeSettings, type Settings } from "./settings-defaults";

const FILE = path.join(process.cwd(), "config", "settings.json");

export async function loadSettings(): Promise<Settings> {
  try {
    return mergeSettings(JSON.parse(await fs.readFile(FILE, "utf8")));
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export async function saveSettings(raw: unknown): Promise<Settings> {
  const s = mergeSettings(raw);
  s.questions.count = Math.min(12, Math.max(1, Math.round(s.questions.count) || 6));
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(s, null, 2), "utf8");
  return s;
}

/** True when the request may read/change admin settings. Open when ADMIN_PASSWORD is not set. */
export function isAdmin(req: Request) {
  const pw = process.env.ADMIN_PASSWORD;
  return !pw || req.headers.get("x-admin-password") === pw;
}
