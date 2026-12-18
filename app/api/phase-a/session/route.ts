import { NextResponse } from "next/server";
import { getView, runAction, type Action } from "@/lib/phase-a/flow";
import { errorResponse } from "@/lib/phase-a/http";
import { parseParticipantId, parseProjectNumber } from "@/lib/phase-a/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET ?project=N&p=1 → the participant's record and their partner's name. */
export async function GET(req: Request) {
  try {
    const q = new URL(req.url).searchParams;
    return NextResponse.json(await getView(parseProjectNumber(q.get("project")), parseParticipantId(q.get("p"))));
  } catch (e) {
    return errorResponse(e);
  }
}

/** POST { project, p, action, ... } → runs one step of the flow and returns the new view. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const n = parseProjectNumber(body.project);
    const pid = parseParticipantId(body.p);
    await runAction(n, pid, body as Action);
    return NextResponse.json(await getView(n, pid));
  } catch (e) {
    return errorResponse(e);
  }
}
