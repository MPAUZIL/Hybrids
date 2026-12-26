import { MAX_SHEETS } from "@/lib/mechanisms/plus-and-minus";
import type { LayerInfo } from "@/lib/mechanisms/plus-and-minus-object";
import { parseIds } from "../http";

/** The pile as the screen sends it: its picture and its sheets from top to bottom. */
export function parsePile(body: Record<string, unknown>) {
  const arrangement = String(body.arrangement || "");
  if (!arrangement.startsWith("data:image/")) throw new Error("Missing the pile.");
  const layers: LayerInfo[] = (Array.isArray(body.layers) ? body.layers : []).slice(0, MAX_SHEETS).map((l: LayerInfo) => ({
    side: l?.side === "A" ? "A" : "B",
    name: String(l?.name || ""),
    whole: l?.whole === true,
    scale: Number(l?.scale) || 1,
  }));
  if (!layers.some((l) => l.side === "A") || !layers.some((l) => l.side === "B")) throw new Error("Use at least one sheet from each object.");
  return { ids: parseIds(body.ids), arrangement, layers };
}
