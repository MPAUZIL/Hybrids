import { NextResponse } from "next/server";
import { listGallery } from "@/lib/phase-a/gallery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Lists Identity_objects_gallery/ on every request, so new files show up right away. */
export async function GET() {
  return NextResponse.json({ items: await listGallery() });
}
