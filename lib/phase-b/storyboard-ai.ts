/**
 * Step B4: Claude asks follow-up questions, writes and revises the storyboard; Gemini draws the panels.
 * Only the hybrid object and what the pair wrote on this screen are sent, never names, identities or Phase A answers.
 */
import type Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";
import { askClaude } from "../claude";
import { dataUrlToInline, generateImage, type InlineImage } from "../gemini";
import { fill, type Settings } from "../settings-defaults";
import { PANEL_COUNT, TOPICS, type Answers, type BoardVersion, type FollowUp, type HybridObject, type Topic } from "./types";

type Cfg = Settings["storyboard"];

export interface Context {
  hybrid: HybridObject;
  /** The hybrid's picture as JPEG. */
  picture: Buffer;
  questions: Record<Topic, string>;
  roles: string[];
  answers: Answers;
  followUps: FollowUp[];
}

export interface PanelText {
  title: string;
  caption: string;
  visual: string;
}
export interface BoardText {
  setting: string;
  characters: string;
  panels: PanelText[];
}

const LIMIT_MS = 170_000;
/** A picture normally takes well under a minute; a stuck one is asked for again. */
const DRAW_LIMIT_MS = 90_000;

/** A call that never answers must not block the pair forever. */
function limited<T>(p: Promise<T>): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, no) => {
    t = setTimeout(() => no(new Error("The AI service took too long.")), LIMIT_MS);
  });
  return Promise.race([p, late]).finally(() => clearTimeout(t));
}

const str = { type: "string" };
const obj = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const tidy = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");

function transcript(c: Context) {
  return TOPICS.map((t) => {
    const more = c.followUps
      .filter((f) => f.topic === t)
      .map((f) => `  Follow-up question: ${f.question}\n  Their answer: ${f.skipped ? "(skipped: unknown, do not fill it in)" : f.answer}`);
    return [`[${t}] ${c.questions[t]}\n  Their answer: ${c.answers[t]}`, ...more].join("\n");
  }).join("\n\n");
}

const intro = (c: Context): Anthropic.ContentBlockParam[] => [
  { type: "image", source: { type: "base64", media_type: "image/jpeg", data: c.picture.toString("base64") } },
  {
    type: "text",
    text: `The picture shows the pair's hybrid object.\nName: ${c.hybrid.name}\nDescription: ${c.hybrid.description || "(none)"}\n\nWhat the pair wrote together:\n\n${transcript(c)}`,
  },
];

/** At most one question per topic; topics Claude finds clear enough get none. */
export async function askFollowUps(cfg: Cfg, c: Context, topics: Topic[]): Promise<{ topic: Topic; question: string }[]> {
  const out = await limited(
    askClaude<Record<string, string>>({
      model: cfg.model,
      effort: cfg.effort,
      system: cfg.askSystem,
      schema: obj(Object.fromEntries(topics.map((t) => [t, str]))),
      content: [...intro(c), { type: "text", text: `You may ask about: ${topics.join(", ")}. Return an empty string for an answer that needs no question.` }],
    }),
  );
  return topics.map((topic) => ({ topic, question: tidy(out[topic], 400) })).filter((q) => /[\p{L}\p{N}]/u.test(q.question));
}

const PANEL = { title: str, caption: str, visual: str };
const cleanPanel = (p: PanelText): PanelText => ({ title: tidy(p?.title, 80), caption: tidy(p?.caption, 300), visual: tidy(p?.visual, 900) });
const complete = (p: PanelText) => !!(p.title && p.caption && p.visual);
const roleList = (roles: string[]) => roles.map((r, i) => `${i + 1}. ${r}`).join("\n");

export async function writeBoard(cfg: Cfg, c: Context): Promise<BoardText> {
  // Claude sometimes leaves fields empty: ask once more before giving up.
  for (let attempt = 0; attempt < 2; attempt++) {
    const out = await limited(
      askClaude<BoardText>({
        model: cfg.model,
        effort: cfg.effort,
        system: fill(cfg.writeSystem, { roles: roleList(c.roles) }),
        schema: obj({ setting: str, characters: str, panels: { type: "array", items: obj(PANEL) } }),
        content: intro(c),
      }),
    );
    const panels = (out.panels ?? []).map(cleanPanel);
    if (panels.length === PANEL_COUNT && panels.every(complete)) return { setting: tidy(out.setting, 900), characters: tidy(out.characters, 1200), panels };
  }
  throw new Error("Claude returned an incomplete storyboard.");
}

export type RevisionResult = { question: string } | { setting: string; characters: string; changes: ({ panel: number } & PanelText)[] };

/** Either one clarifying question (only when allowed) or the panels that change. */
export async function reviseBoard(
  cfg: Cfg,
  c: Context,
  v: BoardVersion,
  request: { text: string; question?: string; reply?: string },
): Promise<RevisionResult> {
  const mayAsk = !request.question;
  const board = v.panels.map((p, i) => `Panel ${i + 1} (${p.role})\n  title: ${p.title}\n  caption: ${p.caption}\n  visual: ${p.visual}`).join("\n");
  const asked = mayAsk
    ? "If the request is unclear you may ask one question in `question`; otherwise leave `question` empty."
    : `You asked: ${request.question}\nThey replied: ${request.reply}\nDo not ask again: change the storyboard according to your best understanding.`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const out = await limited(
      askClaude<{ question?: string; setting: string; characters: string; changes: ({ panel: number } & PanelText)[] }>({
        model: cfg.model,
        effort: cfg.effort,
        system: fill(cfg.reviseSystem, { roles: roleList(c.roles) }),
        schema: obj({ ...(mayAsk && { question: str }), setting: str, characters: str, changes: { type: "array", items: obj({ panel: { type: "integer" }, ...PANEL }) } }),
        content: [
          ...intro(c),
          { type: "text", text: `The current storyboard:\nsetting: ${v.setting}\ncharacters: ${v.characters}\n${board}\n\nThe pair's request: ${request.text}\n\n${asked}` },
        ],
      }),
    );
    const question = mayAsk ? tidy(out.question, 400) : "";
    if (question) return { question };
    const seen = new Set<number>();
    const changes = (out.changes ?? [])
      .map((x) => ({ panel: x.panel, ...cleanPanel(x) }))
      .filter((x) => x.panel >= 1 && x.panel <= PANEL_COUNT && complete(x) && !seen.has(x.panel) && seen.add(x.panel))
      // A panel returned word for word is not a change.
      .filter((x) => {
        const p = v.panels[x.panel - 1];
        return x.title !== p.title || x.caption !== p.caption || x.visual !== p.visual;
      });
    if (changes.length) return { setting: tidy(out.setting, 900) || v.setting, characters: tidy(out.characters, 1200) || v.characters, changes };
  }
  throw new Error("Claude returned no change for this request.");
}

const inline = (b: Buffer): InlineImage => ({ mime: "image/jpeg", data: b.toString("base64") });

/** Gemini often leaves a margin of white paper around a drawing, whatever the prompt says: cut it off. */
async function cutMargin(drawing: Buffer): Promise<Buffer> {
  const flat = await sharp(drawing).flatten({ background: "#ffffff" }).png().toBuffer();
  const { width: w = 0, height: h = 0 } = await sharp(flat).metadata();
  const corners = await Promise.all(
    // stats() looks at its input and ignores extract(), so the corner is cut out first.
    [[0, 0], [w - 8, 0], [0, h - 8], [w - 8, h - 8]].map(async ([left, top]) => {
      const corner = await sharp(flat).extract({ left, top, width: 8, height: 8 }).png().toBuffer();
      return (await sharp(corner).stats()).channels.map((c) => Math.round(c.mean));
    }),
  );
  // Paper: at least three light corners (one may lie in a painted shadow).
  const paper = corners.filter((c) => Math.min(...c) > 205);
  if (paper.length < 3) return flat;
  const [r, g, b] = paper[1];
  try {
    const { data, info } = await sharp(flat).trim({ background: { r, g, b }, threshold: 36 }).toBuffer({ resolveWithObject: true });
    // Hardly anything left means it wasn't a margin.
    if (info.width < w * 0.5 || info.height < h * 0.5) return flat;
    // A few more pixels take the frame line or the soft paper edge along.
    const cut = Math.round(info.width * 0.012);
    return await sharp(data).extract({ left: cut, top: cut, width: info.width - 2 * cut, height: info.height - 2 * cut }).toBuffer();
  } catch {
    return flat;
  }
}

/** One Gemini drawing as JPEG. A scene fills 16:9; the picture of the people keeps its white ground. */
async function paint(text: string, images: InlineImage[], scene: boolean): Promise<Buffer> {
  const url = await generateImage({ text, images, aspectRatio: "16:9", timeoutMs: DRAW_LIMIT_MS });
  const drawing = Buffer.from(dataUrlToInline(url).data, "base64");
  return sharp(scene ? await cutMargin(drawing) : drawing)
    .resize(1280, 720, { fit: scene ? "cover" : "inside" })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 88 })
    .toBuffer();
}

/** The recurring people side by side on white: a model without a scene, because Gemini copies the scene of a model picture. */
export const drawPeople = (cfg: Cfg, characters: string) => paint(fill(cfg.peoplePrompt, { style: cfg.style, characters }), [], false);

/** Draws one panel. `people` = the picture from drawPeople; `previous` = the earlier picture of this panel. */
export async function drawPanel(
  cfg: Cfg,
  o: { hybrid: HybridObject; picture: Buffer; version: BoardVersion; index: number; people?: Buffer; previous?: Buffer },
): Promise<Buffer> {
  const images = [inline(o.picture)];
  let extra = "";
  if (o.people) {
    images.push(inline(o.people));
    extra += `\n\n${fill(cfg.peopleText, { n: images.length })}`;
  }
  if (o.previous) {
    images.push(inline(o.previous));
    extra += `\n\n${fill(cfg.previousText, { n: images.length })}`;
  }
  const { setting, characters, panels } = o.version;
  const text = fill(cfg.imagePrompt, { name: o.hybrid.name, style: cfg.style, setting, characters, scene: panels[o.index].visual }) + extra;
  return paint(text, images, true);
}
