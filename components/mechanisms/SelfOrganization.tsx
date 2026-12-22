"use client";

import { useEffect, useRef, useState } from "react";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/settings-defaults";
import { CHANCES, DEFAULT_PARAMS, ID, MAX_COUNT, PARAMS } from "@/lib/mechanisms/self-organization";
import type { Component, MechObject, Params, Side, Version } from "@/lib/mechanisms/types";
import ParamControl from "./ParamControl";
import { MethodMenu, ObjectColumn, loadPair } from "./Shell";
import { loadSprite, Space, type ChanceKind, type Sprite } from "./sim";

type Texts = Settings["mechanisms"];
type SoTexts = Pick<
  Settings["selfOrganization"],
  "name" | "principle" | "instruction" | "emptyText" | "loadingText" | "clickHint" | "captureButton"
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

/**
 * Method 2 on the shared screen: the components of both objects move in a framework in the
 * middle; each click lets chance rearrange them. Captures keep the configurations they like.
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
  const [captures, setCaptures] = useState<Version[]>([]);
  const [last, setLast] = useState("");
  const [naming, setNaming] = useState<string | null>(null);
  const [saved, setSaved] = useState("");

  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const spaceRef = useRef<Space | null>(null);

  useEffect(() => {
    fetch("/api/settings?scope=mechanisms")
      .then((r) => r.json())
      .then((j) => {
        if (j.mechanisms) setT(j.mechanisms);
        if (j.selfOrganization) setM(j.selfOrganization);
      })
      .catch(() => {});
    loadPair().then(setObj).catch((e) => setError(String(e)));
  }, []);

  const ready = parts.length > 0 && parts.every((p) => sprites[p.key]);

  // The space lives as long as the canvas is on screen.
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

  const chance = () => {
    const pick = CHANCES[Number(params.chance)];
    const kind = (pick === "Random" ? CHANCES[1 + Math.floor(Math.random() * 4)] : pick) as ChanceKind;
    setLast(kind);
    spaceRef.current?.chance(kind);
  };

  const capture = () => {
    const space = spaceRef.current;
    if (!space) return null;
    const n = captures.length + 1;
    const v: Version = {
      id: `c${n}-${Date.now()}`,
      label: `configuration_${n}`,
      title: `Configuration ${n}`,
      description: "",
      params: {
        ...params,
        chance: CHANCES[Number(params.chance)],
        components: parts.filter((p) => p.n > 0).map((p) => `${p.side}: ${p.name} ×${p.n}`).join(", "),
      },
      idea: "",
      image: space.snapshot(),
    };
    setCaptures((c) => [...c, v]);
    return v;
  };

  const save = async () => {
    if (naming === null || !obj) return;
    const v = capture();
    if (!v) return;
    const name = naming.trim() || v.title;
    setError("");
    try {
      const r = await post<{ saved: string }>("/api/mechanisms/save", {
        mechanism: ID,
        ids: { A: obj.A.id, B: obj.B.id },
        analysis: { components: parts.map(({ side, name, count, size, n }) => ({ side, name, suggested: count, size, used: n })) },
        versions: [...captures, v],
        chosenId: v.id,
        name,
      });
      setSaved(r.saved);
      setNaming(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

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
                    <p>{m.emptyText}</p>
                    <button className="primary" disabled={!obj} onClick={decompose}>
                      {m.instruction}
                    </button>
                  </>
                )}
              </div>
            ) : (
              <>
                <div className="so-space" ref={boxRef} onClick={chance} title={m.clickHint}>
                  <canvas ref={canvasRef} />
                  <span className="so-hint">{last ? `${last}!` : m.clickHint}</span>
                </div>
                {captures.length > 0 && (
                  <div className="cl-strip">
                    {captures.map((c) => (
                      <a key={c.id} className="cl-thumb ver" href={c.image} download={`${c.label}.png`} title={`${c.title} (click to download)`}>
                        <img src={c.image} alt="" />
                        <span>{c.title.replace("Configuration ", "#")}</span>
                      </a>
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
              <button className="primary" onClick={chance}>
                Let chance move it
              </button>
              <button className="ghost" onClick={() => capture()}>
                {m.captureButton}
              </button>
              {naming === null ? (
                <button className="ghost" onClick={() => setNaming(`Configuration ${captures.length + 1}`)}>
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
