import { NextResponse } from "next/server";
import { buildExport } from "@/lib/phase-a/export";
import { errorResponse } from "@/lib/phase-a/http";
import { parseProjectNumber } from "@/lib/phase-a/store";
import { isAdmin } from "@/lib/settings-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Builds project_N.zip, saves a copy in exports/, and downloads it. */
export async function GET(req: Request, ctx: { params: Promise<{ n: string }> }) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Wrong admin password." }, { status: 401 });
  try {
    const { n } = await ctx.params;
    const { fileName, data, savedTo } = await buildExport(parseProjectNumber(n));
    return new Response(new Uint8Array(data), {
      headers: {
        "content-type": "application/zip",
        "content-disposition": `attachment; filename="${fileName}"`,
        "x-saved-to": savedTo.replace(/\\/g, "/"),
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
