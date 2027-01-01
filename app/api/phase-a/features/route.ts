import { NextResponse } from "next/server";
import sharp from "sharp";
import { analyseFeatures, hasPoints } from "@/lib/phase-a/features";
import { FlowError, getView } from "@/lib/phase-a/flow";
import { errorResponse } from "@/lib/phase-a/http";
import { applyEdit, LabelError, parseEdit } from "@/lib/phase-a/labels";
import { makeRendering } from "@/lib/phase-a/rendering";
import { parseParticipantId, parseProjectNumber, readImage, readProject, updateParticipant } from "@/lib/phase-a/store";
import { emptyFeatures } from "@/lib/phase-a/types";
import { loadSettings } from "@/lib/settings-store";
import { runOnce } from "@/lib/storage";

export const runtime = "nodejs";
export const maxDuration = 180;

/**
 * Steps 12–13. The page calls the two parts of step 12 one after the other so it can say what is happening.
 * { project, p, phase: "render" }          → 16a: Gemini studio picture (once; `again: true` makes a new one and clears the labels)
 * { project, p, phase: "label" }           → 16b: Claude labels the features on that picture (once)
 * { project, p, edit }                     → 13: one change to the labels (update text/point, delete, add); no AI
 * Returns the new view.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const n = parseProjectNumber(body.project);
    const pid = parseParticipantId(body.p);
    const settings = await loadSettings();
    const { features: cfg, phaseA } = settings;
    const project = await readProject(n);
    const p = project.participants[pid - 1];
    if (p.stage !== "features") throw new FlowError("This step is not open.");
    /** As it is saved now; another request may have finished since `p` was read. */
    const current = async () => (await readProject(n)).participants[pid - 1];
    const reply = async () => NextResponse.json(await getView(n, pid));

    if (body.phase === "render") {
      if (p.object.rendering && !body.again) return reply();
      // A double click or a reload doesn't start it twice: the second request waits for the first.
      await runOnce(`features:${n}:${pid}:render`, async () => {
        if (!body.again && (await current()).object.rendering) return;
        const r = await makeRendering(settings.rendering, settings.image.model, n, pid, await readImage(n, p.object.imageFile), p.object.name);
        await updateParticipant(n, pid, (x) => {
          x.object.rendering = { file: r.file, url: r.url, source: r.source, w: r.w, h: r.h, bg: r.bg, ...(r.note && { note: r.note }) };
          // New picture: the old points no longer fit it.
          x.object.physicalFeatures = emptyFeatures();
        });
      });
      return reply();
    }

    const rendering = p.object.rendering;
    if (!rendering) throw new FlowError("The studio picture isn't ready yet.");

    if (body.edit) {
      try {
        const edit = parseEdit(body.edit);
        await updateParticipant(n, pid, (x) => {
          x.object.physicalFeatures = applyEdit(x.object.physicalFeatures, edit);
        });
      } catch (e) {
        if (e instanceof LabelError) throw new FlowError(e.message);
        throw e;
      }
      return reply();
    }

    {
      // On white: the models handle transparency unevenly.
      const jpeg = await sharp(await readImage(n, rendering.file)).flatten({ background: "#ffffff" }).jpeg({ quality: 92 }).toBuffer();
      // 16b. If it was already labelled (page reloaded), just return it.
      if (hasPoints(p.object.physicalFeatures)) return reply();
      await runOnce(`features:${n}:${pid}:label`, async () => {
        if (hasPoints((await current()).object.physicalFeatures)) return;
        const features = await analyseFeatures(cfg, phaseA.answersQuestions, p, jpeg);
        await updateParticipant(n, pid, (x) => {
          x.object.physicalFeatures = features;
        });
      });
      return reply();
    }
  } catch (e) {
    return errorResponse(e);
  }
}
