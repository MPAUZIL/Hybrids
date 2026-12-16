import type { Objects } from "./types";

const MAX_IMAGE_CHARS = 8_000_000; // ~6 MB of base64 per image

export function parseObjects(raw: unknown): Objects {
  const o = raw as Objects;
  for (const u of ["A", "B"] as const) {
    const x = o?.[u];
    if (!x || typeof x.desc !== "string" || !x.desc.trim()) throw new Error(`Participant ${u} needs a description.`);
    if (typeof x.img !== "string" || !x.img.startsWith("data:image/")) throw new Error(`Participant ${u} needs a picture.`);
    if (x.img.length > MAX_IMAGE_CHARS) throw new Error(`Participant ${u}'s picture is too large.`);
    x.name = typeof x.name === "string" ? x.name.slice(0, 80) : "";
    x.desc = x.desc.slice(0, 4000);
  }
  return o;
}
