import { readComponentPng } from "@/lib/mechanisms/decompose";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string; file: string }> }) {
  try {
    const { id, file } = await ctx.params;
    const png = await readComponentPng(decodeURIComponent(id), decodeURIComponent(file));
    return new Response(new Uint8Array(png), { headers: { "content-type": "image/png", "cache-control": "no-cache" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
