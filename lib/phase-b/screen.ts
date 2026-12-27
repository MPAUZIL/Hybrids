/** Phase B shared screen: which project it shows, the little it may show about each participant, and the Phase B steps. */
import path from "path";
import { promises as fs } from "fs";
import { labelsReady } from "../phase-a/annotate";
import { DATA_DIR, listProjectNumbers, readProject, updateProject } from "../phase-a/store";
import { PHASE_B_STEPS, STAGE_STEP, type Participant, type PhaseBStep, type PhysicalFeatures, type Project } from "../phase-a/types";
import type { Settings } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { b4View } from "./storyboard";
import type { B4View } from "./types";

const FILE = path.join(DATA_DIR, "shared-screen.json");

/** The project on the shared screen: the one chosen on the admin page, else the newest. `null` = waiting for a project. */
export async function getActiveProject(): Promise<number | null> {
  try {
    const j = JSON.parse(await fs.readFile(FILE, "utf8")) as { project: number | null };
    if (j.project === null) return null;
    if ((await listProjectNumbers()).includes(j.project)) return j.project;
  } catch {}
  return (await listProjectNumbers()).at(-1) ?? null;
}

export async function setActiveProject(project: number | null) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(FILE, JSON.stringify({ project, setAt: new Date().toISOString() }, null, 2));
}

export interface ScreenParticipant {
  id: 1 | 2;
  name: string;
  /** Phase A step number, 1–14 (A1–A14) */
  step: number;
  done: boolean;
  object: { name: string; imageUrl: string } | null;
  story: string;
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
  /** Only in step B4. */
  b4?: B4View;
  t: Settings["phaseB"];
}

/** Only what may be shown on the big screen: name, object, story and the labelled picture — never identity or the A11 answer. */
function forScreen(p: Participant): ScreenParticipant {
  const o = p.object;
  const step = p.stage === "done" ? 14 : parseInt(STAGE_STEP[p.stage].slice(1), 10) || 1;
  const picked = !!o.name && step >= 10;
  const r = o.rendering;
  return {
    id: p.participantId as 1 | 2,
    name: step >= 3 ? p.firstAndLastName.trim() : "",
    step,
    done: p.phaseACompleted,
    object: picked ? { name: o.name, imageUrl: o.imageUrlOrData } : null,
    story: step >= 11 ? o.story?.text || "" : "",
    labelled: r && labelsReady(o.physicalFeatures) ? { url: r.url, w: r.w, h: r.h, bg: r.bg, features: o.physicalFeatures } : null,
  };
}

/** The first Phase B step not completed yet, or "after" when all are done. */
const currentStep = (project: Project): PhaseBStep | "after" =>
  PHASE_B_STEPS.find((s) => !project.phaseB?.steps[s]?.completedAt) ?? "after";

export async function screenState(): Promise<ScreenState> {
  const { phaseB: t } = await loadSettings();
  const n = await getActiveProject();
  if (n === null) return { project: null, mode: "idle", participants: [], t };
  let project = await readProject(n);
  const participants = project.participants.map(forScreen);
  if (!participants.every((p) => p.done)) return { project: n, mode: "phaseA", participants, t };

  // Both finished A13: Phase B is on. Record when the current step started (once).
  const step = currentStep(project);
  if (step !== "after" && !project.phaseB?.steps[step]?.startedAt) {
    project = await updateProject(n, (pr) => {
      pr.phaseB ??= { steps: {} };
      pr.phaseB.steps[step] ??= { startedAt: new Date().toISOString() };
    });
  }
  return { project: n, mode: step, participants, t, ...(step === "B4" && { b4: b4View(n, project) }) };
}

export class ScreenError extends Error {}

/** The pair confirmed the end of step B1 or B2 on the shared screen (B4 ends when the storyboard is approved). */
export async function completeStep(n: number, step: PhaseBStep) {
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
