"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_SETTINGS, fill, type Settings } from "@/lib/settings-defaults";
import { buildAnnotationSvg, labelsReady, pictureFrame } from "@/lib/phase-a/annotate";
import { MAX_LABELS, type LabelEdit } from "@/lib/phase-a/labels";
import { FEATURE_CATEGORIES, type FeatureCategory } from "@/lib/phase-a/types";
import type { SessionView } from "@/lib/phase-a/types";
import { projectTopic } from "@/lib/storage/topics";
import { useLive } from "../useLive";
import { call } from "./api";
import { ChatInput, ChatLog } from "./Chat";
import ObjectPicker from "./ObjectPicker";

type T = Settings["phaseA"];

/** Steps 1–14 for one participant. All state lives on the server; this page only renders it and sends actions. */
export default function PhaseA({ project, p }: { project: number; p: 1 | 2 }) {
  const [t, setT] = useState<T>(DEFAULT_SETTINGS.phaseA);
  const [view, setView] = useState<SessionView | null>(null);
  const [error, setError] = useState("");
  const [fatal, setFatal] = useState("");
  const [declined, setDeclined] = useState(false);

  const load = useCallback(async () => {
    try {
      setView(await call(`/api/phase-a/session?project=${project}&p=${p}`));
    } catch (e) {
      setFatal((e as Error).message);
    }
  }, [project, p]);
  /** Keeps the last step current; a moment without a connection must not replace the page with an error. */
  const refresh = useCallback(async () => setView(await call(`/api/phase-a/session?project=${project}&p=${p}`)), [project, p]);

  useEffect(() => {
    fetch("/api/settings?scope=phaseA").then((r) => r.json()).then((j) => j.phaseA && setT(j.phaseA)).catch(() => {});
    load();
  }, [load]);

  const act = async (body: Record<string, unknown>) => {
    setError("");
    try {
      setView(await call("/api/phase-a/session", { project, p, ...body }));
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };

  if (fatal) {
    return (
      <main className="pa-landing">
        <div className="error">{fatal}</div>
      </main>
    );
  }
  if (!view) {
    return (
      <main className="pa-landing">
        <div className="spinner" />
      </main>
    );
  }

  const me = view.participant;
  const chat = me.chat;

  return (
    <div className="pa" data-stage={me.stage}>
      <header className="pa-head">
        <h1>
          Mediating <span>Hybrids</span>
        </h1>
        <small>
          Project {project} · Participant {p}
        </small>
      </header>

      {me.stage === "consent" && (
        <main className="pa-consent">
          {declined && <div className="notice">{t.declinedNotice}</div>}
          <p>{t.consentText}</p>
          <div className="row">
            <button className="primary" onClick={() => act({ action: "consent" }).then(() => setDeclined(false))}>
              {t.acceptButton}
            </button>
            <button
              className="ghost"
              onClick={async () => {
                if (await act({ action: "decline" })) setDeclined(true);
              }}
            >
              {t.declineButton}
            </button>
          </div>
        </main>
      )}

      {(me.stage === "name" || me.stage === "identity") && (
        <main className="pa-chatpage">
          <ChatLog messages={chat} />
          <ChatInput key={me.stage} onSend={(text) => act({ action: "answer", text })} />
        </main>
      )}

      {me.stage === "object" && (
        <main className="pa-wide">
          <ObjectPicker t={t} view={view} project={project} p={p} onView={setView} />
        </main>
      )}

      {me.stage === "story" && <StoryStage t={t} view={view} project={project} p={p} onView={setView} act={act} />}

      {me.stage === "analysis" && (
        <main className="pa-chatpage">
          <ObjectCard view={view} />
          <ChatLog messages={chat.filter((m) => m.stage === "analysis")} />
          <ChatInput onSend={(text) => act({ action: "answer", text })} />
        </main>
      )}

      {me.stage === "features" && <FeaturesStage t={t} view={view} project={project} p={p} onView={setView} />}

      {me.stage === "done" && <DoneScreen t={t} view={view} reload={refresh} />}

      {error && <div className="error pa-error">{error}</div>}
    </div>
  );
}

function ObjectCard({ view }: { view: SessionView }) {
  const o = view.participant.object;
  return (
    <div className="pa-objcard">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={o.imageUrlOrData} alt={o.name} />
      <strong>{o.name}</strong>
    </div>
  );
}

/** One lined writing row that grows with its text. The lines are drawn by CSS, so there is nothing to delete. */
function StoryRow({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Always one empty line below the text, and at least two lines.
    const lh = parseFloat(getComputedStyle(el).lineHeight) || 36;
    el.style.height = "0px";
    el.style.height = `${Math.max(lh * 2, el.scrollHeight + lh)}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      className="pa-story-row"
      dir="auto"
      rows={1}
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

/** Step 10: three lined rows, each starting with opening words Claude suggested; the participant continues one or more. */
function StoryStage({
  t,
  view,
  project,
  p,
  onView,
  act,
}: {
  t: T;
  view: SessionView;
  project: number;
  p: 1 | 2;
  onView: (v: SessionView) => void;
  act: (body: Record<string, unknown>) => Promise<boolean>;
}) {
  const openings = view.participant.object.story?.openings ?? [];
  const keep = `pa-story-${project}-${p}`; // survives a reload of the page
  const [lines, setLines] = useState<string[]>([]);
  const [loading, setLoading] = useState(!openings.length);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);

  const start = useCallback(
    (o: string[]) => {
      let saved: string[] | null = null;
      try {
        saved = JSON.parse(localStorage.getItem(keep) || "null");
      } catch {}
      setLines(Array.isArray(saved) && saved.length === o.length ? saved : o.map((w) => `${w} `));
    },
    [keep],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const v = await call<SessionView>("/api/phase-a/story", { project, p });
      onView(v);
      start(v.participant.object.story?.openings ?? []);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [project, p, onView, start]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (openings.length) start(openings);
    else load();
  }, [openings, load, start]);

  const edit = (i: number, v: string) =>
    setLines((ls) => {
      const next = ls.map((l, j) => (j === i ? v : l));
      try {
        localStorage.setItem(keep, JSON.stringify(next));
      } catch {}
      return next;
    });

  const norm = (x: string) => x.replace(/\s+/g, " ").trim().toLowerCase();
  const continued = lines.filter((l, i) => /[\p{L}\p{N}]/u.test(l) && norm(l) !== norm(openings[i] || "")).length;

  const send = async () => {
    setSending(true);
    const ok = await act({ action: "story", lines });
    if (ok) {
      try {
        localStorage.removeItem(keep);
      } catch {}
    }
    setSending(false);
  };

  return (
    <main className="pa-chatpage pa-story">
      <ObjectCard view={view} />
      <p className="pa-story-q">{t.storyQuestion}</p>
      {loading ? (
        <div className="loading">
          <div className="spinner" />
          <div>{t.storyLoading}</div>
        </div>
      ) : (
        lines.length > 0 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <div className="pa-story-sheet">
              {lines.map((l, i) => (
                <StoryRow key={i} value={l} onChange={(v) => edit(i, v)} label={`Line ${i + 1}`} />
              ))}
            </div>
            <div className="pa-story-foot">
              <small>{continued ? "" : t.storyEmpty}</small>
              <button className="primary" type="submit" disabled={!continued || sending}>
                {sending ? "…" : t.storySendButton}
              </button>
            </div>
          </form>
        )
      )}
      {error && (
        <div className="error">
          {error}
          <button className="ghost" style={{ marginLeft: 12 }} onClick={load}>
            Try again
          </button>
        </div>
      )}
    </main>
  );
}

const CATEGORY_LABEL: Record<FeatureCategory, string> = { parts: "Part", materials: "Material", colours: "Colour", textures: "Texture" };

/** Steps 12–13: the studio picture with labelled arrows; the participant edits the labels directly on it, then moves on. */
function FeaturesStage({ t, view, project, p, onView }: { t: T; view: SessionView; project: number; p: 1 | 2; onView: (v: SessionView) => void }) {
  const o = view.participant.object;
  const f = o.physicalFeatures;
  const rendering = o.rendering;
  const ready = !!rendering && labelsReady(f);
  const [phase, setPhase] = useState<"" | "render" | "label">("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Step 13 editing: the label being edited ("cat:index") and its text, or a new label waiting for its place.
  const [selected, setSelected] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [adding, setAdding] = useState<{ cat: FeatureCategory; label: string } | null>(null);
  const total = FEATURE_CATEGORIES.reduce((n, c) => n + f[c].length, 0);
  const started = useRef(false);

  // 16a then 16b, each only if not done yet (a reload continues where it stopped).
  const build = useCallback(
    async (again = false) => {
      setError("");
      try {
        let v = view;
        if (again || !v.participant.object.rendering) {
          setPhase("render");
          v = await call<SessionView>("/api/phase-a/features", { project, p, phase: "render", again });
          onView(v);
        }
        if (!labelsReady(v.participant.object.physicalFeatures)) {
          setPhase("label");
          onView(await call("/api/phase-a/features", { project, p, phase: "label" }));
        }
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setPhase("");
      }
    },
    [view, project, p, onView],
  );

  useEffect(() => {
    if (!ready && !started.current) {
      started.current = true;
      build();
    }
  }, [ready, build]);

  const svg = useMemo(
    () =>
      rendering
        ? buildAnnotationSvg(f, { href: rendering.url, width: rendering.w, height: rendering.h, background: rendering.bg, selected: selected ?? undefined })
        : "",
    [f, rendering, selected],
  );

  /** Sends one change; the server saves it, so the shared screen and the export show it too. */
  const edit = async (change: LabelEdit) => {
    setSaving(true);
    setError("");
    try {
      onView(await call<SessionView>("/api/phase-a/features", { project, p, edit: change }));
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const selectedItem = (() => {
    if (!selected) return null;
    const [cat, i] = selected.split(":");
    const item = f[cat as FeatureCategory]?.[Number(i)];
    return item ? { cat: cat as FeatureCategory, index: Number(i), item } : null;
  })();

  const select = (key: string | null) => {
    setAdding(null);
    setSelected(key);
    if (key) {
      const [cat, i] = key.split(":");
      setText(f[cat as FeatureCategory]?.[Number(i)]?.label ?? "");
    }
  };

  /** A tap on a label selects it; a tap on the picture moves the selected arrow or places a new label. */
  const onPictureClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (saving || !rendering) return;
    const key = (e.target as Element).closest("[data-key]")?.getAttribute("data-key");
    if (key) return select(key === selected ? null : key);
    const svgEl = e.currentTarget.querySelector("svg");
    const m = svgEl?.getScreenCTM();
    if (!svgEl || !m) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const x = pt.x - pictureFrame(rendering.w).x;
    if (x < 0 || x > rendering.w || pt.y < 0 || pt.y > rendering.h) return;
    const point: [number, number] = [Math.round((x / rendering.w) * 1000), Math.round((pt.y / rendering.h) * 1000)];
    if (selectedItem) await edit({ op: "update", cat: selectedItem.cat, index: selectedItem.index, point });
    else if (adding?.label.trim()) {
      if (await edit({ op: "add", cat: adding.cat, label: adding.label, point })) setAdding(null);
    }
  };

  const finish = async () => {
    setError("");
    try {
      onView(await call("/api/phase-a/session", { project, p, action: "finish" }));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const busy = !!phase || saving;

  return (
    <main className="pa-features">
      <div className="pa-features-top">
        {rendering ? (
          <div className={`pa-annotated ${phase || saving ? "updating" : ""}`}>
            {ready ? (
              <div className={`pa-annotated-svg ${selected || adding?.label.trim() ? "placing" : ""}`} onClick={onPictureClick} dangerouslySetInnerHTML={{ __html: svg }} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={rendering.url} alt={o.name} />
            )}
            {phase === "label" && (
              <div className="pa-annotated-msg">
                <div className="spinner small" />
                <span>{t.featuresLoading}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="loading">
            <div className="spinner" />
            <div>{phase === "render" || !error ? t.renderingLoading : ""}</div>
          </div>
        )}
        {rendering?.source === "original" && <small className="pa-note">{t.renderFallbackNote}</small>}
        {phase === "render" && rendering && (
          <div className="loading">
            <div className="spinner small" />
            <div>{t.renderingLoading}</div>
          </div>
        )}
        {error && (
          <div className="error">
            {error}
            {!ready && (
              <button className="ghost" style={{ marginLeft: 12 }} onClick={() => build()}>
                Try again
              </button>
            )}
          </div>
        )}
        {ready && !selected && !adding && (
          <button className="link pa-rerender" onClick={() => build(true)} disabled={busy}>
            ↻ {t.rerenderButton}
          </button>
        )}
      </div>

      {ready && (
        <>
          <p className="pa-labels-q">{t.featuresText}</p>
          {selectedItem ? (
            <form
              className="pa-label-edit"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await edit({ op: "update", cat: selectedItem.cat, index: selectedItem.index, label: text })) setSelected(null);
              }}
            >
              <small>{CATEGORY_LABEL[selectedItem.cat]} · tap the picture to move the arrow</small>
              <input dir="auto" value={text} onChange={(e) => setText(e.target.value)} maxLength={40} autoFocus />
              <div className="row">
                <button className="primary" type="submit" disabled={saving || !text.trim()}>Save</button>
                <button
                  className="ghost danger"
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    if (await edit({ op: "delete", cat: selectedItem.cat, index: selectedItem.index })) setSelected(null);
                  }}
                >
                  Delete
                </button>
                <button className="ghost" type="button" onClick={() => setSelected(null)}>Done</button>
              </div>
            </form>
          ) : adding ? (
            <div className="pa-label-edit">
              <div className="pa-cats">
                {FEATURE_CATEGORIES.map((c) => (
                  <button key={c} type="button" className={adding.cat === c ? "on" : ""} onClick={() => setAdding({ ...adding, cat: c })}>
                    {CATEGORY_LABEL[c]}
                  </button>
                ))}
              </div>
              <input
                dir="auto"
                placeholder="One to three words"
                value={adding.label}
                maxLength={40}
                onChange={(e) => setAdding({ ...adding, label: e.target.value })}
                autoFocus
              />
              <small>{adding.label.trim() ? "Now tap the picture where it belongs." : "Write the feature, then tap the picture where it belongs."}</small>
              <div className="row">
                <button className="ghost" type="button" onClick={() => setAdding(null)}>Cancel</button>
              </div>
            </div>
          ) : (
            <div className="pa-move">
              <button className="ghost" onClick={() => {
                  setSelected(null);
                  setAdding({ cat: "parts", label: "" });
                }} disabled={busy || total >= MAX_LABELS}>
                + Add a feature
              </button>
              <button className="primary" onClick={finish} disabled={busy || total === 0}>
                {t.moveButton}
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
}

/** Step 14: the phone part is over; invitation to meet the partner at the shared screen and keyboard. Export is on the admin page only. */
function DoneScreen({ t, view, reload }: { t: T; view: SessionView; reload: () => Promise<void> }) {
  // Keep the partner's name current.
  useLive(reload, (topic) => topic === projectTopic(view.project));

  return (
    <main className="pa-done">
      <p className="pa-final">{fill(t.finalText, { partner: view.partnerName })}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="pa-diagram" src="/phase-a/diagram.svg" alt="Diagram placeholder" />
    </main>
  );
}
