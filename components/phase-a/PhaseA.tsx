"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { DEFAULT_SETTINGS, fill, type Settings } from "@/lib/settings-defaults";
import { buildAnnotationSvg, labelsReady, pictureFrame } from "@/lib/phase-a/annotate";
import { MAX_LABELS, type LabelEdit } from "@/lib/phase-a/labels";
import { ANSWER_COUNT_FROM, ANSWER_KEYS, ANSWER_MAX_WORDS, countWords, FEATURE_CATEGORIES, type AnswerKey, type FeatureCategory, type ObjectAnswers } from "@/lib/phase-a/types";
import type { SessionView } from "@/lib/phase-a/types";
import { projectTopic } from "@/lib/storage/topics";
import { useLive } from "../useLive";
import { call } from "./api";
import GardenWall, { playGarden } from "./GardenWall";
import ObjectPicker from "./ObjectPicker";

type T = Settings["phaseA"];

/** Steps 1–14 for one participant. All state lives on the server; this page only renders it and sends actions. */
export default function PhaseA({ project, p }: { project: number; p: 1 | 2 }) {
  const [t, setT] = useState<T>(DEFAULT_SETTINGS.phaseA);
  const [view, setView] = useState<SessionView | null>(null);
  const [error, setError] = useState("");
  const [fatal, setFatal] = useState("");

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

      {me.stage === "consent" && <WelcomeStage t={t} act={act} />}

      {(me.stage === "name" || me.stage === "identity") && (
        <DetailsStage t={t} view={view} project={project} p={p} act={act} />
      )}

      {me.stage === "object" && (
        <main className="pa-wide">
          <ObjectPicker t={t} view={view} project={project} p={p} onView={setView} />
        </main>
      )}

      {(me.stage === "story" || me.stage === "analysis") && (
        <AnswersStage t={t} view={view} project={project} p={p} act={act} />
      )}

      {me.stage === "features" && <FeaturesStage t={t} view={view} project={project} p={p} onView={setView} />}

      {me.stage === "done" && <DoneScreen t={t} view={view} reload={refresh} />}

      {error && <div className="error pa-error">{error}</div>}
    </div>
  );
}

const LANGUAGES = ["english", "hebrew", "arabic"] as const;

/** Step A1: greeting and language, invitation, consent. Nothing is saved before the consent, so a reload starts at the greeting. */
function WelcomeStage({ t, act }: { t: T; act: (body: Record<string, unknown>) => Promise<boolean> }) {
  const [screen, setScreen] = useState<1 | 2 | 3>(1);
  const shownAt = useRef(0);
  const endSound = useRef<(() => void) | null>(null);
  useEffect(() => () => endSound.current?.(), []);
  const go = (s: 1 | 2 | 3) => {
    shownAt.current = Date.now();
    endSound.current?.();
    endSound.current = s === 2 ? playGarden() : null;
    setScreen(s);
    window.scrollTo(0, 0);
  };
  /** A double tap on the button of screen 2 must not answer the consent on screen 3. */
  const answer = (action: "consent" | "decline") => async () => {
    if (Date.now() - shownAt.current < 600) return;
    if ((await act({ action })) && action === "decline") go(1);
  };

  if (screen !== 3) {
    return (
      <>
        <GardenWall show={screen === 2} />
        {screen === 1 ? (
          <main key="welcome" className="pa-consent pa-welcome">
            <h2>{t.welcome.greeting}</h2>
            <p>{t.welcome.question}</p>
            <div className="row">
              {LANGUAGES.map((l) => (
                <button key={l} className={l === "english" ? "primary" : "ghost"} disabled={l !== "english"} onClick={() => go(2)}>
                  {t.welcome[l]}
                  {l !== "english" && <small>{t.welcome.soon}</small>}
                </button>
              ))}
            </div>
          </main>
        ) : (
          <main key="invite" className="pa-invite">
            <p dir="auto">{t.inviteText}</p>
            <p dir="auto">{t.inviteQuestion}</p>
            <button onClick={() => go(3)}>{t.inviteButton}</button>
          </main>
        )}
      </>
    );
  }
  return (
    <main className="pa-consent">
      <p>{t.consentText}</p>
      <div className="row">
        <button className="primary" onClick={answer("consent")}>{t.acceptButton}</button>
        <button className="ghost" onClick={answer("decline")}>{t.declineButton}</button>
      </div>
    </main>
  );
}

/** The text boxes of a form grow with their text; it also wraps differently once the font has loaded or the phone is turned. */
function useGrowingBoxes(form: RefObject<HTMLFormElement | null>, text: string) {
  useEffect(() => {
    const fit = () =>
      form.current?.querySelectorAll("textarea").forEach((el) => {
        el.style.height = "auto";
        el.style.height = `${el.scrollHeight + 2}px`; // + the border
      });
    fit();
    document.fonts?.ready.then(fit);
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [form, text]);
}

/** Steps A2–A3: name and cultural background in one form. What was typed stays on the phone until it is sent. */
function DetailsStage({
  t,
  view,
  project,
  p,
  act,
}: {
  t: T;
  view: SessionView;
  project: number;
  p: 1 | 2;
  act: (body: Record<string, unknown>) => Promise<boolean>;
}) {
  const keep = `pa-details-${project}-${p}`; // survives a reload of the page
  const me = view.participant;
  const [v, setV] = useState(() => {
    // firstAndLastName: someone who had already answered the earlier name question.
    const start = { firstName: me.firstAndLastName ?? "", lastName: "", culturalIdentity: "" };
    try {
      return { ...start, ...(JSON.parse(localStorage.getItem(keep) || "null") as Partial<typeof start> | null) };
    } catch {
      return start;
    }
  });
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const busy = useRef(false); // a double tap sends once
  const form = useRef<HTMLFormElement>(null);

  useGrowingBoxes(form, v.culturalIdentity);

  const change = (key: keyof typeof v) => (e: { target: { value: string } }) => {
    const next = { ...v, [key]: e.target.value };
    setV(next);
    try {
      localStorage.setItem(keep, JSON.stringify(next));
    } catch {}
  };
  const missing = (key: keyof typeof v) => tried && key !== "lastName" && !v[key].trim();
  const send = async () => {
    if (busy.current) return;
    const empty = (["firstName", "culturalIdentity"] as const).find((k) => !v[k].trim());
    if (empty) {
      setTried(true);
      form.current?.querySelector<HTMLElement>(`[name=${empty}]`)?.focus();
      return;
    }
    busy.current = true;
    setSending(true);
    if (await act({ action: "details", ...v })) {
      try {
        localStorage.removeItem(keep);
      } catch {}
    }
    busy.current = false;
    setSending(false);
  };
  const attrs = (key: keyof typeof v, about?: string) => ({
    id: `pa-${key}`,
    name: key,
    dir: "auto" as const,
    value: v[key],
    onChange: change(key),
    disabled: sending,
    "aria-invalid": missing(key) || undefined,
    "aria-describedby": [about, missing(key) && `pa-${key}-missing`].filter(Boolean).join(" ") || undefined,
  });
  const note = (key: keyof typeof v) => missing(key) && <small id={`pa-${key}-missing`} className="pa-missing">{t.detailsMissing}</small>;

  return (
    <main>
      <form
        ref={form}
        className="pa-details"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <h2>{t.detailsTitle}</h2>
        <div>
          <label htmlFor="pa-firstName">{t.firstNameLabel}</label>
          <input {...attrs("firstName")} required maxLength={100} autoComplete="given-name" />
          {note("firstName")}
        </div>
        <div>
          <label htmlFor="pa-lastName">{t.lastNameLabel}</label>
          <input {...attrs("lastName")} maxLength={100} autoComplete="family-name" />
        </div>
        <div>
          <label htmlFor="pa-culturalIdentity">{t.identityLabel}</label>
          <small id="pa-identity-hint">{t.identityHint}</small>
          <textarea {...attrs("culturalIdentity", "pa-identity-hint")} required rows={3} maxLength={2000} />
          {note("culturalIdentity")}
        </div>
        <button className="primary" type="submit" disabled={sending}>{t.detailsButton}</button>
      </form>
    </main>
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

/** Steps A10–A11: five short questions about the object in one form. What was typed stays on the phone until it is sent. */
function AnswersStage({
  t,
  view,
  project,
  p,
  act,
}: {
  t: T;
  view: SessionView;
  project: number;
  p: 1 | 2;
  act: (body: Record<string, unknown>) => Promise<boolean>;
}) {
  const keep = `pa-answers-${project}-${p}`; // survives a reload of the page
  const [v, setV] = useState<ObjectAnswers>(() => {
    const start = { why: "", who: "", where: "", when: "", memory: "" };
    try {
      return { ...start, ...(JSON.parse(localStorage.getItem(keep) || "null") as Partial<ObjectAnswers> | null) };
    } catch {
      return start;
    }
  });
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const busy = useRef(false); // a double tap sends once
  const form = useRef<HTMLFormElement>(null);
  useGrowingBoxes(form, JSON.stringify(v));

  const change = (key: AnswerKey, text: string) => {
    const next = { ...v, [key]: text };
    setV(next);
    try {
      localStorage.setItem(keep, JSON.stringify(next));
    } catch {}
  };
  const send = async () => {
    if (busy.current) return;
    const wrong = ANSWER_KEYS.find((k) => !countWords(v[k]) || countWords(v[k]) > ANSWER_MAX_WORDS);
    if (wrong) {
      setTried(true);
      form.current?.querySelector<HTMLElement>(`[name=${wrong}]`)?.focus();
      return;
    }
    busy.current = true;
    setSending(true);
    if (await act({ action: "answers", answers: v })) {
      try {
        localStorage.removeItem(keep);
      } catch {}
    }
    busy.current = false;
    setSending(false);
  };

  return (
    <main className="pa-answers">
      <ObjectCard view={view} />
      <form
        ref={form}
        className="pa-details"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <p>{t.answersText}</p>
        {ANSWER_KEYS.map((k) => {
          const n = countWords(v[k]);
          const long = n > ANSWER_MAX_WORDS;
          const problem = long ? fill(t.answersTooLong, { max: ANSWER_MAX_WORDS }) : tried && !n ? t.answersMissing : "";
          return (
            <div key={k}>
              <label htmlFor={`pa-${k}`}>{t.answersQuestions[k]}</label>
              <textarea
                id={`pa-${k}`}
                name={k}
                dir="auto"
                rows={2}
                maxLength={2000}
                required
                value={v[k]}
                disabled={sending}
                onChange={(e) => change(k, e.target.value)}
                aria-invalid={!!problem || undefined}
                aria-describedby={`pa-${k}-note`}
              />
              <div id={`pa-${k}-note`}>
                {n >= ANSWER_COUNT_FROM && <small className={`pa-count ${long ? "pa-missing" : ""}`}>{fill(t.answersCount, { n, max: ANSWER_MAX_WORDS })}</small>}
                {problem && <small className="pa-missing">{problem}</small>}
              </div>
            </div>
          );
        })}
        <button className="primary" type="submit" disabled={sending}>{t.answersButton}</button>
      </form>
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
