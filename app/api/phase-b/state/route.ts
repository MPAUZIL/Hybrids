import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/phase-a/http";
import { screenState } from "@/lib/phase-b/screen";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What the shared screen shows now. Loaded by /phase-b whenever /api/live says something changed. */
export async function GET() {
  try {
    return NextResponse.json(await screenState(), { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}
