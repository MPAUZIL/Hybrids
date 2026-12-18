import path from "path";
import { MIME, parseProjectNumber, readImage } from "@/lib/phase-a/store";

export const runtime = "nodejs";

/** Serves an image from data/project_N/images/ (object photos and table thumbnails). */
export async function GET(_req: Request, ctx: { params: Promise<{ n: string; file: string }> }) {
  try {
    const { n, file } = await ctx.params;
    const name = decodeURIComponent(file);
    const data = await readImage(parseProjectNumber(n), name);
    return new Response(new Uint8Array(data), {
      headers: {
        "content-type": MIME[path.extname(name).toLowerCase()] || "application/octet-stream",
        "cache-control": "private, max-age=31536000, immutable", // URLs carry ?v=<version>
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
