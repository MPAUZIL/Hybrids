"use client";

import { useEffect, useRef, useState } from "react";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/settings-defaults";
import { CHANCES, DEFAULT_PARAMS, FIRST_FORM, FORMS, ID, MAX_COUNT, PARAMS } from "@/lib/mechanisms/self-organization";
import type { Component, MechObject, Params, Side, Version } from "@/lib/mechanisms/types";
import ParamControl from "./ParamControl";
import { MethodMenu, ObjectColumn, loadPair } from "./Shell";
import { loadSprite, Space, type ChanceKind, type Sprite } from "./sim";

type Texts = Settings["mechanisms"];
type SoTexts = Pick<
  Settings["selfOrganization"],
  | "name"
  | "principle"
  | "instruction"
  | "emptyText"
  | "loadingText"
  | "clickHint"
  | "objectButton"
  | "objectLoadingText"
  | "keepButton"
  | "againButton"
  | "backButton"
  | "scaleLabel"
>;

async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({ error: `Server error (${r.status})` }));
  if (!r.ok) throw new Error(j.error || `Server error (${r.status})`);
  return j as T;
}

interface Part extends Component {
  side: Side;
  key: string;
  /** How many copies the participant put in the box (0 = left out). */
  n: number;
}

/** What is shown over the box: an object Gemini made from an arrangement (or is making). */
interface Result {
  arrangement: string;
  form: number;
  /** The object it was moved from along the scale. */
  previous?: string;
  image?: string;
  error?: string;
  /** Set once it is kept: the id of its version. */
  keptId?: string;
}

/**
 * Method 2 on the shared screen: the components of both objects move in a framework in the
 * middle; each click lets chance rearrange them, and they gather into one arrangement. When the
 * participants like one, Gemini turns it into one object (sculptural … functional); they keep it
 * or go back to the box and try again.
 */
export default function SelfOrganization() {
  const [t, setT] = useState<Texts>(DEFAULT_SETTINGS.mechanisms);
  const [m, setM] = useState<SoTexts>(DEFAULT_SETTINGS.selfOrganization);
  const [obj, setObj] = useState<Record<Side, MechObject> | null>(null);
  const [parts, setParts] = useState<Part[]>([]);
  const [sprites, setSprites] = useState<Record<string, Sprite>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [params, setParams] = useState<Params>({ ...DEFAULT_PARAMS });
  const [kept, setKept] = useState<Version[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [last, setLast] = useState("");
  const [naming, setNaming] = useState<string | null>(null);
  const [saved, setSaved] = useState("");

  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const spaceRef = useRef<Space | null>(null);
  /** Counts requests, so a late answer for an object they left is dropped. */
  const ask = useRef(0);

  useEffect(() => {
    fetch("/api/settings?scope=mechanisms")
      .then((r) => r.json())
      .then((j) => {
        if (j.mechanisms) setT(j.mechanisms);
        if (j.selfOrganization) setM((x) => ({ ...x, ...j.selfOrganization }));
      })
      .catch(() => {});
    loadPair().then(setObj).catch((e) => setError(String(e)));
  }, []);

  const ready = parts.length > 0 && parts.every((p) => sprites[p.key]);

  // The space lives as long as the canvas is on screen (also while an object is shown over it).
  useEffect(() => {
    if (!ready || !canvasRef.current || !boxRef.current) return;
    const space = new Space(canvasRef.current);
    spaceRef.current = space;
    const box = boxRef.current;
    const ro = new ResizeObserver(() => space.resize(box.clientWidth, box.clientHeight));
    ro.observe(box);
    return () => {
      ro.disconnect();
      space.destroy();
      spaceRef.current = null;
    };
  }, [ready]);

  // Parameters → space.
  useEffect(() => spaceRef.current?.setEnergy(Number(params.energy)), [params.energy, ready]);
  const pieceKey = parts.map((p) => `${p.key}:${p.n}`).join("|");
  useEffect(() => {
    if (!ready || !spaceRef.current) return;
    spaceRef.current.setPieces(parts.map((p) => ({ sprite: sprites[p.key], size: p.size, count: p.n })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pieceKey, ready]);

  const decompose = async () => {
    if (!obj) return;
    setLoading(true);
    setError("");
    try {
      const lists = await Promise.all(
        (["A", "B"] as const).map(async (side) => {
          const { components } = await post<{ components: Component[] }>(`/api/mechanisms/${ID}/components`, { id: obj[side].id });
          return components.map((c, i) => ({ ...c, side, key: `${side}-${i}`, n: c.count }));
        }),
      );
      const all = lists.flat();
      const loaded = await Promise.all(all.map((p) => loadSprite(p.key, p.url)));
      setSprites(Object.fromEntries(loaded.map((s) => [s.key, s])));
      setParts(all);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const back = () => {
    ask.current++;
    setResult(null);
  };

  const chance = () => {
    if (result) back();
    const pick = CHANCES[Number(params.chance)];
    const kind = (pick === "Random" ? CHANCES[1 + Math.floor(Math.random() * 4)] : pick) as ChanceKind;
    setLast(kind);
    spaceRef.current?.chance(kind);
  };

  /**
   * Gemini makes one object from an arrangement (the one in the box, unless given). The first is
   * drawn in between; previous: the object on screen, when the scale moves it.
   */
  const makeObject = async (arrangement?: string, form = FIRST_FORM, previous?: string, fromForm?: number) => {
    const space = spaceRef.current;
    if (!obj || !space) return;
    const r: Result = { arrangement: arrangement ?? space.arrangement(), form, previous };
    const n = ++ask.current;
    setResult(r);
    try {
      const { image } = await post<{ image: string }>(`/api/mechanisms/${ID}/object`, {
        ids: { A: obj.A.id, B: obj.B.id },
        arrangement: r.arrangement,
        form,
        previous,
        fromForm,
      });
      if (n === ask.current) setResult({ ...r, image });
    } catch (e) {
      if (n === ask.current) setResult({ ...r, error: (e as Error).message });
    }
  };

  const versionOf = (r: Result, n: number): Version => ({
    id: `o${n}-${Date.now()}`,
    label: `object_${n}`,
    title: `Object ${n}`,
    description: FORMS[r.form],
    params: {
      chance: CHANCES[Number(params.chance)],
      energy: Number(params.energy),
      form: FORMS[r.form],
      components: parts.filter((p) => p.n > 0).map((p) => `${p.side}: ${p.name} ×${p.n}`).join(", "),
    },
    idea: "",
    image: r.image,
    source: r.arrangement,
  });

  /** Keeps the object on show; returns its version and the list it is now in. */
  const keep = (): { v: Version; all: Version[] } | null => {
    if (!result?.image) return null;
    const have = kept.find((v) => v.id === result.keptId);
    if (have) return { v: have, all: kept };
    const v = versionOf(result, kept.length + 1);
    const all = [...kept, v];
    setKept(all);
    setResult({ ...result, keptId: v.id });
    return { v, all };
  };

  const show = (v: Version) => {
    ask.current++;
    setResult({ arrangement: v.source || "", form: Math.max(0, FORMS.indexOf(v.description as (typeof FORMS)[number])), image: v.image, keptId: v.id });
  };

  const save = async () => {
    if (naming === null || !obj) return;
    const k = keep() ?? (kept.length ? { v: kept[kept.length - 1], all: kept } : null);
    if (!k) return;
    const name = naming.trim() || k.v.title;
    setError("");
    try {
      const r = await post<{ saved: string }>("/api/mechanisms/save", {
        mechanism: ID,
        ids: { A: obj.A.id, B: obj.B.id },
        analysis: { components: parts.map(({ side, name, count, size, n }) => ({ side, name, suggested: count, size, used: n })) },
        versions: k.all,
        chosenId: k.v.id,
        name,
      });
      setSaved(r.saved);
      setNaming(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const busy = !!result && !result.image && !result.error;
  const canSave = !!result?.image || kept.length > 0;

  const setCount = (key: string, n: number) =>
    setParts((ps) => ps.map((p) => (p.key === key ? { ...p, n: Math.max(0, Math.min(MAX_COUNT, n)) } : p)));

  // In the bottom panel: each object's components, and how many of each go into the box.
  const componentList = (side: Side) => (
    <div className={`so-group ${side}`}>
      <div className="pc-label">{obj?.[side].name}</div>
      <ul className="so-parts">
        {parts
          .filter((p) => p.side === side)
          .map((p) => (
            <li key={p.key} className={p.n ? "on" : ""}>
              <button className="so-part-pic" onClick={() => setCount(p.key, p.n ? 0 : Math.max(1, p.count))} title={p.n ? "Leave it out" : "Put it in"}>
                <img src={p.url} alt="" />
              </button>
              <span className="so-part-name" title={p.name}>
                {p.name}
              </span>
              <span className="so-count">
                <button onClick={() => setCount(p.key, p.n - 1)} disabled={p.n === 0} aria-label={`Fewer ${p.name}`}>
                  −
                </button>
                <b>{p.n}</b>
                <button onClick={() => setCount(p.key, p.n + 1)} disabled={p.n === MAX_COUNT} aria-label={`More ${p.name}`}>
                  +
                </button>
              </span>
            </li>
          ))}
      </ul>
    </div>
  );

  return (
    <div className="cl">
      <MethodMenu active={2} title={t.menuTitle} comingSoon={t.comingSoon} />

      <div className="cl-work">
        <div className="cl-title">
          <span className="label">Method 2</span>
          <h2>{m.name}</h2>
          <p>{m.principle}</p>
        </div>

        {error && (
          <div className="error cl-error" onClick={() => setError("")}>
            {error}
          </div>
        )}

        <div className="cl-grid">
          <ObjectColumn side="B" object={obj?.B} />

          <section className="cl-center">
            {!ready ? (
              <div className="cl-empty">
                {loading ? (
                  <div className="loading">
                    <div className="spinner" />
                    <div>{m.loadingText}</div>
                  </div>
                ) : (
                  <>
                    <button className="primary" disabled={!obj} onClick={decompose}>
                      {m.instruction}
                    </button>
                  </>
                )}
              </div>
            ) : (
              <>
                <div className="so-stage">
                  <div className="so-space" ref={boxRef} onClick={chance} title={m.clickHint}>
                    <canvas ref={canvasRef} />
                    <span className="so-hint">{last ? `${last}!` : m.clickHint}</span>
                  </div>
                  {result && (
                    <div className="so-result">
                      <div className="so-result-img">
                        {result.image ? (
                          <img src={result.image} alt="The object made from the arrangement" />
                        ) : (
                          <>
                            {(result.previous || result.arrangement) && <img className="faint" src={result.previous || result.arrangement} alt="" />}
                            {result.error ? (
                              <div className="mx-img-error">{result.error}</div>
                            ) : (
                              <div className="loading">
                                <div className="spinner" />
                                <div>{m.objectLoadingText}</div>
                              </div>
                            )}
                          </>
                        )}
                        {result.image && result.arrangement && (
                          <figure className="so-result-from" title="The arrangement it was made from">
                            <img src={result.arrangement} alt="" />
                          </figure>
                        )}
                        <span className="so-result-form">{FORMS[result.form]}</span>
                      </div>
                      {(result.image || result.previous) && (
                        <div className="so-scale" role="radiogroup" aria-label={m.scaleLabel}>
                          <span className="pc-label">{m.scaleLabel}</span>
                          <div>
                            {FORMS.map((f, i) => (
                              <button
                                key={f}
                                role="radio"
                                aria-checked={i === result.form}
                                className={i === result.form ? "on" : ""}
                                disabled={busy || i === result.form}
                                onClick={() => makeObject(result.arrangement, i, result.image, result.form)}
                              >
                                {f}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      <div className="so-result-buttons">
                        {result.image && (
                          <button className="primary" onClick={() => keep()} disabled={!!result.keptId}>
                            {result.keptId ? "Kept ✓" : m.keepButton}
                          </button>
                        )}
                        {!busy && result.arrangement && (
                          <button className="ghost" onClick={() => makeObject(result.arrangement, result.form)} title="A new object from the same arrangement, at the same place on the scale">
                            {m.againButton}
                          </button>
                        )}
                        <button className="ghost" onClick={back}>
                          {m.backButton}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                {kept.length > 0 && (
                  <div className="cl-strip">
                    {kept.map((v) => (
                      <button key={v.id} className={`cl-thumb ver${result?.keptId === v.id ? " on" : ""}`} onClick={() => show(v)} title={`${v.title} · ${v.description}`}>
                        <img src={v.image} alt="" />
                        <span>{v.title.replace("Object ", "#")}</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>

          <ObjectColumn side="A" object={obj?.A} />
        </div>

        {ready && (
          <section className="cl-sliders">
            <div className="cl-desk so-desk">
              {componentList("B")}
              {componentList("A")}
              <span className="cl-desk-divider" />
              <div className="so-chance">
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
              </div>
            </div>
            <div className="cl-buttons">
              <button className="primary" onClick={chance} disabled={busy}>
                Let chance move it
              </button>
              <button className="primary" onClick={() => makeObject()} disabled={busy}>
                {m.objectButton}
              </button>
              {naming === null ? (
                <button className="ghost" disabled={!canSave} onClick={() => setNaming(result?.keptId ? kept.find((v) => v.id === result.keptId)!.title : `Object ${kept.length + (result?.image ? 1 : 0)}`)}>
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
