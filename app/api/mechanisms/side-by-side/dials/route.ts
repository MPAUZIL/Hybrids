import { NextResponse } from "next/server";
import { makeDials } from "@/lib/mechanisms/side-by-side-engine";
import { errorResponse, parseIds } from "../../http";
import { parseDesign, parseImage } from "../body";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Claude prepares five controls over the use of this object. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    return NextResponse.json({ dials: await makeDials(parseIds(body.ids), parseDesign(body.design), parseImage(body.image)) });
  } catch (e) {
    return errorResponse(e);
  }
}
