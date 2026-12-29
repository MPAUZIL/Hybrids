/**
 * Step B4 on the server: the state of the storyboard and its background jobs.
 * Each action saves what the pair wrote first and returns the job to run after the response, so a failed AI call,
 * a refresh or another project on the screen never loses anything.
 */
import sharp from "sharp";
import { readImage, imageUrl, readProject, updateProject, writeImage } from "../phase-a/store";
import type { Project } from "../phase-a/types";
import type { Settings } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { claim, storage } from "../storage";
import { projectTopic } from "../storage/topics";
import { askFollowUps, drawPanel, drawPeople, reviseBoard, writeBoard, type Context } from "./storyboard-ai";
import {
  emptyStoryboard,
  MAX_ANSWER,
  MAX_ROUNDS,
  PANEL_COUNT,
  TOPICS,
  type Answers,
  type B4View,
  type BoardVersion,
  type JobKind,
  type Storyboard,
} from "./types";

export class StoryboardError extends Error {}
export type Job = () => Promise<void>;

/** One job (text and the drawings that follow it) at a time per project, whichever server runs it. */
const jobKey = (n: number) => `storyboard:${n}`;
export const isWorking = (n: number) => storage.leaseHeld(jobKey(n));

const now = () => new Date().toISOString();
const text = (v: unknown) => (typeof v === "string" ? v.slice(0, MAX_ANSWER) : "");
const written = (s: string) => /[\p{L}\p{N}]/u.test(s);
const board = (pr: Project): Storyboard => {
  pr.phaseB ??= { steps: {} };
  return (pr.phaseB.storyboard ??= emptyStoryboard());
};
const versionOf = (sb: Storyboard, id: unknown): BoardVersion => {
  const v = sb.versions.find((x) => x.id === id);
  if (!v) throw new StoryboardError("Unknown storyboard version.");
  return v;
};
const openQuestions = (sb: Storyboard) => (sb.stage === "followups" ? sb.followUps.filter((f) => !f.answeredAt) : []);

function assertOnB4(pr: Project) {
  const steps = pr.phaseB?.steps;
  if (!pr.participants.every((p) => p.phaseACompleted) || !steps?.B1?.completedAt || !steps?.B2?.completedAt) throw new StoryboardError("The storyboard hasn't started yet.");
  if (steps.B4?.completedAt) throw new StoryboardError("This step is already finished.");
  if (!pr.phaseB?.hybrid) throw new StoryboardError("No hybrid object has been chosen yet.");
}

const questionsOf = (t: Settings["phaseB"]) => ({ why: t.b4Why, who: t.b4Who, where: t.b4Where, when: t.b4When });
const rolesOf = (t: Settings["phaseB"]) => {
  const lines = t.b4Roles.split("\n").map((l) => l.trim()).filter(Boolean);
  return Array.from({ length: PANEL_COUNT }, (_, i) => lines[i] ?? `Scene ${i + 1}`);
};

async function context(n: number): Promise<{ s: Settings; c: Context; sb: Storyboard }> {
  const [pr, s] = await Promise.all([readProject(n), loadSettings()]);
  const sb = pr.phaseB!.storyboard!;
  const hybrid = pr.phaseB!.hybrid!;
  const picture = await sharp(await readImage(n, hybrid.imageFile))
    .resize(1280, 1280, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 90 })
    .toBuffer();
  return { s, sb, c: { hybrid, picture, questions: questionsOf(s.phaseB), roles: rolesOf(s.phaseB), answers: sb.answers!, followUps: sb.followUps } };
}

// ---------- jobs ----------

/** Runs a text job; a failure is saved for the screen, together with everything the pair wrote. */
async function run(n: number, kind: JobKind, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    console.error(`[phase-b] project ${n}, ${kind} failed:`, e);
    await updateProject(n, (pr) => {
      const sb = board(pr);
      // "ask" goes on to "write" by itself when there is nothing to ask: name the job that really failed.
      const failed = sb.job?.kind ?? kind;
      delete sb.job;
      sb.error = { kind: failed, message: e instanceof Error ? e.message : String(e), at: now() };
      const r = sb.revisions.at(-1);
      if (kind === "revise" && r?.status === "working") r.status = "failed";
    }).catch((err) => console.error("[phase-b] could not save the failure:", err));
  }
}

async function ask(n: number) {
  const { s, c, sb } = await context(n);
  const round = Math.max(0, ...sb.followUps.map((f) => f.round)) + 1;
  // A second question only follows an answered first one: skipped and already clear answers are closed.
  const topics = round === 1 ? [...TOPICS] : TOPICS.filter((t) => sb.followUps.some((f) => f.topic === t && f.round === round - 1 && !f.skipped));
  const questions = round <= MAX_ROUNDS && topics.length ? await askFollowUps(s.storyboard, c, topics) : [];
  if (!questions.length) return write(n);
  await updateProject(n, (pr) => {
    const x = board(pr);
    delete x.job;
    x.stage = "followups";
    x.followUps.push(...questions.map((q) => ({ id: `${q.topic}_${round}`, topic: q.topic, round, question: q.question, answer: "", skipped: false, askedAt: now() })));
  });
}

async function write(n: number) {
  await updateProject(n, (pr) => {
    const sb = board(pr);
    sb.job = { kind: "write", startedAt: now() };
    delete sb.error;
  });
  const { s, c } = await context(n);
  const out = await writeBoard(s.storyboard, c);
  await updateProject(n, (pr) => {
    const sb = board(pr);
    delete sb.job;
    sb.stage = "board";
    sb.versions.push({
      id: 1,
      createdAt: now(),
      changed: [],
      setting: out.setting,
      characters: out.characters,
      panels: out.panels.map((p, i) => ({ ...p, role: c.roles[i], imageFile: "", imageStatus: "pending" })),
    });
    sb.currentVersion = 1;
  });
  await draw(n, 1);
}

async function revise(n: number) {
  const { s, c, sb } = await context(n);
  const r = sb.revisions.at(-1)!;
  const base = versionOf(sb, r.basedOn);
  const out = await reviseBoard(s.storyboard, c, base, r);
  let id = 0;
  await updateProject(n, (pr) => {
    const x = board(pr);
    const rev = x.revisions.find((y) => y.id === r.id)!;
    delete x.job;
    if ("question" in out) {
      rev.status = "clarify";
      rev.question = out.question;
      return;
    }
    id = x.versions.length + 1;
    const panels = base.panels.map((p) => ({ ...p }));
    for (const { panel, title, caption, visual } of out.changes) {
      const old = panels[panel - 1];
      // The picture is drawn again only when what it shows has changed.
      panels[panel - 1] = visual === old.visual ? { ...old, title, caption } : { role: old.role, title, caption, visual, imageFile: "", imageStatus: "pending" };
    }
    x.versions.push({ id, createdAt: now(), basedOn: base.id, revisionId: r.id, changed: out.changes.map((y) => y.panel).sort(), setting: out.setting, characters: out.characters, panels });
    x.currentVersion = id;
    rev.status = "done";
    rev.resultVersion = id;
    delete x.drafts.revision;
    delete x.drafts.reply;
  });
  if (id) await draw(n, id);
}

/** Draws the pending panels of a version. Each picture appears on the screen when it is ready; one failure doesn't stop the others. */
async function draw(n: number, versionId: number) {
  const { s, c, sb } = await context(n);
  const v = versionOf(sb, versionId);
  const base = v.basedOn ? sb.versions.find((x) => x.id === v.basedOn) : undefined;
  const read = (f?: string) => (f ? readImage(n, f).catch(() => undefined) : Promise.resolve(undefined));

  /** Drawn once and kept while the people stay the same. Without it (it failed) the panels rely on the description alone. */
  const peoplePicture = async (): Promise<Buffer | undefined> => {
    if (!v.characters) return undefined;
    let file = v.peopleFile ?? (base?.characters === v.characters ? base.peopleFile : undefined);
    let data = await read(file);
    if (!data) {
      data = await drawPeople(s.storyboard, v.characters).catch((e) => {
        console.error(`[phase-b] project ${n}, v${versionId} people:`, e instanceof Error ? e.message : e);
        return undefined;
      });
      if (!data) return undefined;
      file = `storyboard_v${versionId}_people.jpg`;
      await writeImage(n, file, data);
    }
    if (file !== v.peopleFile) await updateProject(n, (pr) => void (versionOf(board(pr), versionId).peopleFile = file));
    return data;
  };

  const one = async (index: number, people?: Buffer): Promise<Buffer | undefined> => {
    let data: Buffer | undefined;
    const previous = await read(base?.panels[index].imageFile);
    for (let attempt = 0; attempt < 2 && !data; attempt++) {
      try {
        data = await drawPanel(s.storyboard, { hybrid: c.hybrid, picture: c.picture, version: v, index, people, previous });
      } catch (e) {
        console.error(`[phase-b] project ${n}, v${versionId} panel ${index + 1}:`, e instanceof Error ? e.message : e);
      }
    }
    const file = `storyboard_v${versionId}_panel${index + 1}.jpg`;
    if (data) await writeImage(n, file, data);
    await updateProject(n, (pr) => {
      const p = versionOf(board(pr), versionId).panels[index];
      p.imageStatus = data ? "ready" : "failed";
      if (data) {
        p.imageFile = file;
        p.drawnAt = now();
      }
    });
    return data;
  };

  const people = await peoplePicture();
  await Promise.all(v.panels.flatMap((p, i) => (p.imageStatus === "pending" ? [one(i, people)] : [])));
}

// ---------- actions ----------

export interface ActionBody {
  action?: string;
  answers?: Partial<Answers>;
  replies?: Record<string, { text?: string; skipped?: boolean }>;
  text?: string;
  reply?: string;
  version?: number;
  stage?: string;
}

function readAnswers(raw: Partial<Answers> | undefined): Answers {
  const a = Object.fromEntries(TOPICS.map((t) => [t, text(raw?.[t]).trim()])) as Answers;
  if (!TOPICS.every((t) => written(a[t]))) throw new StoryboardError("Please answer all four questions first.");
  return a;
}

/** Applies one action of the shared screen. Returns the job to run after the response, if there is one. */
export async function act(n: number, b: ActionBody): Promise<Job | null> {
  if (b.action === "draft") {
    await saveDraft(n, b);
    return null;
  }
  // Claimed before anything is awaited, so a double click or a second window can't start two jobs.
  const release = await claim(jobKey(n));
  if (!release) throw new StoryboardError("Still working on it. Please wait a moment.");
  /** The screens are told once more at the end: only then the project shows as no longer working. */
  const finish = async () => {
    await release();
    await storage.publish(projectTopic(n));
  };
  let job = null as Job | null;
  try {
    await updateProject(n, (pr) => {
      assertOnB4(pr);
      job = apply(n, pr, b);
    });
  } catch (e) {
    await release();
    throw e;
  }
  const work = job;
  if (!work) {
    await release();
    return null;
  }
  return () => work().finally(finish);
}

function apply(n: number, pr: Project, b: ActionBody): Job | null {
  const sb = board(pr);
  const start = (kind: JobKind, fn: () => Promise<void>): Job => {
    sb.job = { kind, startedAt: now() };
    delete sb.error;
    return () => run(n, kind, fn);
  };
  const startAsk = () => start("ask", () => ask(n));
  const startWrite = () => start("write", () => write(n));
  const startRevise = () => start("revise", () => revise(n));
  const beforeBoard = () => {
    if (sb.stage === "board") throw new StoryboardError("The storyboard has already been made.");
  };
  /** After a failure the pair may have corrected their answers. */
  const updateAnswers = () => {
    if (b.answers) sb.answers = readAnswers(b.answers);
    if (!sb.answers) throw new StoryboardError("Please answer all four questions first.");
    sb.drafts = {};
  };
  const onBoard = () => {
    if (sb.stage !== "board") throw new StoryboardError("There is no storyboard yet.");
  };

  switch (b.action) {
    // The four answers, with the replies to the follow-up questions once there are any.
    case "submit": {
      beforeBoard();
      const answers = readAnswers(b.answers);
      const open = openQuestions(sb);
      const replies = open.map((f) => ({ f, text: text(b.replies?.[f.id]?.text).trim(), skipped: b.replies?.[f.id]?.skipped === true }));
      if (replies.some((r) => !r.skipped && !written(r.text))) throw new StoryboardError("Please answer or skip each question.");
      for (const r of replies) Object.assign(r.f, { answer: r.skipped ? "" : r.text, skipped: r.skipped, answeredAt: now() });
      sb.initialAnswers ??= answers;
      sb.answeredAt ??= now();
      sb.answers = answers;
      sb.drafts = {};
      return startAsk();
    }
    case "write": // "Continue without questions", after the questions failed
      beforeBoard();
      updateAnswers();
      return startWrite();
    case "retry": {
      const kind = sb.error?.kind ?? sb.job?.kind;
      if (kind === "revise") {
        const r = sb.revisions.at(-1);
        if (!r || (r.status !== "failed" && r.status !== "working")) throw new StoryboardError("Nothing to try again.");
        r.status = "working";
        return startRevise();
      }
      beforeBoard();
      if (!kind) throw new StoryboardError("Nothing to try again.");
      updateAnswers();
      return kind === "ask" ? startAsk() : startWrite();
    }
    case "revise": {
      onBoard();
      const request = text(b.text).trim();
      if (!written(request)) throw new StoryboardError("Please write what you would like to change.");
      const v = versionOf(sb, b.version);
      sb.currentVersion = v.id;
      sb.drafts.revision = request;
      sb.revisions.push({ id: `r${sb.revisions.length + 1}`, basedOn: v.id, text: request, status: "working", at: now() });
      return startRevise();
    }
    case "clarify": {
      onBoard();
      const r = sb.revisions.at(-1);
      const reply = text(b.reply).trim();
      if (r?.status !== "clarify") throw new StoryboardError("There is no open question.");
      if (!written(reply)) throw new StoryboardError("Please answer the question first.");
      Object.assign(r, { reply, status: "working" });
      return startRevise();
    }
    case "cancel": // drop the request that waits for a clarification; its text stays in the box
      onBoard();
      dropClarify(sb);
      return null;
    case "select":
      onBoard();
      sb.currentVersion = versionOf(sb, b.version).id;
      dropClarify(sb);
      delete sb.error;
      return null;
    case "draw": { // one click draws every picture that is missing
      onBoard();
      const v = versionOf(sb, b.version);
      const missing = v.panels.filter((p) => p.imageStatus !== "ready");
      if (!missing.length) throw new StoryboardError("All pictures are already there.");
      missing.forEach((p) => (p.imageStatus = "pending"));
      return async () => {
        try {
          await draw(n, v.id);
        } catch (e) {
          console.error(`[phase-b] project ${n}, drawing failed:`, e);
        }
      };
    }
    case "approve": {
      onBoard();
      const v = versionOf(sb, b.version);
      dropClarify(sb);
      const at = now();
      Object.assign(sb, { currentVersion: v.id, approvedVersion: v.id, approvedAt: at });
      const step = (pr.phaseB!.steps.B4 ??= { startedAt: at });
      step.completedAt = at;
      return null;
    }
    default:
      throw new StoryboardError("Unknown action.");
  }
}

function dropClarify(sb: Storyboard) {
  const r = sb.revisions.at(-1);
  if (r?.status === "clarify") r.status = "cancelled";
  delete sb.drafts.reply;
}

/** Saves what is being typed. Ignored when the screen has moved on or while a job runs. */
async function saveDraft(n: number, b: ActionBody) {
  if (await isWorking(n)) return;
  await updateProject(n, (pr) => {
    assertOnB4(pr);
    const sb = board(pr);
    if (b.stage !== sb.stage || sb.job) return;
    if (sb.stage === "board") {
      if (typeof b.text === "string") sb.drafts.revision = text(b.text);
      if (typeof b.reply === "string") sb.drafts.reply = text(b.reply);
      return;
    }
    if (b.answers) sb.drafts.answers = Object.fromEntries(TOPICS.map((t) => [t, text(b.answers![t])]));
    if (b.replies) sb.drafts.replies = Object.fromEntries(openQuestions(sb).map((f) => [f.id, { text: text(b.replies![f.id]?.text), skipped: b.replies![f.id]?.skipped === true }]));
  });
}

// ---------- view ----------

/** What the shared screen shows. `on`: a job is running; a job or drawing nobody runs any more (its server stopped) counts as failed. */
export function b4View(n: number, pr: Project, on: boolean): B4View {
  const hybrid = pr.phaseB?.hybrid;
  const sb = pr.phaseB?.storyboard ?? emptyStoryboard();
  const clarify = sb.revisions.at(-1);
  return {
    hybrid: hybrid ? { name: hybrid.name, url: imageUrl(n, hybrid.imageFile, Date.parse(hybrid.setAt)) } : null,
    stage: sb.stage,
    busy: on && sb.job ? sb.job.kind : null,
    failed: sb.error?.kind ?? (!on && sb.job ? sb.job.kind : null),
    drawing: on && !sb.job && sb.stage === "board",
    answers: Object.fromEntries(TOPICS.map((t) => [t, sb.drafts.answers?.[t] ?? sb.answers?.[t] ?? ""])) as Answers,
    followUps: sb.followUps.map((f) => {
      const d = sb.drafts.replies?.[f.id];
      const open = sb.stage === "followups" && !f.answeredAt;
      return { id: f.id, topic: f.topic, round: f.round, question: f.question, answer: open ? (d?.text ?? "") : f.answer, skipped: open ? (d?.skipped ?? false) : f.skipped, open };
    }),
    revision: sb.drafts.revision ?? "",
    clarify: clarify?.status === "clarify" ? { question: clarify.question ?? "", request: clarify.text, reply: sb.drafts.reply ?? "" } : null,
    current: sb.currentVersion ?? null,
    versions: sb.versions.map((v) => ({
      id: v.id,
      changed: v.changed,
      panels: v.panels.map((p) => ({
        role: p.role,
        title: p.title,
        caption: p.caption,
        visual: p.visual,
        url: p.imageFile ? imageUrl(n, p.imageFile, Date.parse(p.drawnAt ?? v.createdAt)) : "",
        status: p.imageStatus === "pending" && !on ? "failed" : p.imageStatus,
      })),
    })),
  };
}
