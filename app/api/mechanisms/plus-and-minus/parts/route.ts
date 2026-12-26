import { NextResponse } from "next/server";
import { layersOf } from "@/lib/mechanisms/layers";
import { errorResponse } from "../../http";

export const runtime = "nodejs";
export const maxDuration = 240;

/** The flat parts of one object (made once, then read from mechanisms/layers/). */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const id = String(body.id || "");
    if (!id) throw new Error("Missing object.");
    return NextResponse.json({ parts: await layersOf(id) });
  } catch (e) {
    return errorResponse(e);
  }
}
