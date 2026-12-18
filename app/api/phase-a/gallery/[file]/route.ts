import { readGalleryFile } from "@/lib/phase-a/gallery";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  try {
    const { file } = await ctx.params;
    const { data, mime } = await readGalleryFile(decodeURIComponent(file));
    return new Response(new Uint8Array(data), {
      headers: { "content-type": mime, "cache-control": "no-cache" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
