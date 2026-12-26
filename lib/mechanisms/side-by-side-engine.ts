/**
 * Method 7 (Side by Side) on the server. Claude designs the objects (what each is for, how the two
 * objects are joined, what had to be added), prepares the controls over the use, and turns the
 * pair's changes into a new design; Gemini draws, and Claude checks every picture before it is shown. Prompts are in settings (editable at /admin).
 */
import type Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";
import { askClaude } from "../claude";
import { dataUrlToInline, generateImage, type InlineImage } from "../gemini";
import { fill } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { getObject, objectForModel } from "./objects";
import { objectCard, openObjectForModel } from "./open-view";
import { SLIDER_STEPS, type Design, type Dial } from "./side-by-side";
import type { Side } from "./types";

type Ids = Record<Side, string>;

const text = { type: "string" };
const obj = (properties: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
const list = (items: unknown) => ({ type: "array", items });

const DESIGN = obj({ title: text, explanation: text, joint: text, added: list(text), idea: text });
// Named fields, not lists: a list can come back too short, and the screen needs all of them.
const ALTERNATIVES = obj({ first: DESIGN, second: DESIGN, third: DESIGN });
const now = { type: "integer" };
const SLIDER = obj({ label: text, low: text, high: text, now });
const QUESTION = obj({ label: text, option1: text, option2: text, option3: text, option4: text, now });
const DIALS = obj({ slider1: SLIDER, slider2: SLIDER, slider3: SLIDER, question1: QUESTION, question2: QUESTION });
type SliderAnswer = { label: string; low: string; high: string; now: number };
type QuestionAnswer = { label: string; option1: string; option2: string; option3: string; option4: string; now: number };

const imageBlock = (img: InlineImage): Anthropic.ContentBlockParam => ({
  type: "image",
  source: { type: "base64", media_type: img.mime as "image/jpeg", data: img.data },
});
const textBlock = (t: string): Anthropic.ContentBlockParam => ({ type: "text", text: t });

/** A drawn picture made smaller for the models: a full-size PNG only makes the pair wait longer. */
async function smaller(dataUrl: string, size: number): Promise<InlineImage> {
  const jpg = await sharp(Buffer.from(dataUrlToInline(dataUrl).data, "base64")).resize({ width: size, height: size, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
  return { mime: "image/jpeg", data: jpg.toString("base64") };
}

async function setup(ids: Ids) {
  const [{ sideBySide: cfg }, A, B, picA, picB, cardA, cardB] = await Promise.all([
    loadSettings(), getObject(ids.A), getObject(ids.B), objectForModel(ids.A), objectForModel(ids.B), objectCard(ids.A), objectCard(ids.B),
  ]);
  const names = { nameA: A.name, nameB: B.name };
  return {
    cfg,
    names,
    cards: { cardA, cardB },
    /** Everything Claude's prompts can use. */
    values: { ...names, inspiration: cfg.inspiration, principle: cfg.principle, rules: fill(cfg.rules, names) },
    blocks: [textBlock(`Object A: ${A.name}\n${cardA}`), imageBlock(picA), textBlock(`Object B: ${B.name}\n${cardB}`), imageBlock(picB)],
  };
}

const describe = (d: Design) =>
  `Title: ${d.title}\nWhat it is for: ${d.explanation}\nHow it is joined: ${d.joint}\nAdded parts: ${d.added.join(", ") || "none"}\nThe object: ${d.idea}`;

/** The three first alternatives, designed together so they really differ. */
export async function planAlternatives(ids: Ids): Promise<Design[]> {
  // Made once per object, while Claude is thinking: the drawings that come next need them.
  void openObjectForModel(ids.A);
  void openObjectForModel(ids.B);
  const { cfg, values, blocks } = await setup(ids);
  const r = await askClaude<Record<"first" | "second" | "third", Design>>({
    model: cfg.model,
    effort: cfg.effort,
    system: fill(cfg.planSystem, values),
    schema: ALTERNATIVES,
    content: [...blocks, textBlock("Design the three alternatives, in the order given.")],
  });
  return [r.first, r.second, r.third];
}

/** One more alternative, for a use the pair wrote. */
export async function planOwn(ids: Ids, use: string): Promise<Design> {
  const { cfg, values, blocks } = await setup(ids);
  return askClaude<Design>({
    model: cfg.model,
    effort: cfg.effort,
    system: fill(cfg.ownSystem, values),
    schema: DESIGN,
    content: [...blocks, textBlock(`The use the two people wrote: "${use}"`)],
  });
}

const filled = (...texts: string[]) => texts.every((t) => /[\p{L}\p{N}]/u.test(t));

/** Three sliders and two questions about the use of this object, set to where it is now. */
export async function makeDials(ids: Ids, design: Design, image: string): Promise<Dial[]> {
  const { cfg, values } = await setup(ids);
  type Answer = Record<"slider1" | "slider2" | "slider3", SliderAnswer> & Record<"question1" | "question2", QuestionAnswer>;
  const request = {
    model: cfg.model,
    // The pair is waiting in front of the screen, and this is a small question.
    effort: "low" as const,
    system: fill(cfg.dialsSystem, values),
    schema: DIALS,
    content: [imageBlock(await smaller(image, 640)), textBlock(describe(design))],
  };
  // The schema asks for every field, but Claude sometimes fills in one control and leaves the others empty.
  const complete = (a: Answer) =>
    [a.slider1, a.slider2, a.slider3].every((s) => filled(s.label, s.low, s.high)) && [a.question1, a.question2].every((q) => filled(q.label, q.option1, q.option2, q.option3));
  let r = await askClaude<Answer>(request);
  for (let again = 1; !complete(r); again++) {
    if (again > 2) throw new Error("The controls came back incomplete. Please try again.");
    console.warn(`[side-by-side] Incomplete controls for "${design.title}", asking again (${again} of 2).`);
    r = await askClaude<Answer>(request);
  }
  const within = (v: number, n: number) => Math.max(0, Math.min(n - 1, Math.round(v) - 1 || 0));
  return [
    ...[r.slider1, r.slider2, r.slider3].map((s): Dial => ({ kind: "slider", label: s.label, options: [s.low, s.high], value: within(s.now, SLIDER_STEPS) })),
    ...[r.question1, r.question2].map((q): Dial => {
      const options = [q.option1, q.option2, q.option3, q.option4].map((o) => o.trim()).filter(Boolean);
      return { kind: "choice", label: q.label, options, value: within(q.now, options.length) };
    }),
  ];
}

/** The design after a round of changes in the use. */
export async function updateDesign(ids: Ids, design: Design, image: string, changes: string[]): Promise<Design> {
  const { cfg, values, blocks } = await setup(ids);
  return askClaude<Design>({
    model: cfg.model,
    effort: cfg.effort,
    system: fill(cfg.updateSystem, values),
    schema: DESIGN,
    content: [
      ...blocks,
      textBlock("The object as it is now:"),
      imageBlock(await smaller(image, 640)),
      textBlock(`${describe(design)}\n\nThe changes in its use:\n${changes.map((c) => `- ${c}`).join("\n")}`),
    ],
  });
}

/**
 * Gemini draws a design; with `previous`, as the next version of that picture. Claude then looks at
 * the drawing, and a clear fault (something floats, a part in the wrong place…) is drawn again, once;
 * the better of the two drawings is shown.
 */
export async function drawDesign(ids: Ids, design: Design, previous?: string, changes: string[] = []): Promise<string> {
  const [{ cfg, names, cards, values, blocks }, openA, openB] = await Promise.all([setup(ids), openObjectForModel(ids.A), openObjectForModel(ids.B)]);
  const images = [openA, openB, ...(previous ? [await smaller(previous, 1024)] : [])];
  const draw = (problem: string) => generateImage({
    text: fill(cfg.imagePrompt, {
      ...names,
      ...cards,
      use: design.explanation,
      joint: design.joint,
      added: design.added.join(", ") || "nothing",
      idea: design.idea,
      previous: previous ? fill(cfg.previousText, { changes: changes.join(" ") }) : "",
      fix: problem ? fill(cfg.fixText, { problem }) : "",
    }),
    images,
    aspectRatio: "1:1",
  });

  const first = await draw("");
  let second = "";
  // The check must never cost the pair a drawing: when something fails, the last drawing is shown.
  try {
    const { ok, problem } = await askClaude<{ ok: boolean; problem: string }>({
      model: cfg.model,
      effort: "low",
      system: fill(cfg.checkSystem, values),
      schema: obj({ ok: { type: "boolean" }, problem: text }),
      content: [...blocks, textBlock("The drawing:"), imageBlock(await smaller(first, 768)), textBlock(`The design:\n${describe(design)}`)],
    });
    if (ok || !problem.trim()) return first;
    console.log(`[side-by-side] "${design.title}" is drawn again: ${problem}`);
    second = await draw(problem.trim());
    const { better } = await askClaude<{ better: "first" | "second" }>({
      model: cfg.model,
      effort: "low",
      system: fill(cfg.compareSystem, values),
      schema: obj({ better: { type: "string", enum: ["first", "second"] } }),
      content: [
        ...blocks,
        textBlock("The first drawing:"),
        imageBlock(await smaller(first, 768)),
        textBlock("The second drawing:"),
        imageBlock(await smaller(second, 768)),
        textBlock(`The design:\n${describe(design)}`),
      ],
    });
    console.log(`[side-by-side] "${design.title}": the ${better} drawing is shown.`);
    return better === "first" ? first : second;
  } catch (e) {
    console.warn("[side-by-side] Not checked to the end:", e instanceof Error ? e.message : e);
    return second || first;
  }
}
