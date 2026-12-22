import { NextResponse } from "next/server";
import { listObjects, prepareFromGallery } from "@/lib/mechanisms/objects";
import { listGallery } from "@/lib/phase-a/gallery";
import { errorResponse } from "../http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Prepared cutouts, plus gallery pictures that have no cutout yet. */
export async function GET() {
  const [objects, gallery] = await Promise.all([listObjects(), listGallery()]);
  const ready = new Set(objects.map((o) => o.id));
  const unprepared = gallery.filter((g) => !ready.has(g.file.replace(/\.[^.]+$/, "")));
  return NextResponse.json({ objects, unprepared });
}

/** Makes a transparent cutout of a gallery picture. */
export async function POST(req: Request) {
  try {
    const { galleryFile } = await req.json();
    return NextResponse.json({ object: await prepareFromGallery(String(galleryFile || "")) });
  } catch (e) {
    return errorResponse(e);
  }
}
