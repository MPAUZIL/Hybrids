import { NextResponse } from "next/server";
import { MAX_USE } from "@/lib/mechanisms/plus-and-minus";
import { makePlusMinusObject } from "@/lib/mechanisms/plus-and-minus-object";
import { errorResponse } from "../../http";
import { parsePile } from "../body";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Gemini turns the pile of sheets into one object. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const use = String(body.use || "").replace(/\s+/g, " ").trim().slice(0, MAX_USE);
    const image = await makePlusMinusObject({ ...parsePile(body), form: Number(body.form), use });
    return NextResponse.json({ image });
  } catch (e) {
    return errorResponse(e);
  }
}
