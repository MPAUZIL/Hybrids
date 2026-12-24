import { NextResponse } from "next/server";
import { describeAxis } from "@/lib/mechanisms/negotiation-engine";
import { errorResponse, parseIds } from "../../http";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Claude places both objects on a quality the participants added. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const quality = String(body.quality || "").trim().slice(0, 60);
    if (!quality) throw new Error("Name the quality first.");
    return NextResponse.json({ axis: await describeAxis(parseIds(body.ids), quality) });
  } catch (e) {
    return errorResponse(e);
  }
}
