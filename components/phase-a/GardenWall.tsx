"use client";

import { useEffect, useRef, useState } from "react";
import { playLoop } from "@/lib/play-loop";

/** Wind in the leaves and a few birds, for the invitation. Call it in the click that opens the screen: phones allow sound only then. */
export const playGarden = () => playLoop({ src: "/phase-a/garden.aac", seconds: 289 / 6 });

/**
 * The background of the invitation (step A1, screen 2): a plastered wall, and a garden seen through a narrow gap in it.
 * It is on the page from screen 1, hidden, so that it is loaded in time. The still picture stays when the film
 * can't play, and when the phone asks for less movement.
 */
export default function GardenWall({ show }: { show: boolean }) {
  const film = useRef<HTMLVideoElement>(null);
  const [moving, setMoving] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const less = window.matchMedia("(prefers-reduced-motion: reduce)");
    const look = () => setMoving(!less.matches);
    look();
    less.addEventListener("change", look);
    return () => less.removeEventListener("change", look);
  }, []);

  useEffect(() => {
    const v = film.current;
    if (!v || !show) return;
    v.muted = true; // the sound is a file of its own; a film with sound may not start by itself
    v.play().catch(() => {}); // the still picture stays
  }, [show, moving]);

  return (
    <div className={`pa-wall${show ? " on" : ""}`} aria-hidden>
      {moving && (
        <video
          ref={film}
          className={playing ? "on" : undefined}
          src="/phase-a/garden.mp4"
          width={1080}
          height={1920}
          muted
          loop
          playsInline
          preload="auto"
          onPlaying={() => setPlaying(true)}
          onError={() => setPlaying(false)}
        />
      )}
    </div>
  );
}
