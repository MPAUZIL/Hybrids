import { NextResponse } from "next/server";
import { storage } from "@/lib/storage";
import type { Version } from "@/lib/mechanisms/types";
import { errorResponse, parseIds } from "../http";
import { uploadKey } from "./files";

export const runtime = "nodejs";
export const maxDuration = 60;

const extOf = (file: string) => file.slice(file.lastIndexOf(".") + 1);

/**
 * Saves a hybrid to data/hybrids/hybrid_N/: hybrid.json (its name, mechanism, objects, every version's
 * parameters) and one image per version (and, for Method 2, the arrangement it was made from). The chosen version is also saved as final.<ext>.
 * The pictures arrive first, one by one (./image); here `image` and `source` are their names.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const ids = parseIds(body.ids);
    const versions: Version[] = Array.isArray(body.versions) ? body.versions.slice(0, 60) : [];
    const chosen = versions.find((v) => v.id === body.chosenId);
    if (!chosen?.image) throw new Error("Nothing to save yet.");

    const moves: { from: string; file: string }[] = [];
    const record = versions.map((v) => {
      const place = (upload: string | undefined, suffix = "") => {
        if (!upload) return "";
        const file = `${v.label}${suffix}.${extOf(upload)}`.replace(/[^\w.\-]/g, "_");
        moves.push({ from: uploadKey(upload), file });
        return file;
      };
      const file = place(v.image);
      const source = place(v.source, "_arrangement");
      return { id: v.id, label: v.label, title: v.title, description: v.description, params: v.params, idea: v.idea, file, ...(source && { source }) };
    });
    const final = await storage.readFile(uploadKey(chosen.image));
    if (!final) throw new Error("The pictures didn't arrive. Try again.");

    const hybrid = {
      mechanism: String(body.mechanism || ""),
      name: String(body.name || chosen.title).trim().slice(0, 80),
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
    await storage.writeFile(`${dir}/final.${extOf(chosen.image)}`, final);
    await Promise.all(moves.map((m) => storage.renameFile(m.from, `${dir}/${m.file}`)));
    return NextResponse.json({ saved: dir });
  } catch (e) {
    return errorResponse(e);
  }
}
