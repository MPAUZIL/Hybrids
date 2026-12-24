import { NextResponse } from "next/server";
import { analyseAxes } from "@/lib/mechanisms/negotiation-engine";
import { errorResponse, parseIds } from "../../http";

export const runtime = "nodejs";
export const maxDuration = 180;

/** Claude describes where both objects stand on every fixed quality. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    return NextResponse.json({ axes: await analyseAxes(parseIds(body.ids)) });
  } catch (e) {
    return errorResponse(e);
  }
}
