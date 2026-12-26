/**
 * Method 7: Side by Side, after the ready-mades of Achille and Pier Giacomo Castiglioni. Two whole
 * objects are joined into a third one, and the joint stays visible. The pair picks one of three
 * alternatives (or writes a use of their own) and develops its use in three rounds. Texts and
 * prompts are in settings (editable at /admin).
 */
export const ID = "side-by-side";

/** Rounds of changes for the whole work, whichever alternative they are spent on. */
export const MAX_ROUNDS = 3;
/** Alternatives the pair can add by writing a use, and how long the use can be. */
export const MAX_OWN = 3;
export const MAX_OWN_LENGTH = 200;
/** Positions on a slider. */
export const SLIDER_STEPS = 5;

/** One object as Claude designed it. */
export interface Design {
  title: string;
  /** One sentence for the pair: what it is for. */
  explanation: string;
  /** How the two objects are joined. */
  joint: string;
  /** Parts that belong to neither object, e.g. "a steel rod". */
  added: string[];
  /** The physical object in words, for Gemini. */
  idea: string;
}

/** One control over the use of the object. `value` is where the object is now. */
export interface Dial {
  kind: "slider" | "choice";
  label: string;
  /** slider: the names of its two ends. choice: 3–4 answers. */
  options: string[];
  value: number;
}

/** A change in words, for Claude, Gemini and the saved file. */
export function describeChange(d: Dial, to: number): string {
  if (d.kind === "choice") return `${d.label} From "${d.options[d.value]}" to "${d.options[to]}".`;
  const [low, high] = d.options;
  const place = (v: number) => `${v + 1} of ${SLIDER_STEPS}`;
  return `${d.label}: towards "${to > d.value ? high : low}" (on a scale from 1 = "${low}" to ${SLIDER_STEPS} = "${high}": from ${place(d.value)} to ${place(to)}).`;
}
