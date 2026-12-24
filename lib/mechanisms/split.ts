/**
 * Method 3: Split. After the split-page books (Andrea Branzi's "Il libro degli omini"):
 * both objects are on the same square, the square is cut into strips, and each strip flips on its
 * own, so its band shows one object or the other. The parameter names live here; texts are in
 * settings (editable at /admin).
 */
import type { ParamDef } from "./types";

export const ID = "split";

export const IMAGES = ["Original", "Line drawing"] as const;
export const FITS = ["Whole object", "Same height"] as const;

export const PARAMS: ParamDef[] = [
  {
    key: "pages",
    control: "slider",
    label: "Cuts: strips",
    help: "Into how many strips the square is cut. Each strip flips, moves sideways and changes place on its own.",
    kind: "count",
    min: 2,
    max: 20,
  },
  {
    key: "images",
    control: "list",
    label: "Images",
    help: "Original: the cutouts as they are. Line drawing: each object redrawn as a few bold black lines.",
    kind: "fixed",
    stops: [
      { label: "Original", prompt: "", icon: "◐" },
      { label: "Line drawing", prompt: "", icon: "∿" },
    ],
  },
  {
    key: "fit",
    control: "list",
    label: "In the square",
    help: "Whole object: each as large as it fits. Same height: both equally tall, so their tops and bottoms meet (nothing is cropped).",
    kind: "fixed",
    stops: [
      { label: "Whole object", prompt: "", icon: "▢" },
      { label: "Same height", prompt: "", icon: "↕" },
    ],
  },
];

/** For the object Gemini makes from the strips. */
export const CUTS = ["Seams", "·", "Between", "·", "Blended"] as const;
export const CUTS_NAMES = ["Visible seams", "Leaning to seams", "Between", "Leaning to blended", "Blended into one"] as const;
export const OUTPUTS = ["Photo", "Line drawing"] as const;
/** The scale over the object, as in Method 2; the first object is made in between. */
export const FORMS = ["Sculptural", "Leaning sculptural", "Between", "Leaning functional", "Functional"] as const;
export const FIRST_FORM = 2;

export const OBJECT_PARAMS: ParamDef[] = [
  {
    key: "cuts",
    control: "slider",
    label: "The object: cuts",
    help: "In the object Gemini makes: do the cuts stay visible as seams between layers, or do the bands blend into one form?",
    kind: "fixed",
    stops: CUTS.map((label) => ({ label, prompt: "" })),
  },
  {
    key: "output",
    control: "list",
    label: "The object as",
    help: "A photo of a real object, or a line drawing like the book's (with line drawings only).",
    kind: "fixed",
    stops: [
      { label: "Photo", prompt: "", icon: "◐" },
      { label: "Line drawing", prompt: "", icon: "∿" },
    ],
  },
];

/** How far a strip can be pushed sideways, as a share of the square's width. */
export const MAX_SHIFT = 0.5;

export const DEFAULT_PARAMS = { pages: 3, images: 0, fit: 1, cuts: 1, output: 0 };
