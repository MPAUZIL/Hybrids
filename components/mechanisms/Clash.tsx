"use client";

import { useEffect, useMemo, useState } from "react";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/settings-defaults";
import { ID, PARAMS } from "@/lib/mechanisms/clash";
import { MethodMenu, ObjectColumn } from "./Shell";
import type { MechObject, ObjectAnalysis, Params, Side, Variation, Version } from "@/lib/mechanisms/types";
import ParamControl from "./ParamControl";

type Texts = Settings["mechanisms"];
type MechTexts = Pick<Settings["clash"], "name" | "principle" | "instruction">;

async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({ error: `Server error (${r.status})` }));
  if (!r.ok) throw new Error(j.error || `Server error (${r.status})`);
  return j as T;
}

const other = (s: Side): Side => (s === "A" ? "B" : "A");
const sameParams = (a: Params, b: Params) => PARAMS.every((p) => String(a[p.key]) === String(b[p.key]));

function Spinner({ text }: { text?: string }) {
  return (
    <div className="loading">
      <div className="spinner" />
      {text && <div>{text}</div>}
    </div>
  );
}

/** A version's picture, or a spinner / error while it is drawn. */
function Picture({ v, loading, onRetry }: { v: Version; loading: string; onRetry?: () => void }) {
  if (v.image) return <img src={v.image} alt={v.title} />;
  if (v.error)
    return (
      <div className="mx-img-error">
        {v.error}
        {onRetry && (
          <button className="ghost" onClick={(e) => { e.stopPropagation(); onRetry(); }}>
            Try again
          </button>
        )}
      </div>
    );
  return <Spinner text={loading} />;
}

/**
 * Method 1 (Clash) on one shared screen that never scrolls: the methods menu on the left,
 * object B, the hybrid, object A, and the sliders side by side below once the pair has chosen.
 */
export default function Clash() {
  const [t, setT] = useState<Texts>(DEFAULT_SETTINGS.mechanisms);
  const [m, setM] = useState<MechTexts>(DEFAULT_SETTINGS.clash);
  const [objects, setObjects] = useState<MechObject[]>([]);
  const [ids, setIds] = useState<Record<Side, string>>({ A: "", B: "" });
  const [analysis, setAnalysis] = useState<Record<Side, ObjectAnalysis> | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  /** The preferred version shown large in the middle ("" = not chosen yet). */
  const [currentId, setCurrentId] = useState("");
  /** The alternative the preferred version comes from. */
  const [chosenAlt, setChosenAlt] = useState("");
  const [draft, setDraft] = useState<Params>({});
  const [planning, setPlanning] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  /** The hybrid's name while the participants edit it before saving (null = not saving). */
  const [naming, setNaming] = useState<string | null>(null);

  const loadObjects = async () => {
    const j = await fetch("/api/mechanisms/objects").then((r) => r.json());
    setObjects(j.objects || []);
    return (j.objects || []) as MechObject[];
  };

  useEffect(() => {
    fetch("/api/settings?scope=mechanisms")
      .then((r) => r.json())
      .then((j) => {
        if (j.mechanisms) setT(j.mechanisms);
        if (j.clash) setM(j.clash);
      })
      .catch(() => {});
    loadObjects()
      .then((list) => {
        // ?a=…&b=… (from the mechanisms list) picks the objects; otherwise the first two.
        const q = new URLSearchParams(window.location.search);
        const pick = (k: string, fallback: number) => list.find((o) => o.id === q.get(k))?.id || list[fallback]?.id || "";
        setIds({ A: pick("a", 0), B: pick("b", 1) });
      })
      .catch((e) => setError(String(e)));
  }, []);

  const obj = useMemo(() => {
    const find = (id: string) => objects.find((o) => o.id === id);
    const A = find(ids.A), B = find(ids.B);
    return A && B ? ({ A, B } as Record<Side, MechObject>) : null;
  }, [objects, ids]);

  const alternatives = versions.filter((v) => v.id.startsWith("alt-"));
  const later = versions.filter((v) => !v.id.startsWith("alt-"));
  const current = versions.find((v) => v.id === currentId);

  const reset = () => {
    setAnalysis(null);
    setVersions([]);
    setCurrentId("");
    setChosenAlt("");
    setSaved("");
    setError("");
  };

  const draw = async (v: Version, previous?: string, fromParams?: Params) => {
    setVersions((vs) => vs.map((x) => (x.id === v.id ? { ...x, error: undefined } : x)));
    try {
      const { image } = await post<{ image: string }>(`/api/mechanisms/${ID}/draw`, {
        ids,
        params: v.params,
        idea: v.idea,
        previous,
        fromParams,
      });
      setVersions((vs) => vs.map((x) => (x.id === v.id ? { ...x, image } : x)));
    } catch (e) {
      setVersions((vs) => vs.map((x) => (x.id === v.id ? { ...x, error: (e as Error).message } : x)));
    }
  };

  const createAlternatives = async () => {
    if (!obj) return;
    reset();
    setPlanning(true);
    try {
      const plan = await post<{ analysis: Record<Side, ObjectAnalysis>; variations: Variation[] }>(
        `/api/mechanisms/${ID}/plan`,
        { ids },
      );
      setAnalysis(plan.analysis);
      const alts: Version[] = plan.variations.map((v, i) => ({ id: `alt-${i + 1}`, label: `alternative_${i + 1}`, ...v }));
      setVersions(alts);
      setPlanning(false);
      await Promise.all(alts.map((v) => draw(v)));
    } catch (e) {
      setError((e as Error).message);
      setPlanning(false);
    }
  };

  const select = (v: Version) => {
    if (v.id.startsWith("alt-")) setChosenAlt(v.id);
    setCurrentId(v.id);
    setDraft({ ...v.params });
    setSaved("");
  };

  const setParam = (key: string, value: string | number) => {
    setDraft((d) => {
      const next = { ...d, [key]: value };
      if (key === "base" && analysis && value !== d.base) {
        // A new base has other parts, and the feature now comes from the other object.
        const base = value as Side;
        if (!analysis[base].parts.includes(String(d.place))) next.place = analysis[base].parts[0] || "";
        if (!analysis[other(base)].features.includes(String(d.feature)))
          next.feature = analysis[other(base)].features[0] || "";
      }
      return next;
    });
  };

  const generate = async () => {
    if (!current) return;
    const n = later.length + 2;
    const origin = versions.find((v) => v.id === chosenAlt) || current;
    const v: Version = {
      id: `v${n}-${Date.now()}`,
      label: `version_${n}`,
      title: `${origin.title} · v${n}`,
      description: origin.description,
      params: { ...draft },
      idea: current.idea,
    };
    setVersions((vs) => [...vs, v]);
    setCurrentId(v.id);
    setSaved("");
    // Same base: send the current picture so the new version evolves from it.
    const previous = current.params.base === draft.base ? current.image : undefined;
    await draw(v, previous, current.params);
  };

  const save = async () => {
    if (!current?.image || naming === null) return;
    const name = naming.trim() || current.title;
    setError("");
    try {
      const r = await post<{ saved: string }>("/api/mechanisms/save", {
        mechanism: ID,
        ids,
        analysis,
        versions,
        chosenId: current.id,
        name,
      });
      setNaming(null);
      // The name they chose now shows as the hybrid's title.
      setVersions((vs) => vs.map((x) => (x.id === current.id ? { ...x, title: name } : x)));
      setSaved(r.saved);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const listFor = (key: string, p: Params): string[] | undefined => {
    if (!analysis) return undefined;
    const base: Side = p.base === "B" ? "B" : "A";
    if (key === "place") return analysis[base].parts;
    if (key === "feature") return analysis[other(base)].features;
    return undefined;
  };



  const changed = current ? !sameParams(current.params, draft) : false;
  const pending = !!current && !current.image && !current.error;
  // Once chosen, the objects show which one is the base (following the sliders).
  const baseSide: Side | null = current ? (draft.base === "B" ? "B" : "A") : null;
  const origin = versions.find((v) => v.id === chosenAlt);

  const objectColumn = (s: Side) => (
    <ObjectColumn
      side={s}
      object={obj?.[s]}
      role={baseSide ? (baseSide === s ? "Base" : "Feature") : undefined}
      highlighted={baseSide === s}
      // Once an alternative is chosen, clicking the other object makes it the base.
      onPick={current && baseSide !== s ? () => setParam("base", s) : undefined}
      pickLabel="Make this the base"
    />
  );

  const paramProps = (key: string) => ({
    value: draft[key],
    changed: !!current && String(draft[key]) !== String(current.params[key]),
    onChange: (v: string | number) => setParam(key, v),
  });

  return (
    <div className={`cl${current ? " playing" : ""}`}>
      <MethodMenu active={1} title={t.menuTitle} comingSoon={t.comingSoon} />

      <div className="cl-work">
        <div className="cl-title">
          <span className="label">Method 1</span>
          <h2>{m.name}</h2>
          <p>{m.principle}</p>
        </div>

        {error && (
          <div className="error cl-error" onClick={() => setError("")}>
            {error}
          </div>
        )}

        <div className="cl-grid">
          {objectColumn("B")}

          <section className="cl-center">
            {!versions.length && (
              <div className="cl-empty">
                {planning ? (
                  <Spinner text={t.loadingPlan} />
                ) : (
                  <>
                    <p>{t.emptyText}</p>
                    <button className="primary" disabled={!obj || ids.A === ids.B} onClick={createAlternatives}>
                      {m.instruction}
                    </button>
                  </>
                )}
              </div>
            )}

            {versions.length > 0 && !current && (
              <>
                <p className="cl-hint">{t.chooseText}</p>
                <div className="cl-alts">
                  {alternatives.map((v, i) => (
                    <button key={v.id} className="cl-alt" disabled={!v.image} onClick={() => select(v)} title={v.description}>
                      <div className="mx-img">
                        <Picture v={v} loading={t.loadingImage} onRetry={() => draw(v)} />
                      </div>
                      <b>
                        {i + 1} · {v.title}
                      </b>
                    </button>
                  ))}
                </div>
              </>
            )}

            {current && (
              <>
                <div className="cl-preferred">
                  <div className="mx-img">
                    <Picture v={current} loading={t.loadingImage} onRetry={() => draw(current)} />
                  </div>
                  <h3>{current.title}</h3>
                </div>
                <div className="cl-strip">
                  {alternatives
                    .filter((v) => v.id !== chosenAlt)
                    .map((v) => (
                      <button key={v.id} className="cl-thumb" onClick={() => select(v)} disabled={!v.image} title={v.title}>
                        <Picture v={v} loading="" />
                      </button>
                    ))}
                  {later.length > 0 && (
                    <>
                      <span className="cl-divider" title="Your versions" />
                      {[origin, ...later].filter((v): v is Version => !!v).map((v) => (
                        <button
                          key={v.id}
                          className={`cl-thumb ver${v.id === currentId ? " on" : ""}`}
                          onClick={() => select(v)}
                          title={v.title}
                        >
                          {v.image ? <img src={v.image} alt="" /> : <div className="spinner small" />}
                          <span>{v.id.startsWith("alt-") ? "start" : v.title.split(" · ").pop()}</span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              </>
            )}
          </section>

          {objectColumn("A")}
        </div>

        {current && obj && (
          <section className="cl-sliders">
            <div className="cl-desk">
              {PARAMS.filter((p) => p.control === "list").map((p) => (
                <ParamControl key={p.key} def={p} list={listFor(p.key, draft)} {...paramProps(p.key)} />
              ))}
              <span className="cl-desk-divider" />
              {PARAMS.filter((p) => p.control === "slider").map((p) => (
                <ParamControl key={p.key} def={p} {...paramProps(p.key)} />
              ))}
            </div>
            <div className="cl-buttons">
              <button className="primary" disabled={pending} onClick={generate}>
                {t.generateButton}
              </button>
              {/* Always takes its space, so the buttons below never move. */}
              <button className={`link cl-reset${changed ? "" : " off"}`} onClick={() => setDraft({ ...current.params })}>
                Reset changes
              </button>
              {naming === null ? (
                <button
                  className="ghost"
                  disabled={!current.image}
                  onClick={() => setNaming(current.title.replace(/ · v\d+$/, ""))}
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
