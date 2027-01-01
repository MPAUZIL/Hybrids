/** Each sound file has this many seconds more at each end, so that it can loop inside the file without a gap. */
const EXTRA = 0.5;

/**
 * The quiet background sound of a film, in a loop of `seconds`, fading in; `at` tells where to begin.
 * The browser allows sound only after a click or a key on the page, so after a refresh it starts with the next one.
 * The film goes on without sound if this fails. Returns the way to end it: a fade out.
 */
export function playLoop({ src, seconds, at }: { src: string; seconds: number; at?: () => number }): () => void {
  const ac = new AudioContext();
  const volume = ac.createGain();
  volume.gain.value = 0;
  volume.connect(ac.destination);
  let ended = false;

  const wake = () => void ac.resume().catch(() => {});
  const events = ["pointerdown", "click", "keydown"] as const;
  const stopWaiting = () => events.forEach((e) => window.removeEventListener(e, wake));
  events.forEach((e) => window.addEventListener(e, wake));
  wake();

  const running = new Promise<void>((done) => {
    const check = () => ac.state === "running" && done();
    ac.addEventListener("statechange", check);
    check();
  });
  const sound = fetch(src).then(async (r) => {
    if (!r.ok) throw new Error(`${src}: ${r.status}`);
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
      source.loopEnd = EXTRA + seconds;
      source.connect(volume);
      source.start(0, EXTRA + ((at?.() ?? 0) % seconds));
      volume.gain.setTargetAtTime(1, ac.currentTime, 1);
    })
    .catch((e) => {
      if (!ended) console.error("The background sound:", e);
    });

  return () => {
    ended = true;
    stopWaiting();
    volume.gain.cancelScheduledValues(ac.currentTime);
    volume.gain.setTargetAtTime(0, ac.currentTime, 0.5);
    setTimeout(() => void ac.close().catch(() => {}), 3000);
  };
}
