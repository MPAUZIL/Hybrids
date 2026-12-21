/** Step 10: Claude drafts the start of a story with blanks (____) that the participant fills in from their own memory. */
import { askClaude } from "../claude";
import type { Settings } from "../settings-defaults";
import type { Participant } from "./types";

/** How a blank looks in the story box. */
const BLANK = "_".repeat(18);

const STORY_SCHEMA = {
  type: "object",
  properties: { story: { type: "string" } },
  required: ["story"],
  additionalProperties: false,
};

/** Sends the photo, the object's name and the participant's cultural identity — never their name. */
export async function draftStory(cfg: Settings["story"], p: Participant, jpeg: Buffer) {
  const out = await askClaude<{ story: string }>({
    model: cfg.model,
    effort: cfg.effort,
    system: cfg.system,
    schema: STORY_SCHEMA,
    content: [
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data: jpeg.toString("base64") } },
      {
        type: "text",
        text: `Object name: ${p.object.name}\n\nThe participant's cultural identity, in their words: ${p.culturalIdentity || "(not given)"}`,
      },
    ],
  });
  // Every blank becomes one long line, whatever Claude used (___, _____, …), to leave visible room for writing.
  return out.story.replace(/\s*_{3,}\s*/g, " " + BLANK + " ").replace(/ ([.,;:!?])/g, "$1").trim().slice(0, 1500);
}
