"use client";

import { useEffect, useRef, useState } from "react";
import { playSea, SEA_FILM, seaFilter, seaMoment, seaSentences } from "@/lib/phase-b/sea";
import type { Settings } from "@/lib/settings-defaults";

/** If the film stands still this long (in seconds) before the button is there, the plain text comes instead. */
const PATIENCE = 20;

/** Step B2: the sea film with the sentences over it, once; then the question and the button stay while the film goes on. If it can't play, the sentences are shown as plain text. */
export default function SeaFilm({ t, busy, error, onDone }: { t: Settings["phaseB"]; busy: boolean; error: string; onDone: () => void }) {
  const film = useRef<HTMLVideoElement>(null);
  const [now, setNow] = useState({ sentence: -1, button: false });
  const [failed, setFailed] = useState(false);
  /** On the plain screen the button wakes up after a second, so a double click on B1's "Yes" can't skip B2. */
  const [awake, setAwake] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setAwake(true), 1000);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    const v = film.current;
    if (!v || failed) return;
    let last = 0; // where the film was
    let before = 0; // the length of the rounds already played
    let still = 0;
    let done = false;
    const fail = (why: unknown) => {
      if (done) return; // the question and the button are there already
      console.error("The sea film stopped:", why);
      setFailed(true);
    };
    const look = () => {
      const at = v.currentTime;
      if (at < last - 1) before += v.duration || 0;
      still = at === last && !document.hidden ? still + 0.1 : 0;
      last = at;
      const m = seaMoment(before + at);
      setNow((n) => (n.sentence === m.sentence && n.button === m.button ? n : m));
      done = m.button;
      if (still > PATIENCE) fail("it stands still");
    };
    const onError = () => fail(v.error?.message || "it can't be loaded");
    v.muted = true; // the sound is a file of its own; a film with sound may not start by itself
    v.addEventListener("error", onError);
    if (v.error) onError();
    v.play().catch((e: Error) => {
      if (e.name === "NotAllowedError") fail(e);
    });
    const id = setInterval(look, 100);
    const endSound = playSea(() => v.currentTime);
    return () => {
      clearInterval(id);
      v.removeEventListener("error", onError);
      endSound();
    };
  }, [failed]);

  const sentences = seaSentences(t);
  const button = (
    <button className="primary" onClick={onDone} disabled={busy || (failed && !awake)}>
      {t.moveButton}
    </button>
  );
  if (failed)
    return (
      <section className="pb-step pb-read">
        <div className="pb-reading">
          {sentences.map((s, i) => (
            <p key={i} className={i === 3 ? "pb-question" : undefined}>{s}</p>
          ))}
        </div>
        <div className="pb-move">
          {error && <span className="error">{error}</span>}
          {button}
        </div>
      </section>
    );
  return (
    <section className="sea">
      <div className="sea-stage">
        <video ref={film} src={SEA_FILM} style={{ filter: seaFilter(t.b2Darkness) }} autoPlay muted loop playsInline preload="auto" aria-hidden />
        {sentences.map((s, i) => (
          <p key={i} dir="auto" className={`sea-text${now.sentence === i ? " on" : ""}`}>{s}</p>
        ))}
        <div className={`sea-move${now.button ? " on" : ""}`}>
          {button}
          {error && <span className="error">{error}</span>}
        </div>
      </div>
    </section>
  );
}
