import { NextResponse } from "next/server";
import { analyseFeatures, correctFeatures, hasPoints } from "@/lib/phase-a/features";
import { FlowError, getView } from "@/lib/phase-a/flow";
import { errorResponse } from "@/lib/phase-a/http";
import { makeRendering } from "@/lib/phase-a/rendering";
import { parseParticipantId, parseProjectNumber, readImage, readProject, updateParticipant } from "@/lib/phase-a/store";
import { emptyFeatures } from "@/lib/phase-a/types";
import { loadSettings } from "@/lib/settings-store";

/** Step-16 work already running per participant, so a double click or a reload doesn't start it twice. */
const running = new Map<string, Promise<void>>();
function once(key: string, work: () => Promise<void>) {
  let job = running.get(key);
  if (!job) {
    job = work().finally(() => running.delete(key));
    running.set(key, job);
  }
  return job;
}

export const runtime = "nodejs";
export const maxDuration = 180;

/**
 * Steps 16–17. The page calls the two parts of step 16 one after the other so it can say what is happening.
 * { project, p, phase: "render" }          → 16a: Gemini studio picture (once; `again: true` makes a new one and clears the labels)
 * { project, p, phase: "label" }           → 16b: Claude labels the features on that picture (once)
 * { project, p, message }                  → 17: applies a correction from the chat
 * Returns the new view plus `moveOn` when the participant asked to go on.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const n = parseProjectNumber(body.project);
    const pid = parseParticipantId(body.p);
    const message = typeof body.message === "string" ? body.message.trim().slice(0, 2000) : "";
    const settings = await loadSettings();
    const { features: cfg, phaseA } = settings;
    const project = await readProject(n);
    const p = project.participants[pid - 1];
    if (p.stage !== "features") throw new FlowError("This step is not open.");
    const reply = async (moveOn = false) => NextResponse.json({ ...(await getView(n, pid)), moveOn });

    if (body.phase === "render") {
      if (p.object.rendering && !body.again) return reply();
      await once(`${n}:${pid}:render`, async () => {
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
    const jpeg = await readImage(n, rendering.file);

    if (!message) {
      // 16b. If it was already labelled (page reloaded), just return it.
      if (hasPoints(p.object.physicalFeatures)) return reply();
      await once(`${n}:${pid}:label`, async () => {
        const features = await analyseFeatures(cfg, p, jpeg);
        await updateParticipant(n, pid, (x) => {
          x.object.physicalFeatures = features;
          if (!x.chat.some((m) => m.stage === "features" && m.text === phaseA.featuresText))
            x.chat.push({ from: "bot", text: phaseA.featuresText, stage: "features", at: new Date().toISOString() });
        });
      });
      return reply();
    }

    const result = await correctFeatures(cfg, p, jpeg, message);
    await updateParticipant(n, pid, (x) => {
      const at = new Date().toISOString();
      x.object.physicalFeatures = result.features;
      x.chat.push({ from: "user", text: message, stage: "features", at });
      if (result.reply) x.chat.push({ from: "bot", text: result.reply, stage: "features", at });
    });
    return reply(result.moveOn);
  } catch (e) {
    return errorResponse(e);
  }
}
