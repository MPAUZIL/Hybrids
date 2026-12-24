/**
 * Method 5: Negotiation. The pair negotiates the hybrid on sliders: each slider is one general
 * quality (form, colour, material…) running from Participant 2's object (left) to Participant 1's
 * object (right). Claude describes where each object stands on every quality; the participants
 * can add sliders of their own.
 * The fixed qualities live here (after the object-mapping board); the texts are in settings.
 */
import type { Params } from "./types";

export const ID = "negotiation";

/** One quality as Claude described it for the pair. */
export interface Axis {
  key: string;
  label: string;
  /** Where each object stands on this quality. */
  A: Pole;
  B: Pole;
  /** Added by the participants. */
  custom?: boolean;
}

export interface Pole {
  /** 1–4 words, shown at the end of the slider. */
  label: string;
  /** One sentence for the image model. */
  detail: string;
}

/** The fixed qualities, and what Claude should look at for each (from the object-mapping board). */
export const FIXED_AXES: { key: string; label: string; question: string }[] = [
  { key: "form", label: "Form", question: "Shapes, silhouette, proportions, rhythm and ornament." },
  { key: "colour", label: "Colour", question: "Its colours and colour tendency: palette, contrast, finish." },
  { key: "material", label: "Material", question: "What it is made of, and the texture and weight of that material." },
  { key: "making", label: "Making", question: "How it is made: industrial production, handwork or a mix; precise or irregular." },
  { key: "use", label: "Use", question: "What it is for and how it is used: the gesture, the action, the moment." },
  { key: "users", label: "Users", question: "Who uses it: one person or several together; private or shared; who may be left out." },
  { key: "placement", label: "Placement", question: "Where and how it is: standing, hanging, worn, held, lying; on the body, a table, a wall, outside." },
  { key: "meaning", label: "Meaning", question: "Its symbolic role, the cultural tradition it belongs to and the story it tells." },
];

/** Stops of every slider: 0 = all Participant 2's object (B, left) … 4 = all Participant 1's object (A, right). */
export const STOPS = 5;
export const MIDDLE = 2;
export const MAX_CUSTOM = 3;

/** The axes a version uses are kept in its params as keys joined by this. */
export const SEP = "|";
export const axisKeys = (p: Params) => (String(p.axes ?? "") ? String(p.axes).split(SEP) : []);

export function initialParams(): Params {
  return {
    axes: FIXED_AXES.map((a) => a.key).join(SEP),
    ...Object.fromEntries(FIXED_AXES.map((a) => [a.key, MIDDLE])),
  };
}

/** The qualities where two settings differ (a slider moved, added or removed). */
export function changedAxes(from: Params, to: Params): string[] {
  const a = axisKeys(from), b = axisKeys(to);
  const keys = [...new Set([...a, ...b])];
  return keys.filter(
    (k) =>
      a.includes(k) !== b.includes(k) ||
      String(from[k]) !== String(to[k]),
  );
}

/** Settings keys of the texts for each stop, B → A. */
export const BALANCE_KEYS = ["balance0", "balance1", "balance2", "balance3", "balance4"] as const;
