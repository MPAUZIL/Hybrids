import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { storage } from "@/lib/storage";
import { errorResponse } from "../../http";
import { EXT } from "@/lib/mechanisms/uploads";

export const runtime = "nodejs";

/** Takes one picture of a hybrid that is about to be saved (the body is the picture itself). Returns its name for POST /api/mechanisms/save. */
export async function POST(req: Request) {
  try {
    const ext = EXT[(req.headers.get("content-type") || "").split(";")[0]];
    if (!ext) throw new Error("That file is not a picture.");
    const data = Buffer.from(await req.arrayBuffer());
    if (!data.length) throw new Error("The picture is empty.");
    const upload = `${randomUUID()}.${ext}`;
    await storage.writeFile(`data/uploads/${upload}`, data);
    return NextResponse.json({ upload });
  } catch (e) {
    return errorResponse(e);
  }
}
