import { NextResponse } from "next/server";
import { FlowError, getView } from "@/lib/phase-a/flow";
import { errorResponse } from "@/lib/phase-a/http";
import { suggestOpenings } from "@/lib/phase-a/story";
import { parseParticipantId, parseProjectNumber, readImage, readProject, updateParticipant } from "@/lib/phase-a/store";
import { loadSettings } from "@/lib/settings-store";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Step 10: suggests the three opening words once (a reload returns the saved ones). Body: { project, p } */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const n = parseProjectNumber(body.project);
    const pid = parseParticipantId(body.p);
    const [{ story: cfg }, project] = await Promise.all([loadSettings(), readProject(n)]);
    const p = project.participants[pid - 1];
    if (p.stage !== "story") throw new FlowError("This step is not open.");

    if (!p.object.story?.openings?.length) {
      const openings = await suggestOpenings(cfg, p, await readImage(n, p.object.imageFile));
      await updateParticipant(n, pid, (x) => {
        x.object.story ??= { openings: [], text: "" };
        // Two requests at once: keep the first openings so the rows don't change under the participant.
        if (!x.object.story.openings?.length) x.object.story.openings = openings;
      });
    }
    return NextResponse.json(await getView(n, pid));
  } catch (e) {
    return errorResponse(e);
  }
}
