import { NextResponse } from "next/server";
import { suggestUses } from "@/lib/mechanisms/plus-and-minus-uses";
import { errorResponse } from "../../http";
import { parsePile } from "../body";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Claude suggests three uses for an object made from this pile. */
export async function POST(req: Request) {
  try {
    return NextResponse.json({ uses: await suggestUses(parsePile(await req.json())) });
  } catch (e) {
    return errorResponse(e);
  }
}
