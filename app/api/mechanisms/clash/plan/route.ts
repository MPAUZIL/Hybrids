import { NextResponse } from "next/server";
import { planAlternatives } from "@/lib/mechanisms/engine";
import { errorResponse, parseIds } from "../../http";

export const runtime = "nodejs";
export const maxDuration = 180;

/** Claude analyses both objects and proposes 4 alternatives (no images yet). */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    return NextResponse.json(await planAlternatives(parseIds(body.ids)));
  } catch (e) {
    return errorResponse(e);
  }
}
