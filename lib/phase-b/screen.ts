/** Phase B shared screen: which project it shows, and the little it may show about each participant. */
import path from "path";
import { promises as fs } from "fs";
import { labelsReady } from "../phase-a/annotate";
import { DATA_DIR, listProjectNumbers, readProject } from "../phase-a/store";
import { STAGE_STEP, type Participant, type PhysicalFeatures } from "../phase-a/types";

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
  /** 1–14 */
  step: number;
  done: boolean;
  object: { name: string; imageUrl: string } | null;
  story: string;
  labelled: { url: string; w: number; h: number; bg?: string; features: PhysicalFeatures } | null;
}

export interface ScreenState {
  project: number | null;
  /** idle = waiting for a project; phaseA = the pair is still on their phones; phaseB = both reached step 14 */
  mode: "idle" | "phaseA" | "phaseB";
  participants: ScreenParticipant[];
}

/** Only what may be shown on the big screen: name, object, story and the labelled picture — never identity or the step-11 answer. */
function forScreen(p: Participant): ScreenParticipant {
  const o = p.object;
  const step = p.stage === "done" ? 14 : parseInt(STAGE_STEP[p.stage], 10) || 1;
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

export async function screenState(): Promise<ScreenState> {
  const n = await getActiveProject();
  if (n === null) return { project: null, mode: "idle", participants: [] };
  const project = await readProject(n);
  const participants = project.participants.map(forScreen);
  return { project: n, mode: participants.every((p) => p.done) ? "phaseB" : "phaseA", participants };
}
