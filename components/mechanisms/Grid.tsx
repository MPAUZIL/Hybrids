"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/settings-defaults";
import {
  COLOURS, COLOUR_PARAM, CUTS_PARAM, DEFAULT_COLOUR, DEFAULT_CUTS, DEFAULT_DENSITY, DEFAULT_TYPE, DENSITY_PARAM, ID, SQUARES, TYPES, TYPE_PARAM, cellCount,
} from "@/lib/mechanisms/grid";
import { CUTS_NAMES, FIRST_FORM, FORMS } from "@/lib/mechanisms/split";
import type { MechObject, Side, Version } from "@/lib/mechanisms/types";
import ParamControl from "./ParamControl";
import { MethodMenu, ObjectColumn, loadPair } from "./Shell";
import { cellAt, cellsOf, drawGrid, facesText, gridPicture, regrid, tone, type GridState } from "./cells";
import { PAGE, layOut, loadImage, trim } from "./pages";
import { saveHybrid } from "./save";

type Texts = Settings["mechanisms"];
type GridTexts = Pick<
  Settings["grid"],
  | "name" | "principle" | "instruction" | "clickHint" | "linesLabel" | "randomButton" | "swapButton" | "coverButton" | "captureButton"
  | "objectButton" | "objectLoadingText" | "keepButton" | "againButton" | "backButton" | "scaleLabel"
>;

/** What an object is made from, so "Again" and the scale make another one from the same grid. */
interface ObjectRequest {
  grid: GridState;
  colour: number;
  cuts: number;
}

/** The object Gemini made (or is making) from the grid. */
interface Result {
  /** The square as it was, without the lines. */
  arrangement: string;
  request?: ObjectRequest;
  /** Place on the scale, sculptural (0) → functional (4). */
  form: number;
  /** The object it starts from, when the scale moved on it (shown faintly while the new one is made). */
  previous?: string;
  image?: string;
  error?: string;
  /** Set once kept: the id of its version. */
  keptId?: string;
}

/** Face 0 (in front) is Participant 2's object (B), face 1 (hidden) Participant 1's (A). */
const ORDER: Side[] = ["B", "A"];
const TURN_MS = 480;

async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({ error: `Server error (${r.status})` }));
  if (!r.ok) throw new Error(j.error || `Server error (${r.status})`);
  return j as T;
}

/** A random mix of faces that shows both objects. */
function mix(n: number): number[] {
  for (;;) {
    const s = Array.from({ length: n }, () => (Math.random() < 0.4 ? 1 : 0));
    if (s.includes(0) && s.includes(1)) return s;
  }
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

/**
 * Method 8 on the shared screen: one object lies over the other on the same square, under a grid.
 * Clicking or dragging over the cells turns them over and reveals details of the hidden object.
 */
export default function Grid() {
  const [t, setT] = useState<Texts>(DEFAULT_SETTINGS.mechanisms);
  const [tx, setTx] = useState<GridTexts>(DEFAULT_SETTINGS.grid);
  const [obj, setObj] = useState<Record<Side, MechObject> | null>(null);
  const [error, setError] = useState("");
  const [started, setStarted] = useState(false);
  const [grid, setGrid] = useState<GridState>({
    type: DEFAULT_TYPE,
    density: DEFAULT_DENSITY,
    faces: Array(cellCount(DEFAULT_TYPE, DEFAULT_DENSITY)).fill(0),
  });
  const [colour, setColour] = useState(DEFAULT_COLOUR);
  const [cuts, setCuts] = useState(DEFAULT_CUTS);
  const [lines, setLines] = useState(true);
  /** Both objects on their square, [front, hidden]. */
  const [laid, setLaid] = useState<HTMLCanvasElement[] | null>(null);
  const pages = useMemo(() => laid && tone(laid, colour === 1), [laid, colour]);
  const [captures, setCaptures] = useState<Version[]>([]);
  const [naming, setNaming] = useState<string | null>(null);
  const [saved, setSaved] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [kept, setKept] = useState<Version[]>([]);
  /** Counts requests, so an answer that comes after "Back" or a newer request is ignored. */
  const ask = useRef(0);
  /** Kept objects remember their request, so the scale and "Again" work on them too. */
  const requests = useRef(new Map<string, ObjectRequest>());

  useEffect(() => {
    fetch("/api/settings?scope=mechanisms")
      .then((r) => r.json())
      .then((j) => {
        if (j.mechanisms) setT(j.mechanisms);
        if (j.grid) setTx((x) => ({ ...x, ...j.grid }));
      })
      .catch(() => {});
    loadPair().then(setObj).catch((e) => setError(String(e)));
  }, []);

  useEffect(() => {
    if (!obj) return;
    let cancelled = false;
    Promise.all(ORDER.map(async (side) => trim(await loadImage(obj[side].url))))
      .then((srcs) => !cancelled && setLaid(layOut(srcs, 1)))
      .catch((e) => !cancelled && setError((e as Error).message));
    return () => {
      cancelled = true;
    };
  }, [obj]);

  // The square is drawn on a canvas. Each cell goes from where it is to its face in `grid`.
  const canvas = useRef<HTMLCanvasElement>(null);
  const cells = useMemo(() => cellsOf(grid.type, grid.density), [grid.type, grid.density]);
  const turned = useRef<{ cells: unknown; at: number[]; wait: number[] }>({ cells: null, at: [], wait: [] });
  const frame = useRef(0);
  const hover = useRef(-1);

  const draw = useCallback(() => {
    cancelAnimationFrame(frame.current);
    const x = canvas.current?.getContext("2d");
    if (!x || !pages) return;
    const s = turned.current;
    // Another grid: what is revealed is there at once.
    if (s.cells !== cells) turned.current = { cells, at: [...grid.faces], wait: grid.faces.map(() => 0) };
    const { at, wait } = turned.current;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) grid.faces.forEach((f, i) => (at[i] = f));
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.max(0, now - last);
      last = now;
      let moving = false;
      grid.faces.forEach((f, i) => {
        if (at[i] === f) return;
        moving = true;
        if (wait[i] > 0) wait[i] -= dt;
        else at[i] = f > at[i] ? Math.min(f, at[i] + dt / TURN_MS) : Math.max(f, at[i] - dt / TURN_MS);
      });
      drawGrid(x, pages, cells, at.map(ease), lines, hover.current);
      if (moving) frame.current = requestAnimationFrame(step);
    };
    step(last);
  }, [pages, cells, grid.faces, lines]);
  useEffect(() => {
    if (started) draw();
    return () => cancelAnimationFrame(frame.current);
  }, [started, draw]);

  /** Turns many cells, one after the other across the square. */
  const turnAll = (next: (faces: number[]) => number[]) => {
    turned.current.wait = cells.map(({ centre: [x, y] }) => ((x + y) / 2) * 700);
    setGrid((g) => ({ ...g, faces: next(g.faces) }));
  };

  // Click = turn one cell. Drag = every cell it passes gets the face the first one got.
  const paint = useRef<{ face: number; x: number; y: number } | null>(null);
  const place = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };
  const setFace = (hit: Set<number>, face: number) => {
    for (const i of hit) turned.current.wait[i] = 0;
    setGrid((g) => (![...hit].some((i) => g.faces[i] !== face) ? g : { ...g, faces: g.faces.map((f, i) => (hit.has(i) ? face : f)) }));
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const p = place(e);
    const i = cellAt(grid.type, grid.density, p.x, p.y);
    if (i < 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    paint.current = { face: 1 - grid.faces[i], ...p };
    setFace(new Set([i]), 1 - grid.faces[i]);
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = place(e);
    const over = cellAt(grid.type, grid.density, p.x, p.y);
    if (over !== hover.current) {
      hover.current = over;
      draw();
    }
    const from = paint.current;
    if (!from) return;
    // A fast drag jumps over cells: the way between the two places is filled in.
    const steps = Math.max(1, Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) * grid.density * 4));
    const hit = new Set<number>();
    for (let k = 1; k <= steps; k++) {
      const i = cellAt(grid.type, grid.density, from.x + ((p.x - from.x) * k) / steps, from.y + ((p.y - from.y) * k) / steps);
      if (i >= 0) hit.add(i);
    }
    paint.current = { face: from.face, ...p };
    if (hit.size) setFace(hit, from.face);
  };
  const onUp = () => {
    paint.current = null;
  };
  const onLeave = () => {
    hover.current = -1;
    draw();
  };

  const total = grid.faces.length;
  const revealed = grid.faces.filter(Boolean).length;
  const both = revealed > 0 && revealed < total;

  const start = () => {
    setStarted(true);
    // A few cells open by themselves, so it is clear that something is behind.
    setTimeout(() => turnAll((f) => mix(f.length)), 700);
  };

  const gridParams = (g: GridState, c: number) => ({
    grid: TYPES[g.type],
    density: g.type === SQUARES ? `${g.density} × ${g.density}` : g.density,
    images: COLOURS[c],
    // 0 = the object in front (B), 1 = the hidden one (A); squares row by row.
    revealed: facesText(g),
  });

  const capture = () => {
    if (!pages || !obj) return null;
    const c = captures.length + 1;
    const p = gridParams(grid, colour);
    const v: Version = {
      id: `c${c}-${Date.now()}`,
      label: `combination_${c}`,
      title: `Combination ${c}`,
      description: `${p.grid}, ${p.density}, ${p.images.toLowerCase()}: ${obj.B.name} in front, ${obj.A.name} revealed in ${revealed} of ${total}`,
      params: { ...p, lines: lines ? "on" : "off" },
      idea: "",
      image: gridPicture(pages, grid, lines),
    };
    setCaptures((x) => [...x, v]);
    return v;
  };

  /**
   * Gemini makes one object from the grid as it is now (or, from, as it was for an object on
   * screen). The first is made in between; previous: the object on screen, when the scale moves it.
   */
  const makeObject = async (from?: Result, form = FIRST_FORM, previous?: string, fromForm?: number) => {
    if (!obj || !pages) return;
    const request: ObjectRequest = from?.request
      ? // "Again" takes the current cuts setting; a move on the scale keeps the object's.
        { ...from.request, cuts: previous ? from.request.cuts : cuts }
      : { grid, colour, cuts };
    const r: Result = { arrangement: from?.arrangement || gridPicture(pages, grid, false), request, form, previous };
    const k = ++ask.current;
    setResult(r);
    try {
      const { image } = await post<{ image: string }>(`/api/mechanisms/${ID}/object`, {
        ids: { A: obj.A.id, B: obj.B.id },
        arrangement: r.arrangement,
        type: request.grid.type,
        density: request.grid.density,
        sides: request.grid.faces.map((f) => ORDER[f]),
        colour: request.colour,
        cuts: request.cuts,
        form,
        previous,
        fromForm,
      });
      if (k === ask.current) setResult({ ...r, image });
    } catch (e) {
      if (k === ask.current) setResult({ ...r, error: (e as Error).message });
    }
  };
  const back = () => {
    ask.current++;
    setResult(null);
  };

  /** Keeps the object on show; returns its version and the list it is now in. */
  const keep = (): { v: Version; all: Version[] } | null => {
    if (!result?.image || !result.request) return null;
    const have = kept.find((v) => v.id === result.keptId);
    if (have) return { v: have, all: kept };
    const k = kept.length + 1;
    const q = result.request;
    const p = gridParams(q.grid, q.colour);
    const v: Version = {
      id: `o${k}-${Date.now()}`,
      label: `object_${k}`,
      title: `Object ${k}`,
      description: `${FORMS[result.form]} · ${CUTS_NAMES[q.cuts]} · ${p.images}`,
      params: { ...p, form: FORMS[result.form], cuts: CUTS_NAMES[q.cuts] },
      idea: "",
      image: result.image,
      source: result.arrangement,
    };
    requests.current.set(v.id, q);
    const all = [...kept, v];
    setKept(all);
    setResult({ ...result, keptId: v.id });
    return { v, all };
  };
  const show = (v: Version) => {
    ask.current++;
    setResult({
      arrangement: v.source || "",
      request: requests.current.get(v.id),
      form: Math.max(0, FORMS.indexOf(String(v.params.form) as (typeof FORMS)[number])),
      image: v.image,
      keptId: v.id,
    });
  };

  const save = async () => {
    if (naming === null || !obj) return;
    // The object on show is saved as the final one; otherwise the grid as it is.
    const k = result?.image ? keep() : null;
    const v = k ? k.v : capture();
    if (!v) return;
    setError("");
    try {
      const r = await saveHybrid({
        mechanism: ID,
        ids: { A: obj.A.id, B: obj.B.id },
        analysis: { front: "B", hidden: "A" },
        versions: [...captures, ...(k ? k.all : [...kept, v])].filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i),
        chosenId: v.id,
        name: naming.trim() || v.title,
      });
      setSaved(r.saved);
      setNaming(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const busy = !!result && !result.image && !result.error;
  const locked = !pages || !!result;

  return (
    <div className="cl">
      <MethodMenu active={8} title={t.menuTitle} comingSoon={t.comingSoon} />

      <div className="cl-work">
        <div className="cl-title">
          <span className="label">Method 8</span>
          <h2>{tx.name}</h2>
          <p>{tx.principle}</p>
        </div>

        {error && (
          <div className="error cl-error" onClick={() => setError("")}>
            {error}
          </div>
        )}

        <div className="cl-grid">
          <ObjectColumn side="B" object={obj?.B} />

          <section className="cl-center">
            {!started ? (
              <div className="cl-empty">
                <button className="primary" disabled={!obj} onClick={start}>
                  {tx.instruction}
                </button>
              </div>
            ) : (
              <>
                <div className="sx-stage">
                  <div className="gr-sheet">
                    <canvas
                      ref={canvas}
                      width={PAGE}
                      height={PAGE}
                      role="img"
                      aria-label={obj ? `${obj.B.name} in front, ${obj.A.name} revealed in ${revealed} of ${total}` : undefined}
                      title={tx.clickHint}
                      onPointerDown={onDown}
                      onPointerMove={onMove}
                      onPointerUp={onUp}
                      onPointerCancel={onUp}
                      onPointerLeave={onLeave}
                    />
                    {!pages && (
                      <div className="loading sx-loading">
                        <div className="spinner" />
                      </div>
                    )}
                  </div>
                  {pages && !both && !result && <span className="so-hint">{tx.clickHint}</span>}
                  {result && (
                    <div className="sx-result">
                      <div className="sx-result-img">
                        {result.image ? (
                          <img src={result.image} alt="The new object" />
                        ) : (
                          <>
                            {result.previous && <img className="faint" src={result.previous} alt="" />}
                            {result.error ? (
                              <div className="mx-img-error">{result.error}</div>
                            ) : (
                              <div className="loading">
                                <div className="spinner" />
                                <div>{tx.objectLoadingText}</div>
                              </div>
                            )}
                          </>
                        )}
                        <span className="sx-result-form">{FORMS[result.form]}</span>
                        {result.arrangement && (
                          <figure className="sx-result-from" title="The grid it was made from">
                            <img src={result.arrangement} alt="" />
                          </figure>
                        )}
                      </div>
                      {(result.image || result.previous) && result.request && (
                        <div className="so-scale" role="radiogroup" aria-label={tx.scaleLabel}>
                          <span className="pc-label">{tx.scaleLabel}</span>
                          <div>
                            {FORMS.map((f, i) => (
                              <button
                                key={f}
                                role="radio"
                                aria-checked={i === result.form}
                                className={i === result.form ? "on" : ""}
                                disabled={busy || i === result.form}
                                onClick={() => makeObject(result, i, result.image, result.form)}
                              >
                                {f}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      <div className="sx-result-buttons">
                        {result.image && (
                          <button className="primary" onClick={() => keep()} disabled={!!result.keptId}>
                            {result.keptId ? "Kept ✓" : tx.keepButton}
                          </button>
                        )}
                        {!busy && result.request && (
                          <button className="ghost" onClick={() => makeObject(result, result.form)} title="Another object from the same grid, at the same place on the scale (with the current cuts setting)">
                            {tx.againButton}
                          </button>
                        )}
                        <button className="ghost" onClick={back}>
                          {tx.backButton}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                {captures.length + kept.length > 0 && (
                  <div className="cl-strip">
                    {captures.map((c) => (
                      <a key={c.id} className="cl-thumb ver" href={c.image} download={`${c.label}.png`} title={`${c.title}: ${c.description} (click to download)`}>
                        <img src={c.image} alt="" />
                        <span>{c.title.replace("Combination ", "#")}</span>
                      </a>
                    ))}
                    {kept.map((v) => (
                      <button key={v.id} className={`cl-thumb ver obj${result?.keptId === v.id ? " on" : ""}`} onClick={() => show(v)} title={`${v.title} · ${v.description}`}>
                        <img src={v.image} alt="" />
                        <span>{v.title.replace("Object ", "◆")}</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>

          <ObjectColumn side="A" object={obj?.A} />
        </div>

        {started && (
          <section className="cl-sliders">
            <div className="cl-desk gr-desk">
              <ParamControl def={TYPE_PARAM} value={grid.type} changed={false} horizontal onChange={(v) => setGrid((g) => regrid(g, Number(v), g.density))} />
              <div className="gr-density">
                <ParamControl def={DENSITY_PARAM} value={grid.density} changed={false} horizontal onChange={(v) => setGrid((g) => regrid(g, g.type, Number(v)))} />
                <button className="gr-switch" role="switch" aria-checked={lines} onClick={() => setLines((x) => !x)}>
                  <i />
                  {tx.linesLabel}
                </button>
              </div>
              <ParamControl def={COLOUR_PARAM} value={colour} changed={false} horizontal onChange={(v) => setColour(Number(v))} />
              <div className="pc sx-arrange">
                <div className="pc-label">Whole grid</div>
                <div className="sx-arrange-buttons">
                  <button onClick={() => turnAll((f) => mix(f.length))} disabled={locked}>
                    <i>⁙</i>
                    {tx.randomButton}
                  </button>
                  <button onClick={() => turnAll((f) => f.map((x) => 1 - x))} disabled={locked}>
                    <i>⇄</i>
                    {tx.swapButton}
                  </button>
                  <button onClick={() => turnAll((f) => f.map(() => 0))} disabled={locked || !revealed}>
                    <i>▢</i>
                    {tx.coverButton}
                  </button>
                </div>
              </div>
              <span className="cl-desk-divider" />
              <ParamControl def={CUTS_PARAM} value={cuts} changed={false} horizontal onChange={(v) => setCuts(Number(v))} />
            </div>
            <div className="cl-buttons">
              <button className="primary" onClick={() => makeObject()} disabled={!pages || busy || !both} title={both ? undefined : "Show parts of both objects first"}>
                {tx.objectButton}
              </button>
              <button className="ghost" onClick={() => capture()} disabled={locked}>
                {tx.captureButton}
              </button>
              {naming === null ? (
                <button
                  className="ghost"
                  onClick={() => setNaming(result?.image ? `Object ${kept.length + (result.keptId ? 0 : 1)}` : `Combination ${captures.length + 1}`)}
                  disabled={!pages || busy}
                >
                  {t.saveButton}
                </button>
              ) : (
                <form
                  className="cl-name"
                  onSubmit={(e) => {
                    e.preventDefault();
                    save();
                  }}
                >
                  <label htmlFor="hybrid-name">{t.nameLabel}</label>
                  <input id="hybrid-name" value={naming} onChange={(e) => setNaming(e.target.value)} autoFocus maxLength={80} />
                  <div className="row">
                    <button className="primary" type="submit">
                      {t.saveConfirmButton}
                    </button>
                    <button className="link" type="button" onClick={() => setNaming(null)}>
                      Cancel
                    </button>
                  </div>
                </form>
              )}
              {saved && naming === null && <small className="cl-saved">{t.savedText}</small>}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
