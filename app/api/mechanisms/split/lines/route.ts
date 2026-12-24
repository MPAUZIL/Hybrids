import { NextResponse } from "next/server";
import { lineDrawing } from "@/lib/mechanisms/lines";
import { errorResponse } from "../../http";

export const runtime = "nodejs";
export const maxDuration = 120;

/** The line drawing of one object (drawn once, then read from mechanisms/lines/). fresh: true draws it again. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const id = String(body.id || "");
    if (!id) throw new Error("Missing object.");
    return NextResponse.json({ url: await lineDrawing(id, body.fresh === true) });
  } catch (e) {
    return errorResponse(e);
  }
}
