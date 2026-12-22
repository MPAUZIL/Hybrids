import { NextResponse } from "next/server";
import { decompose } from "@/lib/mechanisms/decompose";
import { errorResponse } from "../../http";

export const runtime = "nodejs";
export const maxDuration = 240;

/** The components of one object (decomposed once, then read from the cache). fresh: true decomposes again. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const id = String(body.id || "");
    if (!id) throw new Error("Missing object.");
    return NextResponse.json({ components: await decompose(id, body.fresh === true) });
  } catch (e) {
    return errorResponse(e);
  }
}
