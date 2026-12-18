import { NextResponse } from "next/server";
import { searchImages } from "@/lib/phase-a/search";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET ?q=… → openly licensed images from Openverse (fallback: Wikimedia Commons). */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") || "").trim().slice(0, 200);
  if (!q) return NextResponse.json({ results: [], source: "" });
  try {
    return NextResponse.json(await searchImages(q));
  } catch {
    return NextResponse.json(
      { error: "The image search is not reachable right now. Try again, or use the gallery or an upload." },
      { status: 502 },
    );
  }
}
