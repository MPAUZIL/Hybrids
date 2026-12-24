import { readLinePng } from "@/lib/mechanisms/lines";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const png = await readLinePng(decodeURIComponent(id));
    return new Response(new Uint8Array(png), { headers: { "content-type": "image/png", "cache-control": "no-cache" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
