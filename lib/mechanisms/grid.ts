/**
 * Method 8: Flip and combine ("grid" in the code). A development of Method 3 (Split): one object lies over the other on the same
 * square, under a grid of strips or squares. Each cell turns over on its own and reveals the detail
 * of the hidden object behind it. The parameter names live here; texts are in settings (editable at /admin).
 */
import { CUTS } from "./split";
import type { ParamDef } from "./types";

export const ID = "grid";

export const TYPES = ["Vertical strips", "Horizontal strips", "Diagonal strips", "Squares"] as const;
export const SQUARES = 3;
export const COLOURS = ["Colour", "Black and white"] as const;
export const MIN_DENSITY = 2;
export const MAX_DENSITY = 16;

/** How many cells the grid has: n strips, or n × n squares. */
export const cellCount = (type: number, n: number) => (type === SQUARES ? n * n : n);

export const TYPE_PARAM: ParamDef = {
  key: "type",
  control: "list",
  label: "Grid",
  help: "How the square is divided. Each strip or square turns over on its own.",
  kind: "fixed",
  stops: [
    { label: "Vertical", prompt: "", icon: "▥" },
    { label: "Horizontal", prompt: "", icon: "▤" },
    { label: "Diagonal", prompt: "", icon: "▨" },
    { label: "Squares", prompt: "", icon: "▦" },
  ],
};

export const DENSITY_PARAM: ParamDef = {
  key: "density",
  control: "slider",
  label: "Density",
  help: "How many strips, or how many squares in each row and column. What is revealed stays in its place.",
  kind: "count",
  min: MIN_DENSITY,
  max: MAX_DENSITY,
};

export const COLOUR_PARAM: ParamDef = {
  key: "colour",
  control: "list",
  label: "Images",
  help: "Both objects in colour, or both in black and white. An object made from the grid follows this choice.",
  kind: "fixed",
  stops: [
    { label: "Colour", prompt: "", icon: "◉" },
    { label: "Black & white", prompt: "", icon: "◐" },
  ],
};

/** For the object Gemini makes from the grid. */
export const CUTS_PARAM: ParamDef = {
  key: "cuts",
  control: "slider",
  label: "The object: cuts",
  help: "In the object Gemini makes: does the grid stay visible as seams between pieces, or do the pieces blend into one form?",
  kind: "fixed",
  stops: CUTS.map((label) => ({ label, prompt: "" })),
};

export const DEFAULT_TYPE = SQUARES;
export const DEFAULT_DENSITY = 8;
export const DEFAULT_COLOUR = 0;
export const DEFAULT_CUTS = 1;
