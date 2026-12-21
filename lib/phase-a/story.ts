/** Step 10: Claude drafts an example story that the participant then changes to tell their own memory. */
import { askClaude } from "../claude";
import type { Settings } from "../settings-defaults";
import type { Participant } from "./types";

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
  return out.story.trim().slice(0, 1500);
}
