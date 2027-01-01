/** Phase B shared screen: which project it shows, the little it may show about each participant, and the Phase B steps. */
import { labelsReady } from "../phase-a/annotate";
import { listProjectNumbers, readProject, updateProject } from "../phase-a/store";
import { PHASE_B_STEPS, STAGE_STEP, sharedAnswers, shownName, type Participant, type PhaseBStep, type PhysicalFeatures, type Project } from "../phase-a/types";
import type { Settings } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { storage } from "../storage";
import { b3View } from "./mechanisms";
import { b4View, isWorking } from "./storyboard";
import type { B3View, B4View } from "./types";

const KEY = "data/shared-screen.json";

/** The project on the shared screen: the one chosen on the admin page, else the newest. `null` = waiting for a project. */
export async function getActiveProject(): Promise<number | null> {
  const [chosen, projects] = await Promise.all([storage.readJson<{ project: number | null }>(KEY), listProjectNumbers()]);
  if (chosen?.project === null) return null;
  if (chosen && projects.includes(chosen.project)) return chosen.project;
  return projects.at(-1) ?? null;
}

export async function setActiveProject(project: number | null) {
  await storage.writeJson(KEY, { project, setAt: new Date().toISOString() });
}

export interface ScreenParticipant {
  id: 1 | 2;
  name: string;
  /** Phase A step number, 1–14 (A1–A14) */
  step: number;
  done: boolean;
  object: { name: string; imageUrl: string } | null;
  /** The four answers of step A10 (never the memory), or the story of an earlier project with an empty question. */
  told: { q: string; a: string }[];
  labelled: { url: string; w: number; h: number; bg?: string; features: PhysicalFeatures } | null;
}

export interface ScreenState {
  project: number | null;
  /**
   * idle = waiting for a project; phaseA = the pair is still on their phones;
   * B1… = the Phase B step on the screen; after = past the last specified Phase B step (placeholder).
   */
  mode: "idle" | "phaseA" | PhaseBStep | "after";
  participants: ScreenParticipant[];
  /** Only in step B3. */
  b3?: B3View;
  /** Only in step B4. */
  b4?: B4View;
  t: Settings["phaseB"];
}

/** Only what may be shown on the big screen: first name, object, four answers and the labelled picture — never identity or the memory (A11). */
function forScreen(p: Participant, questions: Settings["phaseA"]["answersQuestions"]): ScreenParticipant {
  const o = p.object;
  const step = p.stage === "done" ? 14 : parseInt(STAGE_STEP[p.stage].slice(1), 10) || 1;
  const picked = !!o.name && step >= 10;
  const r = o.rendering;
  return {
    id: p.participantId as 1 | 2,
    name: step >= 4 ? shownName(p) : "",
    step,
    done: p.phaseACompleted,
    object: picked ? { name: o.name, imageUrl: o.imageUrlOrData } : null,
    told: sharedAnswers(o, questions),
    labelled: r && labelsReady(o.physicalFeatures) ? { url: r.url, w: r.w, h: r.h, bg: r.bg, features: o.physicalFeatures } : null,
  };
}

/** The first Phase B step not completed yet, or "after" when all are done. Projects that got their hybrid object before B3 was connected are past it. */
export const currentStep = (project: Project): PhaseBStep | "after" =>
  PHASE_B_STEPS.find((s) => !project.phaseB?.steps[s]?.completedAt && !(s === "B3" && project.phaseB?.hybrid)) ?? "after";

export async function screenState(): Promise<ScreenState> {
  const settings = await loadSettings();
  const t = settings.phaseB;
  const n = await getActiveProject();
  if (n === null) return { project: null, mode: "idle", participants: [], t };
  // Asked before the project is read: a job that ends in between then shows as running for a moment, not as failed.
  let working = await isWorking(n);
  let project = await readProject(n);
  const participants = project.participants.map((p) => forScreen(p, settings.phaseA.answersQuestions));
  if (!participants.every((p) => p.done)) return { project: n, mode: "phaseA", participants, t };

  // Both finished A13: Phase B is on. Record when the current step started (once).
  const step = currentStep(project);
  if (step !== "after" && !project.phaseB?.steps[step]?.startedAt) {
    project = await updateProject(n, (pr) => {
      pr.phaseB ??= { steps: {} };
      pr.phaseB.steps[step] ??= { startedAt: new Date().toISOString() };
    });
  }
  if (step === "B4" && !working) working = await isWorking(n); // it may have started in between
  return { project: n, mode: step, participants, t, ...(step === "B3" && { b3: b3View(n, project, settings) }), ...(step === "B4" && { b4: b4View(n, project, working) }) };
}

export class ScreenError extends Error {}

/** The pair confirmed the end of step B1 or B2 on the shared screen (B3 ends when the final object is chosen, B4 when the storyboard is approved). */
export async function completeStep(n: number, step: PhaseBStep) {
  if (step === "B3") throw new ScreenError("Choose your final object to finish this step.");
  if (step === "B4") throw new ScreenError("Approve the storyboard to finish this step.");
  await updateProject(n, (pr) => {
    if (!pr.participants.every((p) => p.phaseACompleted)) throw new ScreenError("Phase B hasn't started yet.");
    if (currentStep(pr) !== step) throw new ScreenError("This step is already finished.");
    pr.phaseB ??= { steps: {} };
    const now = new Date().toISOString();
    const s = (pr.phaseB.steps[step] ??= { startedAt: now });
    s.completedAt = now;
    // The next step (if one is specified) starts now.
    const next = PHASE_B_STEPS[PHASE_B_STEPS.indexOf(step) + 1];
    if (next) pr.phaseB.steps[next] ??= { startedAt: now };
  });
}
