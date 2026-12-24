/**
 * Method 5 (Negotiation) on the server: Claude describes where each object stands on every quality
 * (and on the ones the participants add), so Gemini can draw each version from the balance on the
 * sliders. Prompts are in settings.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { askClaude } from "../claude";
import { fill } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { dataUrlToInline, generateImage } from "../gemini";
import { getObject, objectForModel } from "./objects";
import { BALANCE_KEYS, FIXED_AXES, STOPS, axisKeys, type Axis, type Pole } from "./negotiation";
import type { Params, Side } from "./types";

const POLE = {
  type: "object",
  additionalProperties: false,
  required: ["label", "detail"],
  properties: { label: { type: "string" }, detail: { type: "string" } },
};
const AXIS = {
  type: "object",
  additionalProperties: false,
  required: ["key", "A", "B"],
  properties: { key: { type: "string", enum: FIXED_AXES.map((a) => a.key) }, A: POLE, B: POLE },
};
const ANALYSIS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["axes"],
  properties: { axes: { type: "array", items: AXIS } },
};
const CUSTOM_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["label", "A", "B"],
  properties: { label: { type: "string" }, A: POLE, B: POLE },
};

const numbered = (s: string) =>
  s
    .split("\n")
    .filter((l) => l.trim())
    .map((l, i) => `${i + 1}. ${l.trim()}`)
    .join("\n");

async function context(ids: Record<Side, string>) {
  const { negotiation: cfg } = await loadSettings();
  const [A, B, ia, ib] = await Promise.all([getObject(ids.A), getObject(ids.B), objectForModel(ids.A), objectForModel(ids.B)]);
  const system = fill(cfg.system, {
    name: cfg.name,
    principle: cfg.principle,
    rules: numbered(cfg.rules),
    axes: FIXED_AXES.map((a) => `- ${a.key} (${a.label}): ${a.question}`).join("\n"),
  });
  const objects: Anthropic.ContentBlockParam[] = [
    { type: "text", text: `Object A: ${A.name}` },
    { type: "image", source: { type: "base64", media_type: "image/jpeg", data: ia.data } },
    { type: "text", text: `Object B: ${B.name}` },
    { type: "image", source: { type: "base64", media_type: "image/jpeg", data: ib.data } },
  ];
  return { cfg, A, B, ia, ib, system, objects };
}

const clean = (p: Pole): Pole => ({ label: p.label.trim().slice(0, 60), detail: p.detail.trim().slice(0, 400) });

/** Where each object stands on every fixed quality, in the order of FIXED_AXES. */
export async function analyseAxes(ids: Record<Side, string>): Promise<Axis[]> {
  const { cfg, A, B, system, objects } = await context(ids);
  const res = await askClaude<{ axes: { key: string; A: Pole; B: Pole }[] }>({
    model: cfg.model,
    effort: cfg.effort,
    system,
    schema: ANALYSIS_SCHEMA,
    content: [...objects, { type: "text", text: fill(cfg.userTemplate, { nameA: A.name, nameB: B.name }) }],
  });
  return FIXED_AXES.flatMap((f) => {
    const a = res.axes.find((x) => x.key === f.key);
    return a ? [{ key: f.key, label: f.label, A: clean(a.A), B: clean(a.B) }] : [];
  });
}

/** A quality the participants added. */
export async function describeAxis(ids: Record<Side, string>, quality: string): Promise<Omit<Axis, "key">> {
  const { cfg, A, B, system, objects } = await context(ids);
  const res = await askClaude<{ label: string; A: Pole; B: Pole }>({
    model: cfg.model,
    effort: cfg.effort,
    system,
    schema: CUSTOM_SCHEMA,
    content: [...objects, { type: "text", text: fill(cfg.axisTemplate, { quality, nameA: A.name, nameB: B.name }) }],
  });
  return { label: (res.label.trim() || quality).slice(0, 40), A: clean(res.A), B: clean(res.B), custom: true };
}

const at = (v: unknown) => {
  const x = Math.round(Number(v));
  return Number.isFinite(x) ? Math.max(0, Math.min(STOPS - 1, x)) : 2;
};

/** One line per quality: where the balance is. */
function balanceLines(axes: Axis[], p: Params, names: Record<Side, string>, cfg: Awaited<ReturnType<typeof loadSettings>>["negotiation"]) {
  return axisKeys(p)
    .map((k) => axes.find((a) => a.key === k))
    .filter((a): a is Axis => !!a)
    .map((a) => {
      const values = {
        nameA: names.A,
        nameB: names.B,
        poleA: `${a.A.label} (${a.A.detail})`,
        poleB: `${a.B.label} (${a.B.detail})`,
      };
      return `- ${a.label}: ${fill(cfg[BALANCE_KEYS[at(p[a.key])]], values)}`;
    })
    .join("\n");
}

/** "Colour: even → leaning to Keffiyeh; Sound: new quality, set to even" */
function describeChanges(axes: Axis[], from: Params | undefined, to: Params, names: Record<Side, string>) {
  if (!from) return "(not specified)";
  const stop = (v: unknown) => ["all " + names.B, "leaning to " + names.B, "even", "leaning to " + names.A, "all " + names.A][at(v)];
  const before = axisKeys(from), after = axisKeys(to);
  const list = [...new Set([...before, ...after])].flatMap((k) => {
    const label = axes.find((a) => a.key === k)?.label || k;
    if (!before.includes(k)) return after.includes(k) ? [`${label}: new quality, set to ${stop(to[k])}`] : [];
    if (!after.includes(k)) return [`${label}: no longer negotiated`];
    const out: string[] = [];
    if (String(from[k]) !== String(to[k])) out.push(`${label}: ${stop(from[k])} → ${stop(to[k])}`);
    return out;
  });
  return list.length ? list.join("; ") : "none: make a fresh variation of the same balance";
}

export async function drawNegotiation(opts: {
  ids: Record<Side, string>;
  params: Params;
  axes: Axis[];
  previous?: string;
  fromParams?: Params;
}) {
  const { negotiation: cfg } = await loadSettings();
  const [A, B, imgA, imgB] = await Promise.all([
    getObject(opts.ids.A),
    getObject(opts.ids.B),
    objectForModel(opts.ids.A),
    objectForModel(opts.ids.B),
  ]);
  const names = { A: A.name, B: B.name };
  const text = fill(cfg.imagePrompt, {
    nameA: A.name,
    nameB: B.name,
    balance: balanceLines(opts.axes, opts.params, names, cfg),
    previous: opts.previous ? fill(cfg.previousText, { changes: describeChanges(opts.axes, opts.fromParams, opts.params, names) }) : "",
  });
  const images = [imgA, imgB, ...(opts.previous ? [dataUrlToInline(opts.previous)] : [])];
  return generateImage({ text, images, aspectRatio: "1:1" });
}
