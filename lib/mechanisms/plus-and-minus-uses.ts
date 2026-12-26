/**
 * Method 6 (Plus and Minus) on the server: what could the object be for? Claude looks at the pile
 * and suggests three uses; the pair picks one, writes their own, or leaves it to Gemini.
 */
import { askClaude } from "../claude";
import { dataUrlToInline } from "../gemini";
import { fill } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { getObject } from "./objects";
import { MAX_USE } from "./plus-and-minus";
import { describeLayers, type LayerInfo } from "./plus-and-minus-object";
import type { Side } from "./types";

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["uses"],
  properties: { uses: { type: "array", items: { type: "string" } } },
};

export async function suggestUses(opts: { ids: Record<Side, string>; arrangement: string; layers: LayerInfo[] }): Promise<string[]> {
  const { plusMinus: cfg } = await loadSettings();
  const [A, B] = await Promise.all([getObject(opts.ids.A), getObject(opts.ids.B)]);
  const names = { A: A.name, B: B.name };
  const img = dataUrlToInline(opts.arrangement);
  const { uses } = await askClaude<{ uses: string[] }>({
    model: cfg.model,
    // The pair is waiting in front of the screen, and this is a small question.
    effort: "low",
    system: fill(cfg.usesSystem, { nameA: A.name, nameB: B.name }),
    schema: SCHEMA,
    content: [
      { type: "image", source: { type: "base64", media_type: img.mime as "image/jpeg", data: img.data } },
      { type: "text", text: `The layers from top to bottom: ${describeLayers(opts.layers, names)}. Suggest three uses.` },
    ],
  });
  const clean = [...new Set(uses.map((u) => u.trim().slice(0, MAX_USE)).filter(Boolean))].slice(0, 3);
  if (!clean.length) throw new Error("Claude did not suggest a use.");
  return clean;
}
