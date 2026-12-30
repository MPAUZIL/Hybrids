"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildAnnotationSvg } from "@/lib/phase-a/annotate";
import type { ScreenParticipant, ScreenState } from "@/lib/phase-b/screen";
import { projectTopic, SCREEN_TOPIC, SETTINGS_TOPIC } from "@/lib/storage/topics";
import { useLive } from "../useLive";
import BeachFilm from "./BeachFilm";
import Header from "./Header";
import Mechanisms from "./Mechanisms";
import Storyboard from "./Storyboard";

const TOTAL_STEPS = 14;

/** The shared screen: waiting for a project, live view of both phones during Phase A, then the Phase B steps. */
export default function SharedScreen() {
  const [state, setState] = useState<ScreenState | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  /** Counts the answers to actions, so a load that started before one doesn't bring the older state back. */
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

  useLive(load, (topic) => topic === SCREEN_TOPIC || topic === SETTINGS_TOPIC || (!!state?.project && topic === projectTopic(state.project)));

  // A new step or project closes an open question.
  const mode = state?.mode;
  useEffect(() => {
    setAsking(false);
    setError("");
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
  // The mechanisms take the whole screen.
  if (state?.mode === "B3" && state.b3) return <Mechanisms key={state.project} project={state.project!} b3={state.b3} t={state.t} onState={show} reload={load} />;
  return (
    <main className="pb-screen">
      <Header project={state?.project} />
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
        <BeachFilm key={state.project} t={t} busy={busy} error={error} onDone={moveOn} />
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

/** One participant's window: name, progress, object, answers and the labelled studio picture as they arrive. */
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
      {p.told.length > 0 && (
        <dl className={`pb-told ${p.told.length > 1 ? "" : "one"}`}>
          {p.told.map(({ q, a }, i) => (
            <div key={i}>
              {q && <dt>{q}</dt>}
              <dd dir="auto">{a}</dd>
            </div>
          ))}
        </dl>
      )}
      {!p.object && !p.done && <p className="pb-wait">{t.workingText}</p>}
    </article>
  );
}
