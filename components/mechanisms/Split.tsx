"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/settings-defaults";
import { CUTS_NAMES, DEFAULT_PARAMS, FIRST_FORM, FITS, FORMS, ID, IMAGES, MAX_SHIFT, OBJECT_PARAMS, OUTPUTS, PARAMS } from "@/lib/mechanisms/split";
import type { MechObject, Params, Side, Version } from "@/lib/mechanisms/types";
import ParamControl from "./ParamControl";
import { MethodMenu, ObjectColumn, loadPair } from "./Shell";
import { composite, layOut, loadImage, trim, type StripState } from "./pages";

type Texts = Settings["mechanisms"];
type SplitTexts = Pick<
  Settings["split"],
  | "name" | "principle" | "instruction" | "emptyText" | "clickHint" | "captureButton" | "loadingLines"
  | "objectButton" | "objectLoadingText" | "keepButton" | "againButton" | "backButton" | "scaleLabel"
>;

/** The object Gemini made (or is making) from the strips. */
interface Result {
  /** The strips as they were, as one picture. */
  arrangement: string;
  /** What is sent with it, so "Again" makes another object from the same strips. */
  request: { strips: { side: Side; band: number; dx: number }[]; pages: number; cuts: number; output: number; params: Params };
  /** Place on the scale, sculptural (0) → functional (4). */
  form: number;
  /** The object it starts from, when the scale moved on it (shown faintly while the new one is made). */
  previous?: string;
  image?: string;
  error?: string;
  /** Set once kept: the id of its version. */
  keptId?: string;
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({ error: `Server error (${r.status})` }));
  if (!r.ok) throw new Error(j.error || `Server error (${r.status})`);
  return j as T;
}

/** Face 0 of every strip shows Participant 2's object (B), face 1 Participant 1's (A). */
const ORDER: Side[] = ["B", "A"];

/** A random mix of faces that shows both objects. */
function mix(n: number): number[] {
  if (n < 2) return [Math.random() < 0.5 ? 0 : 1];
  for (;;) {
    const s = Array.from({ length: n }, () => (Math.random() < 0.5 ? 0 : 1));
    if (s.includes(0) && s.includes(1)) return s;
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const inOrder = (n: number, faces: number[] = []): StripState[] => Array.from({ length: n }, (_, i) => ({ band: i, face: faces[i] ?? 0, dx: 0 }));

/** A drag in progress: which strip, where it started, and whether it moved enough to count as a drag. */
interface Drag {
  band: number;
  x0: number;
  y0: number;
  dx0: number;
  moved: boolean;
}

/**
 * Method 3 on the shared screen: one square with both objects on it, cut into strips. Each strip
 * is a two-sided card that flips in place (click it), so every band shows one object or the other,
 * and the two identities meet in one new figure.
 */
export default function Split() {
  const [t, setT] = useState<Texts>(DEFAULT_SETTINGS.mechanisms);
  const [tx, setTx] = useState<SplitTexts>(DEFAULT_SETTINGS.split);
  const [obj, setObj] = useState<Record<Side, MechObject> | null>(null);
  const [error, setError] = useState("");
  const [params, setParams] = useState<Params>({ ...DEFAULT_PARAMS });
  const [started, setStarted] = useState(false);
  /** Served page images, as [face 0, face 1]. */
  const [pages, setPages] = useState<string[] | null>(null);
  const [drawing, setDrawing] = useState(false);
  /** Line drawing URLs per side (with a version, so a redraw reloads). */
  const [lines, setLines] = useState<Partial<Record<Side, string>>>({});
  /** The strips from top to bottom: the band each shows, its face (0 = B, 1 = A) and sideways shift. */
  const [strips, setStrips] = useState<StripState[]>(() => inOrder(DEFAULT_PARAMS.pages));
  /** Strips taken out (most recent last), so they can be brought back. */
  const [removed, setRemoved] = useState<StripState[]>([]);
  const [dragging, setDragging] = useState<{ band: number; dy: number } | null>(null);
  const drag = useRef<Drag | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [stagger, setStagger] = useState(false);
  const [captures, setCaptures] = useState<Version[]>([]);
  const [naming, setNaming] = useState<string | null>(null);
  const [saved, setSaved] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [kept, setKept] = useState<Version[]>([]);
  /** Counts requests, so an answer that comes after "Back" or a newer request is ignored. */
  const ask = useRef(0);

  const sources = useRef(new Map<string, HTMLCanvasElement>());
  const pageCanvases = useRef<HTMLCanvasElement[]>([]);

  useEffect(() => {
    fetch("/api/settings?scope=mechanisms")
      .then((r) => r.json())
      .then((j) => {
        if (j.mechanisms) setT(j.mechanisms);
        if (j.split) setTx((x) => ({ ...x, ...j.split }));
      })
      .catch(() => {});
    loadPair().then(setObj).catch((e) => setError(String(e)));
  }, []);

  const n = Number(params.pages);
  const images = Number(params.images);
  const fit = Number(params.fit);

  // Line drawings, the first time they are asked for (Gemini draws each object once).
  const drawLines = async (fresh = false) => {
    if (!obj) return;
    setDrawing(true);
    setError("");
    try {
      const urls = await Promise.all(ORDER.map((side) => post<{ url: string }>(`/api/mechanisms/${ID}/lines`, { id: obj[side].id, fresh })));
      setLines({ [ORDER[0]]: urls[0].url, [ORDER[1]]: urls[1].url });
    } catch (e) {
      setError((e as Error).message);
      setParams((x) => ({ ...x, images: 0 }));
    } finally {
      setDrawing(false);
    }
  };
  useEffect(() => {
    if (started && images === 1 && !lines.A && !drawing) drawLines();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, images]);

  // The two pages, for the current images and fit.
  useEffect(() => {
    if (!started || !obj) return;
    const urls = ORDER.map((side) => (images === 1 ? lines[side] : obj[side].url));
    if (urls.some((u) => !u)) {
      setPages(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const srcs = await Promise.all(
          urls.map(async (u) => {
            if (!sources.current.has(u!)) sources.current.set(u!, trim(await loadImage(u!)));
            return sources.current.get(u!)!;
          }),
        );
        if (cancelled) return;
        const laid = layOut(srcs, fit);
        pageCanvases.current = laid;
        setPages(laid.map((c) => c.toDataURL("image/png")));
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [started, obj, images, fit, lines]);

  // More or fewer cuts: the strips go back in order, each band keeping the face it had there.
  useEffect(() => {
    setStrips((s) => {
      const all = [...s, ...removed];
      if (all.length === n) return s;
      const byBand = all.sort((a, b) => a.band - b.band);
      return inOrder(n, Array.from({ length: n }, (_, i) => byBand[Math.floor((i * all.length) / n)]?.face ?? 0));
    });
    setRemoved((r) => (r.length && strips.length + r.length !== n ? [] : r));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);

  const remove = (band: number) => {
    if (strips.length < 2) return;
    const st = strips.find((x) => x.band === band);
    if (!st) return;
    setRemoved((r) => [...r, st]);
    setStrips((s) => s.filter((x) => x.band !== band));
  };
  /** Removed strips come back where their band was in the order, in line. */
  const bringBack = () => {
    setStrips((s) => {
      const next = [...s];
      for (const r of removed) {
        const at = next.findIndex((x) => x.band > r.band);
        next.splice(at < 0 ? next.length : at, 0, { ...r, dx: 0 });
      }
      return next;
    });
    setRemoved([]);
  };

  const animate = (next: (s: StripState[]) => StripState[]) => {
    setStagger(true);
    setStrips(next);
    setTimeout(() => setStagger(false), 600 + n * 60);
  };
  const m = strips.length;
  /** The strips that are left close up around the middle of the square. */
  const offset = ((n - m) / 2) * (100 / n);
  const flipAll = (faces: number[]) => animate((s) => s.map((x, i) => ({ ...x, face: faces[i] })));
  const shuffleOrder = () =>
    animate((s) => {
      const a = [...s];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    });
  const shiftAtRandom = () => animate((s) => s.map((x) => ({ ...x, dx: Math.round((Math.random() - 0.5) * MAX_SHIFT * 100) / 100 })));
  const backInOrder = () => animate((s) => [...s].sort((a, b) => a.band - b.band).map((x) => ({ ...x, dx: 0 })));

  // Click = flip. Drag sideways = shift; drag up or down = the strip takes another place.
  const onDown = (e: PointerEvent<HTMLDivElement>, st: StripState) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { band: st.band, x0: e.clientX, y0: e.clientY, dx0: st.dx, moved: false };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current, sheet = sheetRef.current;
    if (!d || !sheet) return;
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5) return;
    d.moved = true;
    setStagger(false);
    const W = sheet.clientWidth, H = sheet.clientHeight / n;
    const idx = strips.findIndex((x) => x.band === d.band);
    const target = clamp(idx + Math.round((e.clientY - d.y0) / H), 0, m - 1);
    // When the strip changes place, its origin moves with it, so it stays under the pointer.
    d.y0 += (target - idx) * H;
    let dx = clamp(d.dx0 + (e.clientX - d.x0) / W, -MAX_SHIFT, MAX_SHIFT);
    if (Math.abs(dx) < 0.012) dx = 0; // snaps back into line
    const next = [...strips];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, { ...item, dx });
    setStrips(next);
    setDragging({ band: d.band, dy: e.clientY - d.y0 });
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.moved) setDragging(null);
    else toggle(d.band);
  };

  const start = () => {
    setStarted(true);
    // The strips flip one by one into a first combination.
    setTimeout(() => flipAll(mix(n)), 600);
  };

  const toggle = (band: number) => {
    setStagger(false);
    setStrips((s) => s.map((x) => (x.band === band ? { ...x, face: 1 - x.face } : x)));
  };

  const capture = () => {
    if (!pageCanvases.current.length || !obj || !pages) return null;
    const c = captures.length + 1;
    const v: Version = {
      id: `c${c}-${Date.now()}`,
      label: `combination_${c}`,
      title: `Combination ${c}`,
      description: strips
        .map((s, i) => `${i + 1}: ${obj[ORDER[s.face]].name}, band ${s.band + 1}${s.dx ? `, shifted ${s.dx > 0 ? "+" : ""}${Math.round(s.dx * 100)}%` : ""}`)
        .join("; "),
      params: {
        pages: n,
        ...(removed.length ? { removed: removed.map((r) => r.band + 1).sort((a, b) => a - b).join(", ") } : {}),
        images: IMAGES[images],
        fit: FITS[fit],
        // Top to bottom: object, band and shift (% of width), e.g. "B1 A3+12 B2".
        strips: strips.map((s) => `${ORDER[s.face]}${s.band + 1}${s.dx ? `${s.dx > 0 ? "+" : ""}${Math.round(s.dx * 100)}` : ""}`).join(" "),
      },
      idea: "",
      image: composite(pageCanvases.current, strips, n),
    };
    setCaptures((x) => [...x, v]);
    return v;
  };

  /**
   * Gemini makes one object from the strips as they are now (or, from, as they were for an object
   * on screen). The first is made in between; previous: the object on screen, when the scale moves it.
   */
  const makeObject = async (from?: Result, form = FIRST_FORM, previous?: string, fromForm?: number) => {
    if (!obj || !pageCanvases.current.length) return;
    const r: Result = from
      ? {
          arrangement: from.arrangement,
          // "Again" takes the current cuts setting; a move on the scale keeps the object's.
          request: previous ? from.request : { ...from.request, cuts: Number(params.cuts), output: images === 1 ? Number(params.output) : 0 },
          form,
          previous,
        }
      : {
          form,
          arrangement: composite(pageCanvases.current, strips, n),
          request: {
            strips: strips.map((s) => ({ side: ORDER[s.face], band: s.band + 1, dx: s.dx })),
            pages: n,
            cuts: Number(params.cuts),
            output: images === 1 ? Number(params.output) : 0,
            params: { ...params },
          },
        };
    const k = ++ask.current;
    setResult(r);
    try {
      const { image } = await post<{ image: string }>(`/api/mechanisms/${ID}/object`, {
        ids: { A: obj.A.id, B: obj.B.id },
        arrangement: r.arrangement,
        ...r.request,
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
    if (!result?.image) return null;
    const have = kept.find((v) => v.id === result.keptId);
    if (have) return { v: have, all: kept };
    const k = kept.length + 1;
    const q = result.request;
    const v: Version = {
      id: `o${k}-${Date.now()}`,
      label: `object_${k}`,
      title: `Object ${k}`,
      description: `${FORMS[result.form]} · ${CUTS_NAMES[q.cuts]} · ${OUTPUTS[q.output]}`,
      params: {
        pages: q.pages,
        images: IMAGES[Number(q.params.images)],
        fit: FITS[Number(q.params.fit)],
        strips: q.strips.map((s) => `${s.side}${s.band}${Math.round(s.dx * 100) ? `${s.dx > 0 ? "+" : ""}${Math.round(s.dx * 100)}` : ""}`).join(" "),
        ...(q.pages > q.strips.length ? { removed: q.pages - q.strips.length } : {}),
        form: FORMS[result.form],
        cuts: CUTS_NAMES[q.cuts],
        output: OUTPUTS[q.output],
      },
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
  /** Kept objects remember their request, so the scale and "Again" work on them too. */
  const requests = useRef(new Map<string, Result["request"]>());
  const show = (v: Version) => {
    ask.current++;
    setResult({
      arrangement: v.source || "",
      request: requests.current.get(v.id) ?? { strips: [], pages: n, cuts: Number(params.cuts), output: 0, params: { ...params } },
      form: Math.max(0, FORMS.indexOf(String(v.params.form) as (typeof FORMS)[number])),
      image: v.image,
      keptId: v.id,
    });
  };

  const save = async () => {
    if (naming === null || !obj) return;
    // The object on show is saved as the final one; otherwise the strips as they are.
    const k = result?.image ? keep() : null;
    const v = k ? k.v : capture();
    if (!v) return;
    setError("");
    try {
      const r = await post<{ saved: string }>("/api/mechanisms/save", {
        mechanism: ID,
        ids: { A: obj.A.id, B: obj.B.id },
        analysis: { cut: "horizontal strips", face0: "B", face1: "A" },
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

  const bg = (url: string, i: number): CSSProperties => ({
    backgroundImage: `url(${url})`,
    backgroundSize: `100% ${n * 100}%`,
    backgroundPosition: `0 ${(i / (n - 1)) * 100}%`,
  });

  const busy = !!result && !result.image && !result.error;
  const nA = strips.filter((x) => x.face === 1).length;
  const hint = !obj ? "" : nA === 0 || nA === m ? tx.clickHint : `${m - nA} × ${obj.B.name} · ${nA} × ${obj.A.name}`;

  return (
    <div className="cl">
      <MethodMenu active={3} title={t.menuTitle} comingSoon={t.comingSoon} />

      <div className="cl-work">
        <div className="cl-title">
          <span className="label">Method 3</span>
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
                  <div className="sx-sheet" ref={sheetRef}>
                    {pages && !drawing ? (
                      strips.map((st, i) => {
                        const held = dragging?.band === st.band;
                        return (
                          <div
                            key={st.band}
                            className={`sx-strip${held ? " held" : ""}`}
                            style={{
                              top: `${offset + (i * 100) / n}%`,
                              height: `${100 / n}%`,
                              transform: `translate(${st.dx * 100}%, ${held ? dragging!.dy : 0}px)`,
                              transitionDelay: stagger ? `${i * 50}ms` : "0ms",
                            }}
                            onPointerDown={(e) => onDown(e, st)}
                            onPointerMove={onMove}
                            onPointerUp={onUp}
                            onPointerCancel={onUp}
                            role="button"
                            aria-label={`Strip ${i + 1}: click to flip, drag to move`}
                            title={tx.clickHint}
                          >
                            <span className={`sx-card${st.face ? " flipped" : ""}`} style={{ transitionDelay: stagger ? `${i * Math.min(120, 1200 / n)}ms` : "0ms" }}>
                              <span className="sx-face B" style={bg(pages[0], st.band)} />
                              <span className="sx-face A back" style={bg(pages[1], st.band)} />
                            </span>
                            {m > 1 && (
                              <button
                                className="sx-remove"
                                aria-label={`Remove strip ${i + 1}`}
                                title="Remove this strip"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  remove(st.band);
                                }}
                              >
                                ×
                              </button>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <div className="loading sx-loading">
                        <div className="spinner" />
                        {drawing && <div>{tx.loadingLines}</div>}
                      </div>
                    )}
                  </div>
                  {pages && !drawing && !result && <span className="so-hint">{hint}</span>}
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
                          <figure className="sx-result-from" title="The strips it was made from">
                            <img src={result.arrangement} alt="" />
                          </figure>
                        )}
                      </div>
                      {(result.image || result.previous) && result.request.strips.length > 0 && (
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
                        {!busy && result.request.strips.length > 0 && (
                          <button className="ghost" onClick={() => makeObject(result, result.form)} title="Another object from the same strips, at the same place on the scale (with the current cuts setting)">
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
            <div className="cl-desk sx-desk">
              {PARAMS.map((p) => (
                <ParamControl
                  key={p.key}
                  def={p}
                  value={params[p.key]}
                  changed={false}
                  horizontal
                  onChange={(v) => setParams((x) => ({ ...x, [p.key]: v }))}
                />
              ))}
              <div className="pc sx-arrange">
                <div className="pc-label">Arrange the strips</div>
                <div className="sx-arrange-buttons">
                  <button onClick={shuffleOrder} disabled={!pages || drawing}>
                    <i>⇅</i>Shuffle the order
                  </button>
                  <button onClick={shiftAtRandom} disabled={!pages || drawing}>
                    <i>⇄</i>Shift at random
                  </button>
                  <button onClick={backInOrder} disabled={!pages || drawing}>
                    <i>≡</i>Back in line
                  </button>
                  <button onClick={bringBack} disabled={!removed.length}>
                    <i>↺</i>Bring back removed{removed.length ? ` (${removed.length})` : ""}
                  </button>
                </div>
                {images === 1 && (
                  <button className="link sx-redraw" onClick={() => drawLines(true)} disabled={drawing}>
                    Draw the lines again
                  </button>
                )}
              </div>
              <span className="cl-desk-divider" />
              {OBJECT_PARAMS.filter((p) => p.key !== "output" || images === 1).map((p) => (
                <ParamControl
                  key={p.key}
                  def={p}
                  value={params[p.key]}
                  changed={false}
                  horizontal
                  onChange={(v) => setParams((x) => ({ ...x, [p.key]: v }))}
                />
              ))}
            </div>
            <div className="cl-buttons">
              <button className="primary" onClick={() => makeObject()} disabled={!pages || drawing || busy}>
                {tx.objectButton}
              </button>
              <button
                className="ghost"
                onClick={() => {
                  if (result) back();
                  flipAll(mix(m));
                }}
                disabled={!pages || drawing}
              >
                Flip at random
              </button>
              <button className="ghost" onClick={() => capture()} disabled={!pages || drawing || !!result}>
                {tx.captureButton}
              </button>
              {naming === null ? (
                <button
                  className="ghost"
                  onClick={() => setNaming(result?.image ? `Object ${kept.length + (result.keptId ? 0 : 1)}` : `Combination ${captures.length + 1}`)}
                  disabled={!pages || drawing || busy}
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
