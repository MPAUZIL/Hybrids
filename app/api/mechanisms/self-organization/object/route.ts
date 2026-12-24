import { NextResponse } from "next/server";
import { makeObject } from "@/lib/mechanisms/self-organization-object";
import { errorResponse, parseIds } from "../../http";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Gemini turns the arrangement in the box into one object. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const arrangement = String(body.arrangement || "");
    if (!arrangement.startsWith("data:image/")) throw new Error("Missing the arrangement.");
    const previous = typeof body.previous === "string" && body.previous.startsWith("data:image/") ? body.previous : undefined;
    const image = await makeObject({ ids: parseIds(body.ids), arrangement, form: Number(body.form), previous, fromForm: Number(body.fromForm) });
    return NextResponse.json({ image });
  } catch (e) {
    return errorResponse(e);
  }
}
