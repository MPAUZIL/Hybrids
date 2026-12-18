import { NextResponse } from "next/server";
import { analyseFeatures, correctFeatures, featureCount } from "@/lib/phase-a/features";
import { FlowError, getView } from "@/lib/phase-a/flow";
import { errorResponse } from "@/lib/phase-a/http";
import { makeThumbnails } from "@/lib/phase-a/images";
import { parseParticipantId, parseProjectNumber, readImage, readProject, updateParticipant } from "@/lib/phase-a/store";
import { loadSettings } from "@/lib/settings-store";

export const runtime = "nodejs";
export const maxDuration = 180;

/**
 * Steps 16–17.
 * { project, p }           → builds the table (first time only)
 * { project, p, message }  → applies a correction from the chat
 * Returns the new view plus `moveOn` when the participant asked to go on.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const n = parseProjectNumber(body.project);
    const pid = parseParticipantId(body.p);
    const message = typeof body.message === "string" ? body.message.trim().slice(0, 2000) : "";
    const [{ features: cfg, phaseA }, project] = await Promise.all([loadSettings(), readProject(n)]);
    const p = project.participants[pid - 1];
    if (p.stage !== "features") throw new FlowError("This step is not open.");
    const jpeg = await readImage(n, p.object.imageFile);

    if (!message) {
      // First pass. If it was already built (page reloaded), just return it.
      if (featureCount(p.object.physicalFeatures) > 0) return NextResponse.json({ ...(await getView(n, pid)), moveOn: false });
      const features = await analyseFeatures(cfg, p, jpeg, phaseA.analysisQuestions);
      await makeThumbnails(n, pid, p.object.imageFile, features);
      await updateParticipant(n, pid, (x) => {
        x.object.physicalFeatures = features;
        x.chat.push({ from: "bot", text: phaseA.featuresText, stage: "features", at: new Date().toISOString() });
      });
      return NextResponse.json({ ...(await getView(n, pid)), moveOn: false });
    }

    const result = await correctFeatures(cfg, p, jpeg, message);
    await makeThumbnails(n, pid, p.object.imageFile, result.features);
    await updateParticipant(n, pid, (x) => {
      const at = new Date().toISOString();
      x.object.physicalFeatures = result.features;
      x.chat.push({ from: "user", text: message, stage: "features", at });
      if (result.reply) x.chat.push({ from: "bot", text: result.reply, stage: "features", at });
    });
    return NextResponse.json({ ...(await getView(n, pid)), moveOn: result.moveOn });
  } catch (e) {
    return errorResponse(e);
  }
}
