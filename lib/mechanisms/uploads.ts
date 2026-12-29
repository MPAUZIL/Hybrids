export const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** The storage key of a picture sent to /api/mechanisms/save/image. */
export function uploadKey(name: string) {
  if (!/^[0-9a-f-]{36}\.(png|jpg|webp)$/.test(name)) throw new Error("Unknown picture.");
  return `data/uploads/${name}`;
}
