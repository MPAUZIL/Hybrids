/**
 * Method 4: Symbolic Transfer. After Ettore Sottsass's Yantra di Terracotta (1969): the participants
 * choose the symbolic and aesthetic features they want to take from each of the two identity
 * objects, then the neutral everyday object (vase, bowl or candlesticks) they are poured into. The hybrid is made as one
 * neutral ceramic object. Parameter names live here; the texts each choice adds to the image
 * prompt are in settings (editable at /admin).
 */
import type { ParamDef, Side } from "./types";

export const ID = "symbolic-transfer";

export type FeatureKind = "symbolic" | "aesthetic";

/** One thing that can be taken from an identity object. */
export interface Feature {
  kind: FeatureKind;
  label: string;
  /** For the participants: what it is and where it comes from. */
  text: string;
  /** For the image model: how it could live in a neutral ceramic object. */
  ceramic: string;
}

export interface ObjectFeatures {
  /** The everyday use, in a few words (e.g. "lighting"). */
  function: string;
  features: Feature[];
}

export interface SymbolicAnalysis {
  A: ObjectFeatures;
  B: ObjectFeatures;
}

/** The chosen features of one side are kept in the params as labels joined by this. */
export const SEP = " | ";
export const featureKey = (s: Side) => `from${s}`;
export const splitLabels = (v: unknown) => (String(v ?? "") ? String(v).split(SEP) : []);

export const FORMS = ["Sculptural", "Leaning sculptural", "Between", "Leaning functional", "Functional"] as const;

export const PARAMS: ParamDef[] = [
  {
    key: "neutral",
    control: "list",
    label: "Neutral object",
    help: "The everyday object the features are poured into.",
    kind: "fixed",
    stops: [
      { label: "Vase", prompt: "", icon: "⚱" },
      { label: "Bowl", prompt: "", icon: "◡" },
      { label: "Candlesticks", prompt: "", icon: "🕯" },
    ],
  },
  {
    key: "ceramic",
    control: "list",
    label: "Ceramic",
    help: "The object is always one neutral ceramic piece, in one colour, without the original materials and patterns.",
    kind: "fixed",
    stops: [
      { label: "Matte white", prompt: "", icon: "○" },
      { label: "Terracotta", prompt: "", icon: "◍" },
      { label: "Red glaze", prompt: "", icon: "●" },
      { label: "Blue glaze", prompt: "", icon: "●" },
      { label: "Black glaze", prompt: "", icon: "●" },
    ],
  },
  {
    key: "form",
    control: "slider",
    label: "Sculptural · functional",
    help: "From a symbolic totem with no use to a fully usable everyday object.",
    kind: "fixed",
    stops: FORMS.map((label) => ({ label, prompt: "" })),
  },
];

/** Settings keys of the texts each choice adds to the image prompt, in the order of the stops. */
export const NEUTRAL_KEYS = ["neutralVase", "neutralBowl", "neutralCandlesticks"] as const;
export const CERAMIC_KEYS = ["ceramicWhite", "ceramicTerracotta", "ceramicRed", "ceramicBlue", "ceramicBlack"] as const;
export const FORM_KEYS = ["formSculptural", "formLeaningSculptural", "formBetween", "formLeaningFunctional", "formFunctional"] as const;

export const DEFAULT_PARAMS = { neutral: 0, fromA: "", fromB: "", ceramic: 0, form: 2 };

/** The inspiration pictures (Gemini sees a few of them as a reference for the spirit only). */
export const INSPIRATION_DIR = "Yantra di Terracotta";
