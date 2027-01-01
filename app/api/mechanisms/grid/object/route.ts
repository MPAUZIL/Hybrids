import { NextResponse } from "next/server";
import { MAX_DENSITY, MIN_DENSITY, SQUARES, cellCount } from "@/lib/mechanisms/grid";
import { makeGridObject } from "@/lib/mechanisms/grid-object";
import type { Side } from "@/lib/mechanisms/types";
import { errorResponse, parseIds } from "../../http";

export const runtime = "nodejs";
export const maxDuration = 120;

const whole = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(v)) || lo));

/** Gemini turns the square, as revealed, into one object. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const arrangement = String(body.arrangement || "");
    if (!arrangement.startsWith("data:image/")) throw new Error("Missing the grid.");
    const type = whole(body.type, 0, SQUARES);
    const density = whole(body.density, MIN_DENSITY, MAX_DENSITY);
    const sides: Side[] = (Array.isArray(body.sides) ? body.sides : []).map((s: unknown) => (s === "A" ? "A" : "B"));
    if (sides.length !== cellCount(type, density)) throw new Error("The grid is incomplete.");
    const image = await makeGridObject({
      ids: parseIds(body.ids),
      arrangement,
      type,
      density,
      sides,
      blackAndWhite: Number(body.colour) === 1,
      cuts: Number(body.cuts),
      form: Number(body.form),
      previous: typeof body.previous === "string" && body.previous.startsWith("data:image/") ? body.previous : undefined,
      fromForm: Number(body.fromForm),
    });
    return NextResponse.json({ image });
  } catch (e) {
    return errorResponse(e);
  }
}
