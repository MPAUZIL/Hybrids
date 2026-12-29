/**
 * Method 4 (Symbolic Transfer) on the server: Claude finds the symbolic and aesthetic features of
 * both objects; Gemini makes each version as one neutral
 * ceramic object with the chosen features poured into it. Prompts are in settings.
 */
import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import { askClaude } from "../claude";
import { fill } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { dataUrlToInline, generateImage, type InlineImage } from "../gemini";
import { getObject, objectForModel, storyOf } from "./objects";
import {
  CERAMIC_KEYS, FORM_KEYS, INSPIRATION_DIR, NEUTRAL_KEYS, PARAMS, featureKey, splitLabels,
  type Feature, type SymbolicAnalysis,
} from "./symbolic-transfer";
import type { Params, Side } from "./types";

const FEATURES = {
  type: "object",
  additionalProperties: false,
  required: ["function", "features"],
  properties: {
    function: { type: "string" },
    features: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "label", "text", "ceramic"],
        properties: {
          kind: { type: "string", enum: ["symbolic", "aesthetic"] },
          label: { type: "string" },
          text: { type: "string" },
          ceramic: { type: "string" },
        },
      },
    },
  },
};
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["A", "B"],
  properties: { A: FEATURES, B: FEATURES },
};

export async function analyseFeatures(ids: Record<Side, string>): Promise<SymbolicAnalysis> {
  const { symbolicTransfer: cfg } = await loadSettings();
  const [oa, ob, ia, ib, sa, sb] = await Promise.all([getObject(ids.A), getObject(ids.B), objectForModel(ids.A), objectForModel(ids.B), storyOf(ids.A), storyOf(ids.B)]);
  const told = (name: string, story: string) => (story ? [{ type: "text" as const, text: fill(cfg.storyText, { name, story }) }] : []);
  const res = await askClaude<SymbolicAnalysis>({
    model: cfg.model,
    effort: cfg.effort,
    system: fill(cfg.system, {
      name: cfg.name,
      inspiration: cfg.inspiration,
      principle: cfg.principle,
      rules: cfg.rules
        .split("\n")
        .filter((l) => l.trim())
        .map((l, i) => `${i + 1}. ${l.trim()}`)
        .join("\n"),
    }),
    schema: SCHEMA,
    content: [
      { type: "text", text: `Object A: ${oa.name}` },
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data: ia.data } },
      ...told(oa.name, sa),
      { type: "text", text: `Object B: ${ob.name}` },
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data: ib.data } },
      ...told(ob.name, sb),
      { type: "text", text: fill(cfg.userTemplate, { nameA: oa.name, nameB: ob.name }) },
    ],
  });
  // Unique labels (they are kept joined by SEP), at most 4 of each kind.
  for (const s of ["A", "B"] as Side[]) {
    const seen = new Set<string>();
    const ok = res[s].features.filter((f) => {
      f.label = f.label.replaceAll("|", "/").trim();
      return f.label && !seen.has(f.label) && seen.add(f.label);
    });
    res[s].features = (["symbolic", "aesthetic"] as const).flatMap((k) => ok.filter((f) => f.kind === k).slice(0, 4));
  }
  return res;
}

let inspiration: Promise<InlineImage[]> | null = null;
/** Up to 3 of the larger pictures in mechanisms/Yantra di Terracotta (the small ones are thumbnails). */
function inspirationImages(): Promise<InlineImage[]> {
  inspiration ??= (async () => {
    const dir = path.join(process.cwd(), "mechanisms", INSPIRATION_DIR);
    const files = (await fs.readdir(dir).catch(() => [] as string[])).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
    const big: string[] = [];
    for (const f of files) if ((await fs.stat(path.join(dir, f))).size > 40_000) big.push(f);
    return Promise.all(
      big.slice(0, 3).map(async (f) => {
        const jpg = await sharp(path.join(dir, f))
          .flatten({ background: "#ffffff" })
          .resize({ width: 768, height: 768, fit: "inside", withoutEnlargement: true })
          .jpeg({ quality: 85 })
          .toBuffer();
        return { mime: "image/jpeg", data: jpg.toString("base64") };
      }),
    );
  })().catch((e) => {
    inspiration = null;
    throw e;
  });
  return inspiration;
}

const at = (v: unknown, n: number, fallback = 0) => {
  const x = Math.round(Number(v));
  return Number.isFinite(x) ? Math.max(0, Math.min(n - 1, x)) : fallback;
};

/** "Ceramic: Matte white → Terracotta; From Keffiyeh: protection → protection, fringe" */
function describeChanges(from: Params | undefined, to: Params, names: Record<Side, string>) {
  if (!from) return "(not specified)";
  const list = PARAMS.filter((d) => String(from[d.key]) !== String(to[d.key])).map((d) => {
    const label = (v: unknown) => (d.kind === "fixed" ? d.stops![at(v, d.stops!.length)].label : String(v));
    return `${d.label}: ${label(from[d.key])} → ${label(to[d.key])}`;
  });
  for (const s of ["A", "B"] as Side[]) {
    const k = featureKey(s);
    if (String(from[k] ?? "") !== String(to[k] ?? ""))
      list.push(`From the ${names[s]}: ${splitLabels(from[k]).join(", ") || "nothing"} → ${splitLabels(to[k]).join(", ") || "nothing"}`);
  }
  return list.length ? list.join("; ") : "none: make a fresh variation of the same settings";
}

export async function drawSymbolic(opts: {
  ids: Record<Side, string>;
  params: Params;
  /** The chosen features of each object, from the analysis (which stays in the browser). */
  features: Record<Side, Feature[]>;
  previous?: string;
  fromParams?: Params;
}) {
  const { symbolicTransfer: cfg } = await loadSettings();
  const p = opts.params;
  const [A, B, imgA, imgB] = await Promise.all([
    getObject(opts.ids.A),
    getObject(opts.ids.B),
    objectForModel(opts.ids.A),
    objectForModel(opts.ids.B),
  ]);
  const names = { A: A.name, B: B.name };
  const list = (fs: Feature[]) =>
    fs.length
      ? fs.map((f) => `- ${f.label} (${f.kind === "aesthetic" ? "aesthetic" : "symbolic"}): ${f.text} ${f.ceramic}`).join("\n")
      : cfg.nothingText;
  const refs = cfg.sendInspiration ? await inspirationImages().catch(() => []) : [];
  const text = fill(cfg.imagePrompt, {
    neutral: cfg[NEUTRAL_KEYS[at(p.neutral, 3)]],
    nameA: A.name,
    nameB: B.name,
    fromA: list(opts.features.A),
    fromB: list(opts.features.B),
    ceramic: cfg[CERAMIC_KEYS[at(p.ceramic, 5)]],
    form: cfg[FORM_KEYS[at(p.form, 5, 2)]],
    references: refs.length
      ? fill(cfg.referencesText, { images: refs.length === 1 ? "Image 3" : `Images 3 to ${refs.length + 2}` })
      : "",
    previous: opts.previous ? fill(cfg.previousText, { changes: describeChanges(opts.fromParams, p, names) }) : "",
  });
  const images = [imgA, imgB, ...refs, ...(opts.previous ? [dataUrlToInline(opts.previous)] : [])];
  return generateImage({ text, images, aspectRatio: "1:1" });
}
