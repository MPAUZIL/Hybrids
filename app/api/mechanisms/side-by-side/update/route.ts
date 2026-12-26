import { NextResponse } from "next/server";
import { updateDesign } from "@/lib/mechanisms/side-by-side-engine";
import { errorResponse, parseIds } from "../../http";
import { parseChanges, parseDesign, parseImage } from "../body";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Claude turns the changes in the use into a new design. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const changes = parseChanges(body.changes);
    if (!changes.length) throw new Error("Change something first.");
    return NextResponse.json({ design: await updateDesign(parseIds(body.ids), parseDesign(body.design), parseImage(body.image), changes) });
  } catch (e) {
    return errorResponse(e);
  }
}
