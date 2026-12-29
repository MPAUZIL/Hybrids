import { DEFAULT_SETTINGS, mergeSettings, type Settings } from "./settings-defaults";
import { storage } from "./storage";

/** In the database once saved on /admin; until then config/settings.json, which comes with the code. */
const KEY = "config/settings.json";

export async function loadSettings(): Promise<Settings> {
  const saved = await storage.readJson(KEY);
  return saved ? mergeSettings(saved) : structuredClone(DEFAULT_SETTINGS);
}

export async function saveSettings(raw: unknown): Promise<Settings> {
  const s = mergeSettings(raw);
  s.questions.count = Math.min(12, Math.max(1, Math.round(s.questions.count) || 6));
  await storage.writeJson(KEY, s);
  return s;
}

/** True when the request may read/change admin settings. Without ADMIN_PASSWORD it is open on this computer and closed online. */
export function isAdmin(req: Request) {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw) return !process.env.VERCEL;
  return req.headers.get("x-admin-password") === pw;
}
