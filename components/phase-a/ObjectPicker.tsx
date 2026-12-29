"use client";

import { useEffect, useRef, useState } from "react";
import { fill, type Settings } from "@/lib/settings-defaults";
import type { SessionView, WebImageResult } from "@/lib/phase-a/types";
import { THEME_TOPIC } from "@/lib/storage/topics";
import { useLive } from "../useLive";
import { call, fileToJpeg } from "./api";

interface GalleryItem {
  file: string;
  label: string;
  url: string;
}

interface Props {
  t: Settings["phaseA"];
  view: SessionView;
  project: number;
  p: 1 | 2;
  onView: (v: SessionView) => void;
}

const seenTheme = (key: string) => {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
};

/** Steps 4–9: guidance to think of an object, then three ways to pick a picture, a preview that always shows the latest choice, and naming to confirm. */
export default function ObjectPicker({ t, view, project, p, onView }: Props) {
  const obj = view.participant.object;
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [gallery, setGallery] = useState<GalleryItem[] | null>(null);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<WebImageResult[] | null>(null);
  const [searchSource, setSearchSource] = useState("");
  const [searching, setSearching] = useState(false);
  const [over, setOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // Step 5 needs the rights statement ticked; steps 6–7 open only for someone without a photo of their own.
  const [agreed, setAgreed] = useState(false);
  const agreedRef = useRef(false);
  agreedRef.current = agreed;
  const [showAlt, setShowAlt] = useState(
    obj.imageSource === "gallery" || obj.imageSource === "web_search",
  );
  // Step 4 has two screens. A theme switched on, off or changed meanwhile brings the guidance back.
  const keep = `pa-theme-${project}-${p}`; // the theme they last read
  const [theme, setTheme] = useState(view.theme);
  const [guide, setGuide] = useState(() => !obj.imageFile || seenTheme(keep) !== view.theme);
  const themeRef = useRef(view.theme);
  const guideRef = useRef(guide);
  guideRef.current = guide;
  const loadTheme = async () => {
    const now = (await call<{ theme: string }>("/api/phase-a/theme")).theme;
    if (now === themeRef.current) return;
    themeRef.current = now;
    setTheme(now);
    setGuide(true);
    setError("");
    window.scrollTo(0, 0);
  };
  useLive(loadTheme, (topic) => topic === THEME_TOPIC);
  const go = (toGuide: boolean) => {
    if (!toGuide) {
      try {
        localStorage.setItem(keep, theme);
      } catch {}
    }
    setGuide(toGuide);
    window.scrollTo(0, 0);
  };
  const NEED_AGREE =
    "Please tick this box before you add a photo.";

  useEffect(() => {
    call<{ items: GalleryItem[] }>("/api/phase-a/gallery")
      .then((j) => setGallery(j.items))
      .catch(() => setGallery([]));
  }, []);

  const select = async (body: Record<string, unknown>, label: string) => {
    setBusy(label);
    setError("");
    try {
      onView(await call("/api/phase-a/select", { project, p, ...body }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  const upload = async (blob: Blob) => {
    if (!agreedRef.current) {
      setError(NEED_AGREE);
      return;
    }
    try {
      await select(
        {
          source: "upload",
          data: await fileToJpeg(blob),
          rightsConfirmed: true,
        },
        "upload",
      );
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // Ctrl+V anywhere on this screen pastes a picture.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items || [])].find((i) =>
        i.type.startsWith("image/"),
      );
      if (guideRef.current || !item || (e.target as HTMLElement)?.closest?.("input, textarea"))
        return;
      e.preventDefault();
      upload(item.getAsFile()!);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const search = async () => {
    if (!q.trim()) return;
    setSearching(true);
    setError("");
    try {
      const j = await call<{ results: WebImageResult[]; source: string }>(
        `/api/phase-a/search?q=${encodeURIComponent(q)}`,
      );
      setResults(j.results);
      setSearchSource(j.source);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSearching(false);
    }
  };

  const confirm = async () => {
    setBusy("confirm");
    setError("");
    try {
      onView(
        await call("/api/phase-a/session", {
          project,
          p,
          action: "confirmObject",
          name,
          theme,
        }),
      );
    } catch (e) {
      setError((e as Error).message);
      setBusy("");
      loadTheme().catch(() => {}); // the theme may have changed a moment ago
    }
  };

  const credit = obj.imageCredit;

  if (guide) {
    return (
      <div className="pa-guide">
        <p>{theme ? fill(t.objectThemeGuide, { theme }) : t.objectGuide}</p>
        <button className="primary" type="button" onClick={() => go(false)}>
          {t.objectGuideButton}
        </button>
      </div>
    );
  }

  return (
    <div className="pa-object">
      <button className="link pa-back" type="button" onClick={() => go(true)}>
        ← {t.objectBackButton}
      </button>
      <p className="pa-intro">{t.objectIntro}</p>

      <div className="pa-object-grid">
        {/* Step 8: always-visible preview (sticky on phones) + step 9 confirm */}
        <aside className="pa-preview">
          <div className="pa-frame">
            {busy && busy !== "confirm" ? (
              <div className="spinner" />
            ) : obj.imageUrlOrData ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={obj.imageUrlOrData} alt="Your chosen object" />
            ) : (
              <span>Your chosen picture will appear here</span>
            )}
          </div>
          {credit && (
            <small className="pa-credit">
              “{credit.title}” by {credit.creator}, {credit.license}
            </small>
          )}
          <form
            className="pa-confirm"
            onSubmit={(e) => {
              e.preventDefault();
              confirm();
            }}
          >
            <label htmlFor="objname">{t.confirmText}</label>
            <div className="row">
              <input
                id="objname"
                dir="auto"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Name of your object"
                disabled={!obj.imageFile}
              />
              <button
                className="primary"
                type="submit"
                disabled={!obj.imageFile || !name.trim() || !!busy}
              >
                {busy === "confirm" ? "…" : t.confirmButton}
              </button>
            </div>
          </form>
        </aside>

        <div className="pa-options">
          {/* Step 5 */}
          <section className="pa-option main">
            <h3>Upload your photo</h3>
            <p>{t.uploadText}</p>
            <div className="pa-rights">
              <label>
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => {
                    setAgreed(e.target.checked);
                    if (e.target.checked && error === NEED_AGREE) setError("");
                  }}
                />
                <span>{t.uploadRightsCheckbox}</span>
              </label>
              <details>
                <summary>{t.uploadRightsLink}</summary>
                <p>{t.uploadRightsText}</p>
              </details>
              {error === NEED_AGREE && <p className="pa-missing" role="alert">{NEED_AGREE}</p>}
            </div>
            <div
              className={`pa-drop ${over ? "over" : ""} ${agreed ? "" : "locked"}`}
              tabIndex={0}
              role="button"
              aria-disabled={!agreed}
              onClick={() =>
                agreed ? fileRef.current?.click() : setError(NEED_AGREE)
              }
              onKeyDown={(e) =>
                (e.key === "Enter" || e.key === " ") &&
                (e.preventDefault(),
                agreed ? fileRef.current?.click() : setError(NEED_AGREE))
              }
              onDragOver={(e) => {
                e.preventDefault();
                setOver(true);
              }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(false);
                const f = [...e.dataTransfer.files].find((f) =>
                  f.type.startsWith("image/"),
                );
                if (f) upload(f);
              }}
            >
              <strong>Drop a picture here</strong>
              <span>tap to choose a file · Ctrl+V to paste</span>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload(f);
                e.target.value = "";
              }}
            />
          </section>

          {!showAlt ? (
            <button
              className="ghost pa-nophoto"
              type="button"
              onClick={() => setShowAlt(true)}
            >
              {t.noPhotoButton}
            </button>
          ) : (
            <div className="pa-alt">
              <button
                className="link pa-back"
                type="button"
                onClick={() => setShowAlt(false)}
              >
                ← {t.backToUploadButton}
              </button>
              {theme && <p className="pa-theme">{fill(t.themeHint, { theme })}</p>}
              {/* Step 6 */}
              <section className="pa-option">
                <h3>Gallery</h3>
                <p>{t.galleryText}</p>
                <div className="pa-gallery">
                  {gallery === null && <div className="spinner small" />}
                  {gallery?.length === 0 && (
                    <span className="pa-empty">The gallery is empty.</span>
                  )}
                  {gallery?.map((g) => (
                    <button
                      key={g.file}
                      className={
                        obj.galleryFile === g.file &&
                        obj.imageSource === "gallery"
                          ? "on"
                          : ""
                      }
                      onClick={() =>
                        select({ source: "gallery", file: g.file }, "gallery")
                      }
                      disabled={!!busy}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={g.url} alt={g.label} loading="lazy" />
                      <span>{g.label}</span>
                    </button>
                  ))}
                </div>
              </section>

              {/* Step 7 */}
              <section className="pa-option">
                <h3>Web search</h3>
                <p>{t.searchText}</p>
                <form
                  className="row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    search();
                  }}
                >
                  <input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder={t.searchPlaceholder}
                  />
                  <button
                    className="ghost"
                    type="submit"
                    disabled={searching || !q.trim()}
                  >
                    {searching ? "…" : "Search"}
                  </button>
                </form>
                {results && (
                  <>
                    <small className="pa-note">
                      {results.length
                        ? `Openly licensed images from ${searchSource}.`
                        : "No openly licensed images found. Try other words."}
                    </small>
                    <div className="pa-gallery">
                      {results.map((r) => (
                        <button
                          key={`${r.provider}-${r.id}`}
                          onClick={() =>
                            select(
                              {
                                source: "web_search",
                                provider: r.provider,
                                id: r.id,
                              },
                              "web",
                            )
                          }
                          disabled={!!busy}
                          title={`${r.title} — ${r.creator} (${r.license})`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={r.thumbnail}
                            alt={r.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                          />
                          <span>{r.license}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </section>
            </div>
          )}
        </div>
      </div>
      {error && error !== NEED_AGREE && <div className="error">{error}</div>}
    </div>
  );
}
