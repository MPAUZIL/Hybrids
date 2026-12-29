/** What the screens can listen to. Only these names travel to the browser, never the data itself. Safe to import from client and server. */
export const projectTopic = (n: number) => `project:${n}`;
export const SCREEN_TOPIC = "screen";
export const SETTINGS_TOPIC = "settings";
/** The shared theme of step A4 (admin page → phones). */
export const THEME_TOPIC = "theme";
/** Sent when changes may have been missed (the connection to the database was lost): everything loads again. */
export const ALL_TOPIC = "*";

/** The topic a stored document belongs to, or null when no screen shows it. */
export function topicOf(key: string): string | null {
  const project = /^data\/project_(\d+)\/project\.json$/.exec(key);
  if (project) return projectTopic(Number(project[1]));
  if (key === "data/shared-screen.json") return SCREEN_TOPIC;
  if (key === "data/shared-theme.json") return THEME_TOPIC;
  if (key === "config/settings.json") return SETTINGS_TOPIC;
  return null;
}
