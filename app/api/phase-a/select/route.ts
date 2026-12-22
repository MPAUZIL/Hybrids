import { NextResponse } from "next/server";
import { FlowError, getView } from "@/lib/phase-a/flow";
import { readGalleryFile } from "@/lib/phase-a/gallery";
import { errorResponse } from "@/lib/phase-a/http";
import { saveSelection } from "@/lib/phase-a/images";
import { downloadWebImage } from "@/lib/phase-a/search";
import { parseParticipantId, parseProjectNumber, updateParticipant } from "@/lib/phase-a/store";
import type { ImageCredit } from "@/lib/phase-a/types";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Steps 5–7: saves the chosen picture as the participant's current selection (step 8 preview).
 * Body: { project, p, source: "upload", data: <data URL> }
 *     | { project, p, source: "gallery", file }
 *     | { project, p, source: "web_search", provider, id }
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const n = parseProjectNumber(body.project);
    const pid = parseParticipantId(body.p);

    let data: Buffer;
    let credit: ImageCredit | null = null;
    let galleryFile = "";
    if (body.source === "upload") {
      if (body.rightsConfirmed !== true) throw new FlowError("Please confirm the statement about the photo before uploading.");
      const m = /^data:image\/[\w.+-]+;base64,(.+)$/.exec(String(body.data || ""));
      if (!m) throw new FlowError("That file is not an image.");
      data = Buffer.from(m[1], "base64");
    } else if (body.source === "gallery") {
      galleryFile = String(body.file || "");
      data = (await readGalleryFile(galleryFile)).data;
    } else if (body.source === "web_search") {
      ({ data, credit } = await downloadWebImage(String(body.provider), String(body.id)));
    } else {
      throw new FlowError("Unknown image source.");
    }

    const saved = await saveSelection(n, pid, data);
    await updateParticipant(n, pid, (p) => {
      if (p.stage !== "object") throw new FlowError("The object is already confirmed.");
      p.object.imageSource = body.source;
      p.object.imageFile = saved.fileName;
      p.object.imageUrlOrData = saved.url;
      p.object.imageCredit = credit;
      p.object.galleryFile = galleryFile;
      p.object.uploadRightsConfirmedAt = body.source === "upload" ? new Date().toISOString() : "";
    });
    return NextResponse.json(await getView(n, pid));
  } catch (e) {
    return errorResponse(e);
  }
}
