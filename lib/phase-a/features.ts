import type Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";
import { askClaude } from "../claude";
import type { Settings } from "../settings-defaults";
import { normalizeHex } from "./images";
import { ANALYSIS_KEYS, FEATURE_CATEGORIES, type Box, type Participant, type PhysicalFeatures } from "./types";

const boxed = {
  type: "array",
  items: {
    type: "object",
    additionalProperties: false,
    required: ["label", "x0", "y0", "x1", "y1"],
    properties: {
      label: { type: "string" },
      x0: { type: "integer" },
      y0: { type: "integer" },
      x1: { type: "integer" },
      y1: { type: "integer" },
    },
  },
};
const colours = {
  type: "array",
  items: {
    type: "object",
    additionalProperties: false,
    required: ["label", "hex"],
    properties: { label: { type: "string" }, hex: { type: "string" } },
  },
};
const TABLE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["parts", "materials", "colours", "textures"],
  properties: { parts: boxed, materials: boxed, colours, textures: boxed },
};
const CORRECTION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["features", "reply", "move_on"],
  properties: { features: TABLE_SCHEMA, reply: { type: "string" }, move_on: { type: "boolean" } },
};

interface BoxedOut {
  label: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
interface TableOut {
  parts: BoxedOut[];
  materials: BoxedOut[];
  colours: { label: string; hex: string }[];
  textures: BoxedOut[];
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 40);

/** Claude works in pixels of the photo it sees; we store boxes as 0–1000 of width/height so they don't depend on image size. */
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
  `The photo is ${s.w} × ${s.h} pixels. Give every box in pixels of this photo: 0 ≤ x0 < x1 ≤ ${s.w}, 0 ≤ y0 < y1 ≤ ${s.h}.`;

function fromOut(t: TableOut, s: Size): PhysicalFeatures {
  const boxes = (list: BoxedOut[]) =>
    list
      .filter((f) => clean(f.label))
      .slice(0, 8)
      .map((f) => ({
        label: clean(f.label),
        box: [toPermille(f.x0, s.w), toPermille(f.y0, s.h), toPermille(f.x1, s.w), toPermille(f.y1, s.h)] as Box,
      }));
  return {
    parts: boxes(t.parts),
    materials: boxes(t.materials),
    colours: t.colours
      .filter((c) => clean(c.label))
      .slice(0, 8)
      .map((c) => ({ label: clean(c.label), hex: normalizeHex(c.hex) })),
    textures: boxes(t.textures),
  };
}

/** The table as Claude sees it in a correction request (no thumbnail URLs). */
function toOut(f: PhysicalFeatures, s: Size): TableOut {
  const boxes = (cat: "parts" | "materials" | "textures") =>
    f[cat].map((x) => {
      const [x0, y0, x1, y1] = x.box ?? [0, 0, 1000, 1000];
      return { label: x.label, x0: toPixels(x0, s.w), y0: toPixels(y0, s.h), x1: toPixels(x1, s.w), y1: toPixels(y1, s.h) };
    });
  return {
    parts: boxes("parts"),
    materials: boxes("materials"),
    colours: f.colours.map((c) => ({ label: c.label, hex: c.hex ?? "#888888" })),
    textures: boxes("textures"),
  };
}

const imageBlock = (jpeg: Buffer): Anthropic.ContentBlockParam => ({
  type: "image",
  source: { type: "base64", media_type: "image/jpeg", data: jpeg.toString("base64") },
});

/** First pass (step 16). Only the photo, the object's name and the six answers are sent — not the participant's name or identity. */
export async function analyseFeatures(cfg: Settings["features"], p: Participant, jpeg: Buffer, questions: string[]) {
  const size = await sizeOf(jpeg);
  const answers = ANALYSIS_KEYS.map((k, i) => `${questions[i]}\n${p.object.analysis[k] || "(no answer)"}`).join("\n\n");
  const out = await askClaude<TableOut>({
    model: cfg.model,
    effort: cfg.effort,
    system: cfg.system,
    schema: TABLE_SCHEMA,
    content: [
      imageBlock(jpeg),
      { type: "text", text: `${sizeNote(size)}\n\nObject name: ${p.object.name}\n\nThe participant's answers about it:\n\n${answers}` },
    ],
  });
  return fromOut(out, size);
}

/** A correction from the chat (step 17). */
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
        text: `${sizeNote(size)}\n\nObject name: ${p.object.name}\n\nCurrent table (boxes in pixels):\n${JSON.stringify(toOut(p.object.physicalFeatures, size), null, 1)}\n\nParticipant's message:\n${message}`,
      },
    ],
  });
  return { features: fromOut(out.features, size), reply: out.reply.trim(), moveOn: out.move_on };
}

export const featureCount = (f: PhysicalFeatures) => FEATURE_CATEGORIES.reduce((n, c) => n + f[c].length, 0);
