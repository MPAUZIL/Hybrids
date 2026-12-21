import { NextResponse } from "next/server";
import { FlowError, getView } from "@/lib/phase-a/flow";
import { errorResponse } from "@/lib/phase-a/http";
import { draftStory } from "@/lib/phase-a/story";
import { parseParticipantId, parseProjectNumber, readImage, readProject, updateParticipant } from "@/lib/phase-a/store";
import { loadSettings } from "@/lib/settings-store";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Step 10: drafts the example story once (a reload returns the saved one). Body: { project, p } */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const n = parseProjectNumber(body.project);
    const pid = parseParticipantId(body.p);
    const [{ story: cfg }, project] = await Promise.all([loadSettings(), readProject(n)]);
    const p = project.participants[pid - 1];
    if (p.stage !== "story") throw new FlowError("This step is not open.");

    if (!p.object.story?.draft) {
      const draft = await draftStory(cfg, p, await readImage(n, p.object.imageFile));
      await updateParticipant(n, pid, (x) => {
        x.object.story ??= { draft: "", text: "" };
        // Two requests at once: keep the first draft so the participant's box doesn't change under them.
        if (!x.object.story.draft) x.object.story.draft = draft;
      });
    }
    return NextResponse.json(await getView(n, pid));
  } catch (e) {
    return errorResponse(e);
  }
}
