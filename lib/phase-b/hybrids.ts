/** The hybrid object of a project. Until step B3 (the mechanisms) is connected, it is chosen on the admin page from data/hybrids/. */
import { promises as fs } from "fs";
import path from "path";
import { DATA_DIR, updateProject, writeImage } from "../phase-a/store";
import { StoryboardError, isWorking } from "./storyboard";

const DIR = path.join(DATA_DIR, "hybrids");

interface Saved {
  name?: string;
  mechanism?: string;
  chosen?: string;
  versions?: { id: string; description?: string }[];
}

const readSaved = async (id: string) => JSON.parse(await fs.readFile(path.join(DIR, id, "hybrid.json"), "utf8")) as Saved;

export async function listHybrids(): Promise<{ id: string; name: string }[]> {
  const dirs = await fs.readdir(DIR).catch(() => [] as string[]);
  const out = [];
  for (const id of dirs.filter((d) => /^hybrid_\d+$/.test(d)).sort((a, b) => Number(b.slice(7)) - Number(a.slice(7)))) {
    try {
      out.push({ id, name: (await readSaved(id)).name || id });
    } catch {}
  }
  return out;
}

/** Copies a saved hybrid into the project (`null` removes the choice). Refused once a storyboard exists. */
export async function setHybrid(n: number, id: string | null) {
  if (id !== null && !/^hybrid_\d+$/.test(id)) throw new StoryboardError("Unknown hybrid object.");
  let load: (() => Promise<{ saved: Saved; file: string; data: Buffer }>) | null = null;
  if (id)
    load = async () => {
      const file = (await fs.readdir(path.join(DIR, id)).catch(() => [] as string[])).find((f) => /^final\.(png|jpe?g|webp)$/i.test(f));
      if (!file) throw new StoryboardError("This hybrid object has no picture.");
      return { saved: await readSaved(id), file, data: await fs.readFile(path.join(DIR, id, file)) };
    };
  const src = load ? await load() : null;
  return updateProject(n, async (pr) => {
    if (pr.phaseB?.storyboard?.versions.length || isWorking(n)) throw new StoryboardError("The storyboard was already made with this object, so it can't be changed.");
    pr.phaseB ??= { steps: {} };
    if (!src || !id) {
      delete pr.phaseB.hybrid;
      return;
    }
    const imageFile = `${id}${path.extname(src.file).toLowerCase()}`;
    await writeImage(n, imageFile, src.data);
    pr.phaseB.hybrid = {
      name: src.saved.name || id,
      imageFile,
      description: src.saved.versions?.find((v) => v.id === src.saved.chosen)?.description || "",
      mechanism: src.saved.mechanism || "",
      sourceId: id,
      setAt: new Date().toISOString(),
    };
  });
}
