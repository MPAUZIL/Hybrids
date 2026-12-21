/** Steps 12b–13: Claude names the object's features on the studio picture, one point per label, and applies corrections. */
import type Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";
import { askClaude } from "../claude";
import type { Settings } from "../settings-defaults";
import { normalizeHex } from "./images";
import { ANALYSIS_KEYS, FEATURE_CATEGORIES, LEGACY_QUESTIONS, type Participant, type PhysicalFeatures } from "./types";

const pointed = {
  type: "array",
  items: {
    type: "object",
    additionalProperties: false,
    required: ["label", "x", "y"],
    properties: { label: { type: "string" }, x: { type: "integer" }, y: { type: "integer" } },
  },
};
const colours = {
  type: "array",
  items: {
    type: "object",
    additionalProperties: false,
    required: ["label", "hex", "x", "y"],
    properties: { label: { type: "string" }, hex: { type: "string" }, x: { type: "integer" }, y: { type: "integer" } },
  },
};
const TABLE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["parts", "materials", "colours", "textures"],
  properties: { parts: pointed, materials: pointed, colours, textures: pointed },
};
const CORRECTION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["features", "reply", "move_on"],
  properties: { features: TABLE_SCHEMA, reply: { type: "string" }, move_on: { type: "boolean" } },
};

interface PointOut {
  label: string;
  x: number;
  y: number;
  hex?: string;
}
type TableOut = Record<(typeof FEATURE_CATEGORIES)[number], PointOut[]>;

const MAX_FEATURES = 12;
const clean = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 40);

/** Claude works in pixels of the picture it sees; points are stored as 0–1000 of width/height. */
interface Size {
  w: number;
  h: number;
}
const toPermille = (v: number, side: number) => Math.round(Math.min(1000, Math.max(0, (v / side) * 1000)));
const toPixels = (v: number, side: number) => Math.round((v / 1000) * side);

async function sizeOf(jpeg: Buffer): Promise<Size> {
  const m = await sharp(jpeg).metadata();
  return { w: m.width ?? 1000, h: m.height ?? 1000 };
}

const sizeNote = (s: Size) =>
  `The picture is ${s.w} × ${s.h} pixels. Give every point in pixels of this picture: 0 ≤ x ≤ ${s.w}, 0 ≤ y ≤ ${s.h}.`;

function fromOut(t: TableOut, s: Size): PhysicalFeatures {
  const out = { parts: [], materials: [], colours: [], textures: [] } as PhysicalFeatures;
  let total = 0;
  for (const cat of FEATURE_CATEGORIES) {
    for (const f of t[cat] ?? []) {
      if (!clean(f.label) || total >= MAX_FEATURES) continue;
      out[cat].push({
        label: clean(f.label),
        point: [toPermille(f.x, s.w), toPermille(f.y, s.h)],
        ...(cat === "colours" && { hex: normalizeHex(f.hex) }),
      });
      total++;
    }
  }
  return out;
}

/** The labels as Claude sees them in a correction request. */
function toOut(f: PhysicalFeatures, s: Size): TableOut {
  const list = (cat: (typeof FEATURE_CATEGORIES)[number]) =>
    f[cat].map((x) => {
      const [px, py] = x.point ?? [500, 500];
      return { label: x.label, x: toPixels(px, s.w), y: toPixels(py, s.h), ...(cat === "colours" && { hex: x.hex ?? "#888888" }) };
    });
  return { parts: list("parts"), materials: list("materials"), colours: list("colours"), textures: list("textures") };
}

const imageBlock = (jpeg: Buffer): Anthropic.ContentBlockParam => ({
  type: "image",
  source: { type: "base64", media_type: "image/jpeg", data: jpeg.toString("base64") },
});

/** What the participant told about the object: the story (step 10) and step 11, plus old answers from earlier projects. */
function toldAbout(p: Participant) {
  const parts: string[] = [];
  if (p.object.story?.text) parts.push(`A short story about a time the object is used:\n${p.object.story.text}`);
  for (const k of ANALYSIS_KEYS) if (p.object.analysis[k]?.trim()) parts.push(`${LEGACY_QUESTIONS[k]}\n${p.object.analysis[k]}`);
  return parts.join("\n\n") || "(nothing)";
}

/** First pass (step 12b) on the studio picture. Sends the picture, the object's name and what the participant told about it — not their name or identity. */
export async function analyseFeatures(cfg: Settings["features"], p: Participant, jpeg: Buffer) {
  const size = await sizeOf(jpeg);
  const out = await askClaude<TableOut>({
    model: cfg.model,
    effort: cfg.effort,
    system: cfg.system,
    schema: TABLE_SCHEMA,
    content: [
      imageBlock(jpeg),
      { type: "text", text: `${sizeNote(size)}\n\nObject name: ${p.object.name}\n\nWhat the participant told about it:\n\n${toldAbout(p)}` },
    ],
  });
  return fromOut(out, size);
}

/** A correction from the chat (step 13). */
export async function correctFeatures(cfg: Settings["features"], p: Participant, jpeg: Buffer, message: string) {
  const size = await sizeOf(jpeg);
  const out = await askClaude<{ features: TableOut; reply: string; move_on: boolean }>({
    model: cfg.model,
    effort: cfg.effort,
    system: cfg.correctionSystem,
    schema: CORRECTION_SCHEMA,
    content: [
      imageBlock(jpeg),
      {
        type: "text",
        text: `${sizeNote(size)}\n\nObject name: ${p.object.name}\n\nCurrent labels (points in pixels):\n${JSON.stringify(toOut(p.object.physicalFeatures, size), null, 1)}\n\nParticipant's message:\n${message}`,
      },
    ],
  });
  return { features: fromOut(out.features, size), reply: out.reply.trim(), moveOn: out.move_on };
}

export const featureCount = (f: PhysicalFeatures) => FEATURE_CATEGORIES.reduce((n, c) => n + f[c].length, 0);

/** True when the labels were made for the studio picture (older projects have crop boxes instead of points). */
export const hasPoints = (f: PhysicalFeatures) =>
  featureCount(f) > 0 && FEATURE_CATEGORIES.every((c) => f[c].every((x) => Array.isArray(x.point)));
