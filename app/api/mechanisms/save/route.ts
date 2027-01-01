import { NextResponse } from "next/server";
import { storage } from "@/lib/storage";
import { extOf, readUpload, recordVersions } from "@/lib/mechanisms/record";
import { errorResponse, parseIds } from "../http";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * The test page /mechanisms (step B3 saves into the project instead): saves a hybrid to data/hybrids/hybrid_N/: hybrid.json (its name, mechanism, objects, every version's
 * parameters) and one image per version (and, for Method 2, the arrangement it was made from). The chosen version is also saved as final.<ext>.
 * The pictures arrive first, one by one (./image); here `image` and `source` are their names.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const ids = parseIds(body.ids);
    const { chosen, upload, record, moves } = recordVersions(body.versions, body.chosenId);
    const final = await readUpload(upload);

    const hybrid = {
      mechanism: String(body.mechanism || ""),
      name: String(body.name || chosen.title || "").trim().slice(0, 80),
      savedAt: new Date().toISOString(),
      objects: ids,
      analysis: body.analysis ?? null,
      chosen: chosen.id,
      versions: record,
    };
    const taken = (await storage.list("data/hybrids/")).map((k) => Number(/^data\/hybrids\/hybrid_(\d+)\//.exec(k)?.[1] || 0));
    // The record takes the number; two at once: the second goes on to the next.
    let n = Math.max(0, ...taken) + 1;
    while (!(await storage.createJson(`data/hybrids/hybrid_${n}/hybrid.json`, hybrid))) n++;
    const dir = `data/hybrids/hybrid_${n}`;
    await storage.writeFile(`${dir}/final.${extOf(upload)}`, final);
    await Promise.all(moves.map((m) => storage.renameFile(m.from, `${dir}/${m.file}`)));
    return NextResponse.json({ saved: dir });
  } catch (e) {
    return errorResponse(e);
  }
}
