import { readObjectPng } from "@/lib/mechanisms/objects";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const png = await readObjectPng(decodeURIComponent(id));
    return new Response(new Uint8Array(png), { headers: { "content-type": "image/png", "cache-control": "no-cache" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
