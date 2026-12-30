/**
 * The sea film of step B2: a fixed 40-second loop (public/phase-b/sea.mp4, silent) with its sound (sea.aac).
 * The sentences, the button and the darkness are separate layers, so changing them needs no new film.
 */
import { DEFAULT_SETTINGS, type Settings } from "../settings-defaults";

export const SEA_FILM = "/phase-b/sea.mp4";
const SEA_SOUND = "/phase-b/sea.aac";
const LOOP = 40;
/** The sound file has this many seconds more at each end, so that it can loop inside the file without a gap. */
const EXTRA = 0.5;

/** When each sentence starts to appear and to fade, in seconds from the start; the question stays. A fade takes 1.6 s (.sea-text in globals.css). */
const SENTENCES: [from: number, to: number][] = [[1, 7.4], [9.5, 15.9], [18, 24.4], [26.5, Infinity]];
const BUTTON_AT = 29;

/** What is on the screen at this moment: the number of the sentence (-1 = none), and whether the button is there. */
export function seaMoment(seconds: number) {
  return { sentence: SENTENCES.findIndex(([from, to]) => seconds >= from && seconds < to), button: seconds >= BUTTON_AT };
}

/** The four sentences, one per line in the settings. A missing line keeps its default; extra lines join the last sentence. */
export function seaSentences(t: Settings["phaseB"]): string[] {
  const split = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);
  const lines = split(t.b2Sentences);
  return split(DEFAULT_SETTINGS.phaseB.b2Sentences).map((d, i) => (i === 3 ? lines.slice(3).join(" ") : lines[i]) || d);
}

/** The darkness setting (-20 to 80; 0 = the film as it is) as a CSS filter. */
export const seaFilter = (darkness: number) => `brightness(${1 - Math.min(80, Math.max(-20, darkness)) / 100})`;

/**
 * Waves and wind, fading in; `at` tells where the film is. The browser allows sound only after a click or a key
 * on the page, so after a refresh it starts with the next one. The film goes on without sound if this fails.
 * Returns the way to end it: a fade out.
 */
export function playSea(at: () => number): () => void {
  const ac = new AudioContext();
  const volume = ac.createGain();
  volume.gain.value = 0;
  volume.connect(ac.destination);
  let ended = false;

  const wake = () => void ac.resume().catch(() => {});
  const events = ["pointerdown", "keydown"] as const;
  const stopWaiting = () => events.forEach((e) => window.removeEventListener(e, wake));
  events.forEach((e) => window.addEventListener(e, wake));
  wake();

  const running = new Promise<void>((done) => {
    const check = () => ac.state === "running" && done();
    ac.addEventListener("statechange", check);
    check();
  });
  const sound = fetch(SEA_SOUND).then(async (r) => {
    if (!r.ok) throw new Error(`${SEA_SOUND}: ${r.status}`);
    return ac.decodeAudioData(await r.arrayBuffer());
  });
  Promise.all([sound, running])
    .then(([buffer]) => {
      stopWaiting();
      if (ended) return;
      const source = ac.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = EXTRA;
      source.loopEnd = EXTRA + LOOP;
      source.connect(volume);
      source.start(0, EXTRA + (at() % LOOP));
      volume.gain.setTargetAtTime(1, ac.currentTime, 1);
    })
    .catch((e) => {
      if (!ended) console.error("The sound of the sea film:", e);
    });

  return () => {
    ended = true;
    stopWaiting();
    volume.gain.cancelScheduledValues(ac.currentTime);
    volume.gain.setTargetAtTime(0, ac.currentTime, 0.5);
    setTimeout(() => void ac.close().catch(() => {}), 3000);
  };
}
