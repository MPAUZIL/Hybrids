import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { DATA_DIR } from "@/lib/phase-a/store";
import { dataUrlToInline } from "@/lib/gemini";
import type { Version } from "@/lib/mechanisms/types";
import { errorResponse, parseIds } from "../http";

export const runtime = "nodejs";

const HYBRIDS_DIR = path.join(DATA_DIR, "hybrids");
const ext = (mime: string) => (mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg");

/**
 * Saves a hybrid to data/hybrids/hybrid_N/: hybrid.json (its name, mechanism, objects, every version's
 * parameters) and one image per version (and, for Method 2, the arrangement it was made from). The chosen version is also saved as final.<ext>.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const ids = parseIds(body.ids);
    const versions: Version[] = Array.isArray(body.versions) ? body.versions.slice(0, 60) : [];
    const chosen = versions.find((v) => v.id === body.chosenId);
    if (!chosen?.image) throw new Error("Nothing to save yet.");

    await fs.mkdir(HYBRIDS_DIR, { recursive: true });
    const nums = (await fs.readdir(HYBRIDS_DIR)).map((d) => Number(/^hybrid_(\d+)$/.exec(d)?.[1] || 0));
    const n = Math.max(0, ...nums) + 1;
    const dir = path.join(HYBRIDS_DIR, `hybrid_${n}`);
    await fs.mkdir(dir);

    const record = [];
    for (const v of versions) {
      let file = "";
      if (v.image) {
        const img = dataUrlToInline(v.image);
        file = `${v.label}.${ext(img.mime)}`.replace(/[^\w.\-]/g, "_");
        await fs.writeFile(path.join(dir, file), Buffer.from(img.data, "base64"));
        if (v.id === chosen.id) await fs.writeFile(path.join(dir, `final.${ext(img.mime)}`), Buffer.from(img.data, "base64"));
      }
      let source = "";
      if (v.source?.startsWith("data:image/")) {
        const img = dataUrlToInline(v.source);
        source = `${v.label}_arrangement.${ext(img.mime)}`.replace(/[^\w.\-]/g, "_");
        await fs.writeFile(path.join(dir, source), Buffer.from(img.data, "base64"));
      }
      record.push({ id: v.id, label: v.label, title: v.title, description: v.description, params: v.params, idea: v.idea, file, ...(source && { source }) });
    }
    await fs.writeFile(
      path.join(dir, "hybrid.json"),
      JSON.stringify(
        {
          mechanism: String(body.mechanism || ""),
          name: String(body.name || chosen.title).trim().slice(0, 80),
          savedAt: new Date().toISOString(),
          objects: ids,
          analysis: body.analysis ?? null,
          chosen: chosen.id,
          versions: record,
        },
        null,
        2,
      ),
    );
    return NextResponse.json({ saved: `data/hybrids/hybrid_${n}` });
  } catch (e) {
    return errorResponse(e);
  }
}
