import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/phase-a/http";
import { parseProjectNumber } from "@/lib/phase-a/store";
import { PHASE_B_STEPS, type PhaseBStep } from "@/lib/phase-a/types";
import { completeStep, getActiveProject, ScreenError, screenState } from "@/lib/phase-b/screen";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The shared screen's move-on button (after the pair confirmed). Body: { project, step: "B1" } */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const n = parseProjectNumber(body.project);
    const step = body.step as PhaseBStep;
    if (!PHASE_B_STEPS.includes(step)) return NextResponse.json({ error: "Unknown step." }, { status: 400 });
    if ((await getActiveProject()) !== n) return NextResponse.json({ error: "This project is no longer on the shared screen." }, { status: 409 });
    try {
      await completeStep(n, step);
    } catch (e) {
      if (e instanceof ScreenError) return NextResponse.json({ error: e.message }, { status: 409 });
      throw e;
    }
    return NextResponse.json(await screenState());
  } catch (e) {
    return errorResponse(e);
  }
}
