/** Step 10: Claude suggests three opening words (one to three words each) that the participant continues from their own memory. */
import { askClaude } from "../claude";
import type { Settings } from "../settings-defaults";
import type { Participant } from "./types";

const SCHEMA = {
  type: "object",
  properties: { openings: { type: "array", items: { type: "string" } } },
  required: ["openings"],
  additionalProperties: false,
};

/** At most three words, without blanks or trailing dots Claude may add anyway. */
const clean = (s: string) =>
  s
    .replace(/_+|…|\.{2,}/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .slice(0, 3)
    .join(" ")
    .slice(0, 40);

/** Sends the photo, the object's name and the participant's cultural identity — never their name. */
export async function suggestOpenings(cfg: Settings["story"], p: Participant, jpeg: Buffer): Promise<string[]> {
  const out = await askClaude<{ openings: string[] }>({
    model: cfg.model,
    effort: cfg.effort,
    system: cfg.system,
    schema: SCHEMA,
    content: [
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data: jpeg.toString("base64") } },
      {
        type: "text",
        text: `Object name: ${p.object.name}\n\nThe participant's cultural identity, in their words: ${p.culturalIdentity || "(not given)"}`,
      },
    ],
  });
  const openings = out.openings.map(clean).filter(Boolean).slice(0, 3);
  if (openings.length < 3) throw new Error("Claude didn't suggest three openings. Please try again.");
  return openings;
}
