import { NextResponse } from "next/server";
import { drawDesign } from "@/lib/mechanisms/side-by-side-engine";
import { errorResponse, parseIds } from "../../http";
import { parseChanges, parseDesign, parseImage } from "../body";

export const runtime = "nodejs";
export const maxDuration = 200;

/** Gemini draws one design, Claude checks it, and a clear fault is drawn again once; the better drawing is returned. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const previous = body.previous ? parseImage(body.previous) : undefined;
    return NextResponse.json({ image: await drawDesign(parseIds(body.ids), parseDesign(body.design), previous, parseChanges(body.changes)) });
  } catch (e) {
    return errorResponse(e);
  }
}
