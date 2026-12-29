import { NextResponse } from "next/server";
import { buildExport } from "@/lib/phase-a/export";
import { errorResponse } from "@/lib/phase-a/http";
import { parseProjectNumber } from "@/lib/phase-a/store";
import { isAdmin } from "@/lib/settings-store";
import { storage, usesDatabase } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Builds project_N.zip and downloads it. On a computer without a database a copy is also saved in exports/. */
export async function GET(req: Request, ctx: { params: Promise<{ n: string }> }) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Wrong admin password." }, { status: 401 });
  try {
    const { n } = await ctx.params;
    const { fileName, data } = await buildExport(parseProjectNumber(n));
    const copy = usesDatabase() ? "" : `exports/${fileName}`;
    if (copy) await storage.writeFile(copy, data);
    // In pieces: Vercel refuses whole answers over 4.5 MB, but not streamed ones.
    let at = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(c) {
        if (at >= data.length) return c.close();
        c.enqueue(new Uint8Array(data.subarray(at, (at += 256 * 1024))));
      },
    });
    return new Response(stream, {
      headers: {
        "content-type": "application/zip",
        "content-disposition": `attachment; filename="${fileName}"`,
        ...(copy && { "x-saved-to": copy }),
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
