/**
 * The sea film of step B2: a fixed 40-second loop (public/phase-b/sea.mp4, silent) with its sound (sea.aac).
 * The sentences, the button and the darkness are separate layers, so changing them needs no new film.
 */
import { playLoop } from "../play-loop";
import { DEFAULT_SETTINGS, type Settings } from "../settings-defaults";

export const SEA_FILM = "/phase-b/sea.mp4";
const SEA_SOUND = "/phase-b/sea.aac";
const LOOP = 40;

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

/** Waves and wind; `at` tells where the film is. Returns the way to end it: a fade out. */
export const playSea = (at: () => number) => playLoop({ src: SEA_SOUND, seconds: LOOP, at });
