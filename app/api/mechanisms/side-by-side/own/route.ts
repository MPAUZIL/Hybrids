import { NextResponse } from "next/server";
import { MAX_OWN_LENGTH } from "@/lib/mechanisms/side-by-side";
import { planOwn } from "@/lib/mechanisms/side-by-side-engine";
import { errorResponse, parseIds } from "../../http";
import { parseUse } from "../body";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Claude designs an alternative for a use the pair wrote. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const use = parseUse(body.use, MAX_OWN_LENGTH);
    if (!use) throw new Error("Write what the object is for.");
    return NextResponse.json({ design: await planOwn(parseIds(body.ids), use) });
  } catch (e) {
    return errorResponse(e);
  }
}
