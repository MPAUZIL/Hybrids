import { NextResponse } from "next/server";
import { drawVersion } from "@/lib/mechanisms/engine";
import type { Params } from "@/lib/mechanisms/types";
import { errorResponse, parseIds } from "../../http";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Gemini draws one version from the parameters. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const params: Params = body.params && typeof body.params === "object" ? body.params : {};
    const previous = typeof body.previous === "string" && body.previous.startsWith("data:image/") ? body.previous : undefined;
    const fromParams: Params | undefined = body.fromParams && typeof body.fromParams === "object" ? body.fromParams : undefined;
    const image = await drawVersion({
      ids: parseIds(body.ids),
      params,
      idea: String(body.idea || "").slice(0, 3000),
      previous,
      fromParams,
    });
    return NextResponse.json({ image });
  } catch (e) {
    return errorResponse(e);
  }
}
