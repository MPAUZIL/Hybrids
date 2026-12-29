/** Turns the versions a mechanism sends into what is saved: the pictures (which arrived before) get their final names. Server only. */
import { uploadKey } from "./uploads";
import { storage } from "../storage";
import type { Version } from "./types";

export const extOf = (file: string) => file.slice(file.lastIndexOf(".") + 1);

export function recordVersions(sent: unknown, chosenId: unknown, prefix = "") {
  const versions: Version[] = Array.isArray(sent) ? sent.slice(0, 60) : [];
  const chosen = versions.find((v) => v.id === chosenId);
  if (!chosen?.image) throw new Error("Nothing to save yet.");
  const moves: { from: string; file: string }[] = [];
  const used = new Set<string>();
  const place = (upload: string | undefined, label: string) => {
    if (!upload) return "";
    let base = `${prefix}${label}`.replace(/[^\w.\-]/g, "_");
    while (used.has(base)) base += "_";
    used.add(base);
    const file = `${base}.${extOf(upload)}`;
    moves.push({ from: uploadKey(upload), file });
    return file;
  };
  const record = versions.map((v) => {
    const file = place(v.image, v.label);
    const source = place(v.source, `${v.label}_arrangement`);
    return {
      id: String(v.id), label: String(v.label), title: String(v.title || ""), description: String(v.description || ""), params: v.params ?? {}, idea: String(v.idea || ""), file,
      ...(source && { source }), ...(v.error && { error: String(v.error).slice(0, 300) }),
    };
  });
  return { chosen, upload: chosen.image, record, moves };
}

export async function readUpload(name: string): Promise<Buffer> {
  const data = await storage.readFile(uploadKey(name));
  if (!data) throw new Error("The pictures didn't arrive. Try again.");
  return data;
}
