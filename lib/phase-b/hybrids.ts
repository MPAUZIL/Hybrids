/** The hybrid object of a project. Until step B3 (the mechanisms) is connected, it is chosen on the admin page from the saved ones (data/hybrids/). */
import path from "path";
import { updateProject, writeImage } from "../phase-a/store";
import { storage } from "../storage";
import { StoryboardError, isWorking } from "./storyboard";

const DIR = "data/hybrids";

interface Saved {
  name?: string;
  mechanism?: string;
  chosen?: string;
  versions?: { id: string; description?: string }[];
}

const readSaved = (id: string) => storage.readJson<Saved>(`${DIR}/${id}/hybrid.json`);

export async function listHybrids(): Promise<{ id: string; name: string }[]> {
  const ids = (await storage.list(`${DIR}/`)).map((k) => /^data\/hybrids\/(hybrid_\d+)\/hybrid\.json$/.exec(k)?.[1]).filter((x): x is string => !!x);
  ids.sort((a, b) => Number(b.slice(7)) - Number(a.slice(7)));
  return Promise.all(ids.map(async (id) => ({ id, name: (await readSaved(id))?.name || id })));
}

/** Copies a saved hybrid into the project (`null` removes the choice). Refused once a storyboard exists. */
export async function setHybrid(n: number, id: string | null) {
  if (id !== null && !/^hybrid_\d+$/.test(id)) throw new StoryboardError("Unknown hybrid object.");
  let load: (() => Promise<{ saved: Saved; file: string; data: Buffer }>) | null = null;
  if (id)
    load = async () => {
      const file = (await storage.list(`${DIR}/${id}/`)).find((k) => /\/final\.(png|jpe?g|webp)$/i.test(k));
      const [saved, data] = await Promise.all([readSaved(id), file ? storage.readFile(file) : null]);
      if (!file || !saved || !data) throw new StoryboardError("This hybrid object has no picture.");
      return { saved, file, data };
    };
  const src = load ? await load() : null;
  const working = await isWorking(n);
  return updateProject(n, async (pr) => {
    if (pr.phaseB?.storyboard?.versions.length || working) throw new StoryboardError("The storyboard was already made with this object, so it can't be changed.");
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
