"use client";

import type { Side, Version } from "@/lib/mechanisms/types";
import type { ScreenState } from "@/lib/phase-b/screen";
import type { MechanismSession } from "./session";

/** Vercel refuses requests over 4.5 MB. */
const MAX_BYTES = 4_000_000;

async function answer<T>(r: Response): Promise<T> {
  const j = await r.json().catch(() => ({ error: `Server error (${r.status})` }));
  if (!r.ok) throw new Error(j.error || `Server error (${r.status})`);
  return j as T;
}

/** A picture that is too large to send becomes a JPEG on white. */
async function shrink(blob: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The picture couldn't be saved."))), "image/jpeg", 0.9));
}

async function send(dataUrl: string): Promise<string> {
  let blob = await (await fetch(dataUrl)).blob();
  if (blob.size > MAX_BYTES) blob = await shrink(blob);
  const r = await fetch("/api/mechanisms/save/image", { method: "POST", headers: { "content-type": blob.type }, body: blob });
  return (await answer<{ upload: string }>(r)).upload;
}

/**
 * Saves an object with all its versions: in step B3 to the pair's bank, at /mechanisms to data/hybrids/.
 * The pictures go first, one per request, because together they are too large for one.
 */
export async function saveHybrid(
  session: MechanismSession | null,
  body: { mechanism: string; ids: Record<Side, string>; name: string; request: string; chosenId: string; analysis: unknown; versions: Version[] },
): Promise<void> {
  const versions: Version[] = [];
  for (const v of body.versions) {
    const [image, source] = await Promise.all([v.image, v.source].map((x) => (x?.startsWith("data:image/") ? send(x) : undefined)));
    versions.push({ ...v, image, source });
  }
  const r = await fetch(session ? "/api/phase-b/mechanisms" : "/api/mechanisms/save", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...body, versions, ...(session && { project: session.project, action: "product" }) }),
  });
  const j = await answer<ScreenState>(r);
  session?.onSaved(j);
}
