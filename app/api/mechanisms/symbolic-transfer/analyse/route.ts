import { NextResponse } from "next/server";
import { analyseFeatures } from "@/lib/mechanisms/symbolic-transfer-engine";
import { errorResponse, parseIds } from "../../http";

export const runtime = "nodejs";
export const maxDuration = 180;

/** Claude finds the symbolic and aesthetic features of both objects. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    return NextResponse.json({ analysis: await analyseFeatures(parseIds(body.ids)) });
  } catch (e) {
    return errorResponse(e);
  }
}
