/**
 * File storage for Phase A: data/project_N/project.json plus data/project_N/images/.
 * Everything that touches the disk lives here, so it can later be swapped for a cloud database.
 */
import { promises as fs } from "fs";
import path from "path";
import { emptyParticipant, type Participant, type Project } from "./types";

export const DATA_DIR = path.join(process.cwd(), "data");
export const EXPORT_DIR = path.join(process.cwd(), "exports");

export const projectDir = (n: number) => path.join(DATA_DIR, `project_${n}`);
export const imagesDir = (n: number) => path.join(projectDir(n), "images");
const projectFile = (n: number) => path.join(projectDir(n), "project.json");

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

// One write at a time per project, so the two participants never overwrite each other.
const locks = new Map<number, Promise<unknown>>();
function withLock<T>(n: number, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(n) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  locks.set(n, next.catch(() => {}));
  return next;
}

async function writeJson(file: string, data: unknown) {
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  // On Windows, OneDrive or an antivirus can hold the file for a moment (EPERM / EBUSY / EACCES): retry briefly.
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.rename(tmp, file);
      return;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (attempt >= 20 || !["EPERM", "EBUSY", "EACCES"].includes(code ?? "")) {
        await fs.rm(tmp, { force: true }).catch(() => {});
        throw e;
      }
      await new Promise((r) => setTimeout(r, 50 + attempt * 50));
    }
  }
}

export async function listProjectNumbers(): Promise<number[]> {
  try {
    return (await fs.readdir(DATA_DIR))
      .map((d) => /^project_(\d+)$/.exec(d)?.[1])
      .filter((x): x is string => !!x)
      .map(Number)
      .sort((a, b) => a - b);
  } catch {
    return [];
  }
}

export async function createProject(): Promise<Project> {
  return withLock(0, async () => {
    const nums = await listProjectNumbers();
    const n = (nums.at(-1) ?? 0) + 1;
    const project: Project = {
      projectId: `project_${n}`,
      serial: n,
      createdAt: new Date().toISOString(),
      participants: [emptyParticipant(1), emptyParticipant(2)],
    };
    await fs.mkdir(imagesDir(n), { recursive: true });
    await writeJson(projectFile(n), project);
    return project;
  });
}

export async function readProject(n: number): Promise<Project> {
  try {
    return JSON.parse(await fs.readFile(projectFile(n), "utf8")) as Project;
  } catch {
    throw new NotFoundError(`project_${n} does not exist. Create it on the admin page.`);
  }
}

/** Reads the project, lets `fn` change it, and writes it back (serialized per project). */
export function updateProject(n: number, fn: (project: Project) => void | Promise<void>): Promise<Project> {
  return withLock(n, async () => {
    const project = await readProject(n);
    await fn(project);
    await writeJson(projectFile(n), project);
    return project;
  });
}

/** Reads the project, lets `fn` change one participant, and writes it back (serialized per project). */
export function updateParticipant(
  n: number,
  pid: 1 | 2,
  fn: (p: Participant, project: Project) => void | Promise<void>,
): Promise<Project> {
  return withLock(n, async () => {
    const project = await readProject(n);
    const p = project.participants[pid - 1];
    await fn(p, project);
    p.updatedAt = new Date().toISOString();
    await writeJson(projectFile(n), project);
    return project;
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

export async function writeImage(n: number, fileName: string, data: Buffer) {
  await fs.mkdir(imagesDir(n), { recursive: true });
  await fs.writeFile(path.join(imagesDir(n), fileName), data);
}

export async function readImage(n: number, fileName: string): Promise<Buffer> {
  if (fileName.includes("/") || fileName.includes("\\") || fileName.startsWith(".")) throw new NotFoundError("Bad file name.");
  return fs.readFile(path.join(imagesDir(n), fileName));
}

export async function removeImage(n: number, fileName: string) {
  if (!fileName || fileName.includes("/") || fileName.includes("\\")) return;
  await fs.rm(path.join(imagesDir(n), fileName), { force: true });
}

/** Deletes every file of a participant (used when they decline consent). */
export async function removeParticipantImages(n: number, pid: 1 | 2) {
  try {
    for (const f of await fs.readdir(imagesDir(n))) {
      if (f.startsWith(`p${pid}_`) || f.endsWith(`_p${pid}${path.extname(f)}`)) await fs.rm(path.join(imagesDir(n), f), { force: true });
    }
  } catch {}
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
