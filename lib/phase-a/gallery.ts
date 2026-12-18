import { promises as fs } from "fs";
import path from "path";
import { MIME } from "./store";

/** The gallery folder in the project root. New files appear on the next page load. */
export const GALLERY_DIR = path.join(process.cwd(), "Identity_objects_gallery");

export interface GalleryItem {
  file: string;
  label: string;
  url: string;
}

export const galleryLabel = (file: string) =>
  path.basename(file, path.extname(file)).replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();

export async function listGallery(): Promise<GalleryItem[]> {
  let files: string[] = [];
  try {
    files = await fs.readdir(GALLERY_DIR);
  } catch {
    return [];
  }
  return files
    .filter((f) => MIME[path.extname(f).toLowerCase()] && !f.startsWith("."))
    .sort((a, b) => a.localeCompare(b))
    .map((file) => ({ file, label: galleryLabel(file), url: `/api/phase-a/gallery/${encodeURIComponent(file)}` }));
}

/** Reads one gallery file. Only names that are really in the folder are accepted. */
export async function readGalleryFile(file: string): Promise<{ data: Buffer; mime: string }> {
  const items = await listGallery();
  const item = items.find((i) => i.file === file);
  if (!item) throw new Error("That gallery image no longer exists.");
  return {
    data: await fs.readFile(path.join(GALLERY_DIR, item.file)),
    mime: MIME[path.extname(item.file).toLowerCase()],
  };
}
