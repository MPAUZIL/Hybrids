import { NextResponse } from "next/server";
import { planAlternatives } from "@/lib/mechanisms/side-by-side-engine";
import { errorResponse, parseIds } from "../../http";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Claude designs three alternatives from the two objects. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    return NextResponse.json({ alternatives: await planAlternatives(parseIds(body.ids)) });
  } catch (e) {
    return errorResponse(e);
  }
}
