import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/phase-a/http";
import { parseProjectNumber } from "@/lib/phase-a/store";
import { act, MechanismError } from "@/lib/phase-b/mechanisms";
import { getActiveProject, screenState } from "@/lib/phase-b/screen";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Preparing the two objects can take two pictures from Gemini. */
export const maxDuration = 300;

/** Step B3 on the shared screen. Body: { project, action, … }; the actions are in lib/phase-b/mechanisms.ts. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const n = parseProjectNumber(body.project);
    if ((await getActiveProject()) !== n) return NextResponse.json({ error: "This project is no longer on the shared screen." }, { status: 409 });
    try {
      const objects = await act(n, body);
      return NextResponse.json(objects ? { objects } : await screenState());
    } catch (e) {
      if (e instanceof MechanismError) return NextResponse.json({ error: e.message }, { status: 409 });
      throw e;
    }
  } catch (e) {
    return errorResponse(e);
  }
}
