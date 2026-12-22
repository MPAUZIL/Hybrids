"use client";

import { useEffect, useMemo, useState } from "react";
import { buildAnnotationSvg } from "@/lib/phase-a/annotate";
import type { ScreenParticipant, ScreenState } from "@/lib/phase-b/screen";

const TOTAL_STEPS = 14;

/** The shared screen: waiting for a project, live view of both phones during Phase A, then Phase B. */
export default function SharedScreen() {
  const [state, setState] = useState<ScreenState | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch("/api/phase-b/state", { cache: "no-store" });
        if (r.ok && alive) setState(await r.json());
      } catch {}
    };
    load();
    const id = setInterval(load, 3000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  return (
    <main className="pb-screen">
      <header className="pb-head">
        <h1>
          Mediating <span>Hybrids</span>
        </h1>
        {state?.project ? <small>Project {state.project}</small> : null}
      </header>
      {!state || state.mode === "idle" ? (
        <section className="pb-idle">
          <h2>Welcome</h2>
          <p>Waiting for the next pair.</p>
        </section>
      ) : state.mode === "phaseA" ? (
        <section className="pb-pair">
          {state.participants.map((p) => (
            <Window key={p.id} p={p} />
          ))}
        </section>
      ) : (
        <section className="pb-start">
          <h2>
            Welcome, {state.participants.map((p) => p.name || `Participant ${p.id}`).join(" and ")}
          </h2>
          <p>Sit together in front of this screen and share the keyboard. Phase B will start here.</p>
          <div className="pb-pair small">
            {state.participants.map((p) => (
              <Window key={p.id} p={p} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

/** One participant's window: name, progress, object, story and the labelled studio picture as they arrive. */
function Window({ p }: { p: ScreenParticipant }) {
  const svg = useMemo(
    () => (p.labelled ? buildAnnotationSvg(p.labelled.features, { href: p.labelled.url, width: p.labelled.w, height: p.labelled.h, background: p.labelled.bg }) : ""),
    [p.labelled],
  );
  return (
    <article className={`pb-window p${p.id}`}>
      <div className="pb-who">
        <h3>{p.name || `Participant ${p.id}`}</h3>
        {p.done ? <span className="pb-ready">Ready</span> : <span className="pb-step">Step {p.step} of {TOTAL_STEPS}</span>}
      </div>
      <div className="pb-bar">
        <i style={{ width: `${(Math.min(p.step, TOTAL_STEPS) / TOTAL_STEPS) * 100}%` }} />
      </div>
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
      {!p.object && !p.done && <p className="pb-wait">Working on the phone…</p>}
    </article>
  );
}
