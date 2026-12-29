import { after, NextResponse } from "next/server";
import { errorResponse } from "@/lib/phase-a/http";
import { parseProjectNumber } from "@/lib/phase-a/store";
import { getActiveProject, screenState } from "@/lib/phase-b/screen";
import { act, StoryboardError } from "@/lib/phase-b/storyboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** The AI work after the response counts too: the text, then up to seven pictures. */
export const maxDuration = 300;

/**
 * Step B4 on the shared screen. Body: { project, action, … }; the actions are in lib/phase-b/storyboard.ts.
 * AI work continues after the response; the screen follows it through /api/live and /api/phase-b/state.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const n = parseProjectNumber(body.project);
    if ((await getActiveProject()) !== n) return NextResponse.json({ error: "This project is no longer on the shared screen." }, { status: 409 });
    try {
      const job = await act(n, body);
      if (job) after(job);
    } catch (e) {
      if (e instanceof StoryboardError) return NextResponse.json({ error: e.message }, { status: 409 });
      throw e;
    }
    return NextResponse.json(await screenState());
  } catch (e) {
    return errorResponse(e);
  }
}
