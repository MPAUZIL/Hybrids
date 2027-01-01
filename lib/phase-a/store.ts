/** Phase A projects in the storage: data/project_N/project.json plus the pictures in data/project_N/images/. */
import path from "path";
import { storage } from "../storage";
import { emptyParticipant, type Participant, type Project } from "./types";

const projectKey = (n: number) => `data/project_${n}/project.json`;
export const imageKey = (n: number, fileName: string) => {
  if (!fileName || /[/\\]/.test(fileName) || fileName.startsWith(".")) throw new NotFoundError("Bad file name.");
  return `data/project_${n}/images/${fileName}`;
};

export class NotFoundError extends Error {}

export function parseProjectNumber(v: unknown): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 100000) throw new NotFoundError("Unknown project.");
  return n;
}
export function parseParticipantId(v: unknown): 1 | 2 {
  const n = Number(v);
  if (n !== 1 && n !== 2) throw new NotFoundError("Unknown participant.");
  return n;
}

export async function listProjectNumbers(): Promise<number[]> {
  return (await storage.list("data/"))
    .map((k) => /^data\/project_(\d+)\/project\.json$/.exec(k)?.[1])
    .filter((x): x is string => !!x)
    .map(Number)
    .sort((a, b) => a - b);
}

export async function createProject(): Promise<Project> {
  // Two at once: the second finds the number taken and goes on to the next.
  for (let n = ((await listProjectNumbers()).at(-1) ?? 0) + 1; ; n++) {
    const project: Project = {
      projectId: `project_${n}`,
      serial: n,
      createdAt: new Date().toISOString(),
      participants: [emptyParticipant(1), emptyParticipant(2)],
    };
    if (await storage.createJson(projectKey(n), project)) return project;
  }
}

const found = (n: number, project: Project | null) => {
  if (!project) throw new NotFoundError(`project_${n} does not exist. Create it on the admin page.`);
  return project;
};

export const readProject = async (n: number): Promise<Project> => found(n, await storage.readJson<Project>(projectKey(n)));

/** Reads the project, lets `fn` change it, and writes it back (one at a time per project). */
export const updateProject = async (n: number, fn: (project: Project) => void | Promise<void>): Promise<Project> =>
  found(n, await storage.updateJson<Project>(projectKey(n), fn));

/** Reads the project, lets `fn` change one participant, and writes it back (one at a time per project). */
export function updateParticipant(
  n: number,
  pid: 1 | 2,
  fn: (p: Participant, project: Project) => void | Promise<void>,
): Promise<Project> {
  return updateProject(n, async (project) => {
    const p = project.participants[pid - 1];
    await fn(p, project);
    p.updatedAt = new Date().toISOString();
  });
}

/** Characters Windows and other systems forbid in file names; everything else (including Hebrew) is kept. */
export function safeFileName(name: string, fallback = "object") {
  const s = name
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "")
    .replace(/\s+/g, "_")
    .replace(/^[.\s_]+|[.\s_]+$/g, "")
    .slice(0, 80);
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s) || !s ? fallback : s;
}

export const writeImage = (n: number, fileName: string, data: Buffer) => storage.writeFile(imageKey(n, fileName), data);

export async function readImage(n: number, fileName: string): Promise<Buffer> {
  const data = await storage.readFile(imageKey(n, fileName));
  if (!data) throw new NotFoundError(`${fileName} does not exist.`);
  return data;
}

export async function renameImage(n: number, from: string, to: string) {
  if (!(await storage.renameFile(imageKey(n, from), imageKey(n, to)))) throw new NotFoundError(`${from} does not exist.`);
}

/** Deletes every file of a participant (used when they decline consent). */
export async function removeParticipantImages(n: number, pid: 1 | 2) {
  for (const key of await storage.list(`data/project_${n}/images/`)) {
    const f = path.posix.basename(key);
    if (f.startsWith(`p${pid}_`) || f.endsWith(`_p${pid}${path.extname(f)}`)) await storage.removeFile(key);
  }
}

export const imageUrl = (n: number, fileName: string, version = Date.now()) =>
  `/api/phase-a/projects/${n}/files/${encodeURIComponent(fileName)}?v=${version}`;

export const MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
};
