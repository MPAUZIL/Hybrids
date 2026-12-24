/**
 * Method 2: Self-Organization. The components of both objects move inside a shared box;
 * a click lets chance (shake, tilt, spin, float) rearrange them, and they gather into one
 * arrangement. Gemini turns a chosen arrangement into one object, sculptural … functional.
 * The parameter names live here; texts and prompts are in settings (editable at /admin).
 */
import type { ParamDef } from "./types";

export const ID = "self-organization";

const stops = (labels: string[]) => labels.map((label) => ({ label, prompt: "" }));

export const CHANCES = ["Random", "Shake", "Tilt", "Spin", "Float"] as const;

export const PARAMS: ParamDef[] = [
  {
    key: "chance",
    control: "list",
    label: "A click…",
    help: "What a click does to the box. Random picks one each time.",
    kind: "fixed",
    stops: [
      { label: "Random", prompt: "", icon: "?" },
      { label: "Shake", prompt: "", icon: "↔" },
      { label: "Tilt", prompt: "", icon: "⟋" },
      { label: "Spin", prompt: "", icon: "↻" },
      { label: "Float", prompt: "", icon: "∘" },
    ],
  },
  {
    key: "energy",
    control: "slider",
    label: "Energy of chance",
    help: "How strongly a click moves the box.",
    kind: "fixed",
    stops: stops(["Gentle", "Calm", "Lively", "Strong", "Wild"]),
  },
];

export const DEFAULT_PARAMS = { chance: 0, energy: 2 };
/** The scale for the object Gemini makes, shown once there is an object. The first one is drawn in between. */
export const FORMS = ["Sculptural", "Leaning sculptural", "Between", "Leaning functional", "Functional"] as const;
export const FIRST_FORM = 2;

export const ENERGY = [0.4, 0.7, 1, 1.5, 2.2];
export const GRAVITY = 0.8;
/** Copies of one component a participant can put in the box. */
export const MAX_COUNT = 12;
