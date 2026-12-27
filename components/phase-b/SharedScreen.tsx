"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildAnnotationSvg } from "@/lib/phase-a/annotate";
import type { ScreenParticipant, ScreenState } from "@/lib/phase-b/screen";
import Storyboard from "./Storyboard";

const TOTAL_STEPS = 14;

/** The shared screen: waiting for a project, live view of both phones during Phase A, then the Phase B steps. */
export default function SharedScreen() {
  const [state, setState] = useState<ScreenState | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** The B2 button wakes up a second after the screen appears, so a double click on B1's "Yes" can't skip B2. */
  const [awake, setAwake] = useState(false);

  /** Counts the answers to actions, so a poll that started before one doesn't bring the older state back. */
  const acted = useRef(0);
  const show = useCallback((s: ScreenState) => {
    acted.current++;
    setState(s);
  }, []);

  const load = useCallback(async () => {
    const before = acted.current;
    try {
      const r = await fetch("/api/phase-b/state", { cache: "no-store" });
      const j = r.ok ? await r.json() : null;
      if (j && before === acted.current) setState(j);
    } catch {}
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 3000);
    return () => clearInterval(id);
  }, [load]);

  // A new step or project closes an open question.
  const mode = state?.mode;
  useEffect(() => {
    setAsking(false);
    setError("");
    setAwake(false);
    const id = setTimeout(() => setAwake(true), 1000);
    return () => clearTimeout(id);
  }, [mode, state?.project]);

  /** Finish this Phase B step and go to the next. */
  const moveOn = async () => {
    if (!state?.project) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/phase-b/advance", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ project: state.project, step: state.mode }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Something went wrong.");
      show(j);
    } catch (e) {
      setError((e as Error).message);
      load();
    } finally {
      setBusy(false);
    }
  };

  const t = state?.t;
  return (
    <main className="pb-screen">
      <header className="pb-head">
        <h1>
          Mediating <span>Hybrids</span>
        </h1>
        {state?.project ? <small>Project {state.project}</small> : null}
      </header>
      {!state || !t || state.mode === "idle" ? (
        <section className="pb-idle">
          <h2>{t?.idleTitle ?? "Welcome"}</h2>
          <p>{t?.idleText}</p>
        </section>
      ) : state.mode === "phaseA" ? (
        <section className="pb-pair">
          {state.participants.map((p) => (
            <Window key={p.id} p={p} t={t} />
          ))}
        </section>
      ) : state.mode === "B1" ? (
        <section className="pb-step">
          <div className="pb-step-head">
            <h2>{t.b1Title}</h2>
            <p>{t.b1Text}</p>
          </div>
          <div className="pb-pair">
            {state.participants.map((p) => (
              <Window key={p.id} p={p} t={t} />
            ))}
          </div>
          <div className="pb-move">
            {error && <span className="error">{error}</span>}
            {asking ? (
              <div className="pb-ask">
                <span>{t.b1Confirm}</span>
                <button className="primary" onClick={moveOn} disabled={busy}>
                  {busy ? "…" : t.yesButton}
                </button>
                <button className="ghost" onClick={() => setAsking(false)} disabled={busy}>
                  {t.notYetButton}
                </button>
              </div>
            ) : (
              <button className="primary" onClick={() => setAsking(true)}>
                {t.moveButton}
              </button>
            )}
          </div>
        </section>
      ) : state.mode === "B2" ? (
        <section className="pb-step pb-read">
          <div className="pb-reading">
            <h2>{t.b2Title}</h2>
            {t.b2Text.split(/\n\s*\n/).map((para, i) => (
              <p key={i}>{para}</p>
            ))}
            <p className="pb-question">{t.b2Question}</p>
          </div>
          <div className="pb-move">
            {error && <span className="error">{error}</span>}
            <button className="primary" onClick={moveOn} disabled={busy || !awake}>
              {t.moveButton}
            </button>
          </div>
        </section>
      ) : state.mode === "B4" && state.b4 ? (
        <Storyboard key={state.project} project={state.project!} b4={state.b4} t={t} onState={show} reload={load} />
      ) : (
        <section className="pb-idle">
          <h2>{state.participants.map((p) => p.name || `Participant ${p.id}`).join(" & ")}</h2>
          <p>{t.afterText}</p>
        </section>
      )}
    </main>
  );
}

/** One participant's window: name, progress, object, story and the labelled studio picture as they arrive. */
function Window({ p, t }: { p: ScreenParticipant; t: ScreenState["t"] }) {
  const svg = useMemo(
    () => (p.labelled ? buildAnnotationSvg(p.labelled.features, { href: p.labelled.url, width: p.labelled.w, height: p.labelled.h, background: p.labelled.bg }) : ""),
    [p.labelled],
  );
  return (
    <article className={`pb-window p${p.id}`}>
      <div className="pb-who">
        <h3>{p.name || `Participant ${p.id}`}</h3>
        {p.done ? <span className="pb-ready">{t.readyLabel}</span> : <span className="pb-step-no">Step {p.step} of {TOTAL_STEPS}</span>}
      </div>
      {!p.done && (
        <div className="pb-bar">
          <i style={{ width: `${(Math.min(p.step, TOTAL_STEPS) / TOTAL_STEPS) * 100}%` }} />
        </div>
      )}
      {p.object && (
        <div className="pb-object">
          {svg ? (
            <div className="pb-labelled" dangerouslySetInnerHTML={{ __html: svg }} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.object.imageUrl} alt={p.object.name} />
          )}
          <h4>{p.object.name}</h4>
        </div>
      )}
      {p.story && (
        <blockquote className="pb-story" dir="auto">
          {p.story.split("\n").map((l, i) => (
            <p key={i}>{l}</p>
          ))}
        </blockquote>
      )}
      {!p.object && !p.done && <p className="pb-wait">{t.workingText}</p>}
    </article>
  );
}
