import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/phase-a/http";
import { parseProjectNumber } from "@/lib/phase-a/store";
import { listHybrids, setHybrid } from "@/lib/phase-b/hybrids";
import { StoryboardError } from "@/lib/phase-b/storyboard";
import { isAdmin } from "@/lib/settings-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admin: the saved hybrid objects (temporary, until step B3 hands its result over by itself). */
export async function GET(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Wrong admin password." }, { status: 401 });
  return NextResponse.json({ hybrids: await listHybrids() });
}

/** Admin: choose the hybrid object of a project. Body: { project: N, hybrid: "hybrid_1" | null } */
export async function POST(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Wrong admin password." }, { status: 401 });
  try {
    const body = await req.json();
    const pr = await setHybrid(parseProjectNumber(body.project), body.hybrid ? String(body.hybrid) : null);
    return NextResponse.json({ hybrid: pr.phaseB?.hybrid?.sourceId ?? "" });
  } catch (e) {
    if (e instanceof StoryboardError) return NextResponse.json({ error: e.message }, { status: 409 });
    return errorResponse(e);
  }
}
