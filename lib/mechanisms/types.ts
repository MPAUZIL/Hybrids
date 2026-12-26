/** Shared shapes for hybrid mechanisms. Safe to import from client and server. */

export type Side = "A" | "B";

/** An identity object prepared for the mechanisms: a transparent cutout. */
export interface MechObject {
  id: string;
  name: string;
  /** Served URL of the transparent PNG. */
  url: string;
}

/** What Claude found in each object: where things can connect, and what can be taken. */
export interface ObjectAnalysis {
  /** Structural components of the object (connection places when it is the base). */
  parts: string[];
  /** Distinctive features that can be transplanted into the other object. */
  features: string[];
}

/** One slider (or a row of choices) the participants can move. */
export interface ParamDef {
  key: string;
  label: string;
  help: string;
  /**
   * fixed: the stops are listed here.
   * baseParts / donorFeatures: the stops come from the object analysis.
   * base: A or B.
   * count: a number between min and max.
   * meanings: the stops are the source object's meanings (Method 4).
   */
  kind: "fixed" | "baseParts" | "donorFeatures" | "base" | "count" | "meanings";
  stops?: { label: string; prompt: string; icon?: string }[];
  /**
   * How it is shown: a list of choices (for things that are not "more or less" of something)
   * or a vertical slider (for a scale). The base object is chosen by clicking the objects.
   */
  control?: "list" | "slider";
  min?: number;
  max?: number;
  /** Shown before the participants choose an alternative too (the core ones). */
  core?: boolean;
}

/** Values of all parameters. Choice params hold a label; the rest an index or a number. */
export type Params = Record<string, string | number>;

export interface Variation {
  title: string;
  description: string;
  params: Params;
  /** Claude's design idea, passed to the image model. */
  idea: string;
}

export interface Version {
  id: string;
  /** "alt-1".."alt-4" for the first alternatives, then "v2", "v3"… */
  label: string;
  title: string;
  description: string;
  params: Params;
  idea: string;
  image?: string;
  /** Method 2: the arrangement in the box that the object was made from. */
  source?: string;
  error?: string;
}

/** Method 2: one component of an object, drawn alone as a transparent cutout. */
export interface Component {
  name: string;
  look: string;
  /** How many copies go into the frame. */
  count: number;
  /** Longest side relative to the whole object (0–1). */
  size: number;
  url: string;
}

/** Method 6: one part of an object, drawn flat like a print, as a transparent cutout. */
export type FlatPart = Omit<Component, "count">;
