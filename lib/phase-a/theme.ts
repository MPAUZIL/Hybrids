/** Step A4: the shared theme that can take the place of the usual guidance. One switch for the whole app, set on the admin page. */
import { storage } from "../storage";
import type { SharedTheme } from "./types";

/** Apart from the settings: it is switched during a session, and saving the texts must not undo that. */
const KEY = "data/shared-theme.json";

export async function getTheme(): Promise<SharedTheme> {
  const s = await storage.readJson<SharedTheme>(KEY);
  return { on: !!s?.on && !!s.theme, theme: s?.theme ?? "" };
}

export async function setTheme(raw: { on?: unknown; theme?: unknown }): Promise<SharedTheme> {
  // It goes in the middle of a sentence.
  const theme = String(raw.theme ?? "").replace(/\s+/g, " ").trim().replace(/[.,;:]+$/, "").slice(0, 120);
  const next = { on: raw.on === true && !!theme, theme };
  await storage.writeJson(KEY, next);
  return next;
}

/** What participants see now: the theme, or "" for the usual guidance. */
export async function currentTheme() {
  const t = await getTheme();
  return t.on ? t.theme : "";
}
