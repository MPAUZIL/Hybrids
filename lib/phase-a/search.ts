/**
 * Web image search limited to openly licensed images.
 * Openverse only indexes Creative Commons / public-domain works; Wikimedia Commons is the fallback.
 * Both return licence, creator and source for every image.
 */
import type { ImageCredit, WebImageResult } from "./types";

const UA = "MediatingHybrids/0.1 (research prototype)";
const OPENVERSE = "https://api.openverse.org/v1/images/";
const COMMONS = "https://commons.wikimedia.org/w/api.php";

const stripHtml = (s: string) => s.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

async function getJson(url: string) {
  const r = await fetch(url, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
  return r.json();
}

interface OpenverseImage {
  id: string;
  title?: string;
  creator?: string;
  license?: string;
  license_version?: string;
  license_url?: string;
  foreign_landing_url?: string;
  url: string;
  thumbnail?: string;
}

const ovLicense = (i: OpenverseImage) =>
  i.license === "pdm" || i.license === "cc0"
    ? i.license.toUpperCase()
    : `CC ${(i.license || "").toUpperCase()} ${i.license_version || ""}`.trim();

async function searchOpenverse(q: string): Promise<WebImageResult[]> {
  const j = await getJson(`${OPENVERSE}?q=${encodeURIComponent(q)}&page_size=20`);
  return ((j.results || []) as OpenverseImage[]).map((i) => ({
    provider: "openverse" as const,
    id: i.id,
    thumbnail: i.thumbnail || i.url,
    title: i.title || "Untitled",
    creator: i.creator || "Unknown",
    license: ovLicense(i),
  }));
}

interface CommonsPage {
  pageid: number;
  title: string;
  imageinfo?: {
    url: string;
    thumburl?: string;
    descriptionurl: string;
    mime: string;
    extmetadata?: Record<string, { value: string }>;
  }[];
}

const commonsQuery = (params: Record<string, string>) =>
  `${COMMONS}?${new URLSearchParams({
    action: "query",
    format: "json",
    prop: "imageinfo",
    iiprop: "url|extmetadata|mime",
    iiurlwidth: "400",
    ...params,
  })}`;

const commonsCredit = (p: CommonsPage) => {
  const ii = p.imageinfo![0];
  const m = ii.extmetadata || {};
  return {
    title: stripHtml(m.ObjectName?.value || p.title.replace(/^File:/, "")),
    creator: stripHtml(m.Artist?.value || "Unknown"),
    license: stripHtml(m.LicenseShortName?.value || "See source"),
    licenseUrl: m.LicenseUrl?.value || "",
    sourceUrl: ii.descriptionurl,
  };
};

async function searchCommons(q: string): Promise<WebImageResult[]> {
  const j = await getJson(
    commonsQuery({ generator: "search", gsrsearch: `filetype:bitmap ${q}`, gsrnamespace: "6", gsrlimit: "24" }),
  );
  const pages = Object.values((j.query?.pages || {}) as Record<string, CommonsPage>);
  return pages
    .filter((p) => p.imageinfo?.[0] && /^image\/(jpeg|png|webp|gif)/.test(p.imageinfo[0].mime))
    .map((p) => {
      const c = commonsCredit(p);
      return {
        provider: "wikimedia" as const,
        id: String(p.pageid),
        thumbnail: p.imageinfo![0].thumburl || p.imageinfo![0].url,
        title: c.title,
        creator: c.creator,
        license: c.license,
      };
    });
}

export async function searchImages(q: string): Promise<{ results: WebImageResult[]; source: string }> {
  try {
    const results = await searchOpenverse(q);
    if (results.length) return { results, source: "Openverse" };
  } catch {}
  return { results: await searchCommons(q), source: "Wikimedia Commons" };
}

/** Looks the image up again at its provider (never trusting a URL from the browser) and downloads it. */
export async function downloadWebImage(
  provider: string,
  id: string,
): Promise<{ data: Buffer; credit: ImageCredit }> {
  let url: string;
  let credit: ImageCredit;
  if (provider === "openverse") {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Bad image id.");
    const i = (await getJson(`${OPENVERSE}${id}/`)) as OpenverseImage;
    url = i.url;
    credit = {
      title: i.title || "Untitled",
      creator: i.creator || "Unknown",
      license: ovLicense(i),
      licenseUrl: i.license_url || "",
      sourceUrl: i.foreign_landing_url || i.url,
      provider: "Openverse",
    };
  } else if (provider === "wikimedia") {
    if (!/^\d+$/.test(id)) throw new Error("Bad image id.");
    const j = await getJson(commonsQuery({ pageids: id, iiurlwidth: "1600" }));
    const p = j.query?.pages?.[id] as CommonsPage | undefined;
    if (!p?.imageinfo?.[0]) throw new Error("Image not found.");
    url = p.imageinfo[0].thumburl || p.imageinfo[0].url;
    credit = { ...commonsCredit(p), provider: "Wikimedia Commons" };
  } else {
    throw new Error("Unknown image source.");
  }

  const r = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`The image could not be downloaded (${r.status}). Try another one.`);
  if (!/^image\//.test(r.headers.get("content-type") || "")) throw new Error("That link is not an image. Try another one.");
  const data = Buffer.from(await r.arrayBuffer());
  return { data, credit };
}
