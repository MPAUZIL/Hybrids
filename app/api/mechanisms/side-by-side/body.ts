import type { Design } from "@/lib/mechanisms/side-by-side";

const line = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const lines = (v: unknown, count: number, max: number) => (Array.isArray(v) ? v : []).slice(0, count).map((x) => line(x, max)).filter(Boolean);

export function parseDesign(v: unknown): Design {
  const d = (v || {}) as Record<string, unknown>;
  const idea = line(d.idea, 3000);
  if (!idea) throw new Error("Missing the object.");
  return { title: line(d.title, 120), explanation: line(d.explanation, 500), joint: line(d.joint, 600), added: lines(d.added, 8, 120), idea };
}

export function parseImage(v: unknown): string {
  const s = String(v || "");
  if (!s.startsWith("data:image/")) throw new Error("Missing the object's picture.");
  return s;
}

export const parseChanges = (v: unknown) => lines(v, 5, 400);
export const parseUse = (v: unknown, max: number) => line(v, max);
