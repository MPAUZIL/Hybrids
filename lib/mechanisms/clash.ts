/**
 * Mechanism 1: Clash. Background (for Claude, not shown): Andrea Branzi's Animali Domestici.
 * The slider definitions and the words each slider stop adds to the image prompt live here.
 * The texts participants read and the Claude / Gemini prompts are in settings (editable at /admin).
 */
import type { ParamDef } from "./types";

export const ID = "clash";

export const PARAMS: ParamDef[] = [
  {
    key: "base",
    label: "Base object",
    help: "Whose object carries the structure. Chosen by clicking one of the two objects.",
    kind: "base",
    core: true,
  },
  {
    key: "feature",
    control: "list",
    label: "Feature from the other object",
    help: "The distinctive component brought in from the second object.",
    kind: "donorFeatures",
    core: true,
  },
  {
    key: "action",
    control: "list",
    label: "Action",
    help: "How the feature enters the base.",
    kind: "fixed",
    core: true,
    stops: [
      {
        label: "Add",
        icon: "＋",
        prompt:
          "ADD the feature to the base as an extra component, attached at the connection place. Nothing of the base is removed.",
      },
      {
        label: "Overlay",
        icon: "⧉",
        prompt:
          "OVERLAY the feature on the connection place: it wraps, covers or sheathes that part, which stays underneath and keeps its shape.",
      },
      {
        label: "Replace",
        icon: "⇄",
        prompt:
          "REPLACE the connection place with the feature: that part of the base is removed and the feature takes over its position and its structural role.",
      },
    ],
  },
  {
    key: "place",
    control: "list",
    label: "Connection place",
    help: "Where on the base the feature joins.",
    kind: "baseParts",
    core: true,
  },
  {
    key: "scale",
    control: "slider",
    label: "Scale of the feature",
    help: "From a small detail to an element that takes over.",
    kind: "fixed",
    stops: [
      { label: "Detail", prompt: "The feature is small: a discreet detail." },
      { label: "Small", prompt: "The feature is small but clearly visible." },
      { label: "Balanced", prompt: "The feature and the base have similar visual weight." },
      { label: "Large", prompt: "The feature is large and draws the eye first." },
      { label: "Dominant", prompt: "The feature is dominant and takes over most of the object's volume." },
    ],
  },
  {
    key: "contrast",
    control: "list",
    label: "Contrast",
    help: "Does the feature keep its own material and colour, or adapt to the base?",
    kind: "fixed",
    stops: [
      { label: "Adapted", prompt: "The feature is remade in the base's material and colour; only its form is kept." },
      { label: "Soft", prompt: "The feature partly takes on the base's colour, keeping its own form and texture." },
      { label: "Distinct", prompt: "The feature keeps its own material and colour." },
      { label: "Strong", prompt: "The feature keeps its own material, colour and texture, clearly contrasting with the base." },
      {
        label: "Clash",
        prompt:
          "Maximum contrast: the feature keeps its original material, colour and texture completely, as a foreign body set against the base, like a raw tree branch in industrial furniture.",
      },
    ],
  },
  {
    key: "finish",
    control: "slider",
    label: "Finish of the joint",
    help: "From raw and as-found to cleanly made.",
    kind: "fixed",
    stops: [
      { label: "Raw", prompt: "The feature looks raw, irregular and as-found; the joint is rough and honest." },
      { label: "Natural", prompt: "The feature is kept close to its natural, irregular state; simple joints." },
      { label: "Crafted", prompt: "The feature is trimmed and fitted by hand; visible craft joints." },
      { label: "Refined", prompt: "The feature is carefully cut and fitted; neat joints." },
      { label: "Industrial", prompt: "The feature is precisely machined and fitted with industrial precision." },
    ],
  },
  {
    key: "func",
    control: "slider",
    label: "Function of the base",
    help: "How much the base object still works as itself.",
    kind: "fixed",
    stops: [
      { label: "Sculptural", prompt: "The base's function may be given up; the object becomes sculptural." },
      { label: "Symbolic", prompt: "The base's function is suggested rather than usable." },
      { label: "Partly usable", prompt: "The base still works, with some compromise." },
      { label: "Usable", prompt: "The base stays usable for its original purpose." },
      { label: "Fully usable", prompt: "The base stays fully and comfortably usable for its original purpose." },
    ],
  },
  {
    key: "order",
    control: "list",
    label: "Arrangement",
    help: "Ordered and symmetric, or irregular and organic.",
    kind: "fixed",
    stops: [
      { label: "Symmetric", prompt: "The feature is placed with strict symmetry and order." },
      { label: "Ordered", prompt: "The feature follows a regular rhythm." },
      { label: "Loose", prompt: "The feature is loosely arranged." },
      { label: "Irregular", prompt: "The feature is placed irregularly and asymmetrically." },
      { label: "Organic", prompt: "The feature grows organically and unpredictably, like branches." },
    ],
  },
];
