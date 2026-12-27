"use client";

import { useEffect, useRef, useState } from "react";
import { beachSentences, playBeach, type Beach } from "@/lib/phase-b/beach";
import type { Settings } from "@/lib/settings-defaults";

/** Step B2: the beach film. The button comes with the question; if the film can't play, the sentences are shown as plain text. */
export default function BeachFilm({ t, busy, error, onDone }: { t: Settings["phaseB"]; busy: boolean; error: string; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const beach = useRef<Beach | null>(null);
  const [state, setState] = useState<"loading" | "playing" | "asked" | "failed">("loading");
  /** On the plain screen the button wakes up after a second, so a double click on B1's "Yes" can't skip B2. */
  const [awake, setAwake] = useState(false);

  const sentences = beachSentences(t);
  const key = JSON.stringify(sentences);
  const latest = useRef(key);

  useEffect(() => {
    const b = playBeach(box.current!, { lang: "en", sentences: JSON.parse(latest.current) }, {
      ready: () => setState("playing"),
      question: () => setState("asked"),
      fail: (e) => {
        console.error("The beach film stopped:", e);
        setState("failed");
      },
    });
    beach.current = b;
    const id = setTimeout(() => setAwake(true), 1000);
    return () => {
      clearTimeout(id);
      b.stop();
    };
  }, []);

  // Changed on the admin page: the same film goes on with the new texts.
  useEffect(() => {
    if (latest.current === key) return;
    latest.current = key;
    beach.current?.write("en", JSON.parse(key));
  }, [key]);

  const button = (
    <button className="primary" onClick={onDone} disabled={busy || (state === "failed" && !awake)}>
      {t.moveButton}
    </button>
  );
  if (state === "failed")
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
    <section className="beach">
      <div className="beach-stage">
        <div ref={box} role="img" aria-label={sentences.join(" ")} />
        <div className={`beach-move${state === "asked" ? " on" : ""}`}>
          {error && <span className="error">{error}</span>}
          {button}
        </div>
      </div>
    </section>
  );
}
