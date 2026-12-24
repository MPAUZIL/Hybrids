"use client";

import { useEffect, useState } from "react";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/settings-defaults";
import {
  ID, MAX_CUSTOM, MIDDLE, SEP, STOPS, axisKeys, changedAxes, initialParams,
  type Axis,
} from "@/lib/mechanisms/negotiation";
import type { MechObject, Params, Side, Version } from "@/lib/mechanisms/types";
import { MethodMenu, ObjectColumn, loadPair } from "./Shell";

type Texts = Settings["mechanisms"];
type MechTexts = Pick<
  Settings["negotiation"],
  | "name" | "principle" | "instruction" | "loadingText" | "chooseText" | "loadingImage"
  | "resetAllButton" | "addPlaceholder" | "addButton" | "addingText" | "oneChangeText" | "oneChange"
>;

async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({ error: `Server error (${r.status})` }));
  if (!r.ok) throw new Error(j.error || `Server error (${r.status})`);
  return j as T;
}

function Spinner({ text }: { text?: string }) {
  return (
    <div className="loading">
      <div className="spinner" />
      {text && <div>{text}</div>}
    </div>
  );
}

/**
 * Method 5 (Negotiation) on one shared screen: every slider is one quality, from Participant 2's
 * object (left) to Participant 1's (right). Claude describes where each object stands on it (for
 * Gemini only; the sliders show just the quality); the pair moves the sliders and can add
 * qualities of their own. After a version they agree on one adjustment at a time; "Reset all
 * choices" starts the negotiation again from the middle.
 */
export default function Negotiation() {
  const [t, setT] = useState<Texts>(DEFAULT_SETTINGS.mechanisms);
  const [m, setM] = useState<MechTexts>(DEFAULT_SETTINGS.negotiation);
  const [obj, setObj] = useState<Record<Side, MechObject> | null>(null);
  /** Every quality described so far (fixed and added), by key. */
  const [defs, setDefs] = useState<Record<string, Axis> | null>(null);
  const [analysing, setAnalysing] = useState(false);
  const [versions, setVersions] = useState<Version[]>([]);
  const [currentId, setCurrentId] = useState("");
  const [draft, setDraft] = useState<Params>(initialParams);
  /**
   * What the one-adjustment rule compares with: the version on screen, or null after "Reset all
   * choices" (a fresh start, every slider free until the next version).
   */
  const [base, setBase] = useState<Params | null>(null);
  const [quality, setQuality] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [naming, setNaming] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/settings?scope=mechanisms")
      .then((r) => r.json())
      .then((j) => {
        if (j.mechanisms) setT(j.mechanisms);
        if (j.negotiation) setM(j.negotiation);
      })
      .catch(() => {});
    loadPair()
      .then(setObj)
      .catch((e) => setError(String(e)));
  }, []);

  const ids = obj ? { A: obj.A.id, B: obj.B.id } : { A: "", B: "" };
  const current = versions.find((v) => v.id === currentId);
  const axesOf = (p: Params) => (defs ? axisKeys(p).flatMap((k) => (defs[k] ? [defs[k]] : [])) : []);

  const analyse = async () => {
    if (!obj) return;
    setAnalysing(true);
    setError("");
    try {
      const r = await post<{ axes: Axis[] }>(`/api/mechanisms/${ID}/analyse`, { ids });
      setDefs(Object.fromEntries(r.axes.map((a) => [a.key, a])));
      setDraft({ ...initialParams(), axes: r.axes.map((a) => a.key).join(SEP) });
    } catch (e) {
      setError((e as Error).message);
    }
    setAnalysing(false);
  };

  const edit = (f: (d: Params) => Params) => {
    setSaved("");
    setDraft(f);
  };

  // After the first version, one adjustment at a time (when the setting is on).
  const changed = base ? changedAxes(base, draft) : [];
  const frozen = (key: string) => m.oneChange && changed.length > 0 && !changed.includes(key);
  const customCount = axisKeys(draft).filter((k) => defs?.[k]?.custom).length;
  const canAdd = !!defs && !adding && customCount < MAX_CUSTOM && !(m.oneChange && changed.length > 0);

  /** Every slider back to the middle (added sliders stay), and every slider free again. */
  const resetAll = () => {
    setBase(null);
    edit((d) => ({ ...d, ...Object.fromEntries(axisKeys(d).map((k) => [k, MIDDLE])) }));
  };
  const atStart = !base && axisKeys(draft).every((k) => Number(draft[k]) === MIDDLE);

  const addAxis = async () => {
    const q = quality.trim();
    if (!q || !canAdd) return;
    setAdding(true);
    setError("");
    try {
      const r = await post<{ axis: Omit<Axis, "key"> }>(`/api/mechanisms/${ID}/axis`, { ids, quality: q });
      let n = 1;
      while (defs?.[`added${n}`]) n++;
      const key = `added${n}`;
      setDefs((x) => ({ ...x, [key]: { ...r.axis, key, custom: true } }));
      edit((d) => ({ ...d, axes: [...axisKeys(d), key].join(SEP), [key]: MIDDLE }));
      setQuality("");
    } catch (e) {
      setError((e as Error).message);
    }
    setAdding(false);
  };

  const removeAxis = (key: string) =>
    edit((d) => {
      const out: Params = { ...d, axes: axisKeys(d).filter((k) => k !== key).join(SEP) };
      delete out[key];
      return out;
    });

  const draw = async (v: Version, previous?: string, fromParams?: Params) => {
    setVersions((vs) => vs.map((x) => (x.id === v.id ? { ...x, error: undefined } : x)));
    try {
      const { image } = await post<{ image: string }>(`/api/mechanisms/${ID}/draw`, {
        ids,
        params: v.params,
        axes: axesOf(v.params),
        previous,
        fromParams,
      });
      setVersions((vs) => vs.map((x) => (x.id === v.id ? { ...x, image } : x)));
    } catch (e) {
      setVersions((vs) => vs.map((x) => (x.id === v.id ? { ...x, error: (e as Error).message } : x)));
    }
  };

  const generate = async () => {
    if (!obj || !defs) return;
    const n = versions.length + 1;
    const v: Version = {
      id: `v${n}-${Date.now()}`,
      label: `version_${n}`,
      title: `Version ${n}`,
      description: "",
      params: { ...draft },
      idea: "",
    };
    setVersions((vs) => [...vs, v]);
    setCurrentId(v.id);
    setBase(v.params);
    setSaved("");
    // The new version evolves from the one on screen (after "Reset all choices" it starts afresh).
    const evolve = base && current?.image;
    await draw(v, evolve ? current.image : undefined, evolve ? current.params : undefined);
  };

  const select = (v: Version) => {
    setCurrentId(v.id);
    setDraft({ ...v.params });
    setBase(v.params);
    setSaved("");
  };

  const save = async () => {
    if (!current?.image || naming === null) return;
    const name = naming.trim() || current.title;
    setError("");
    try {
      const r = await post<{ saved: string }>("/api/mechanisms/save", {
        mechanism: ID,
        ids,
        analysis: { axes: defs ? Object.values(defs) : [] },
        versions,
        chosenId: current.id,
        name,
      });
      setNaming(null);
      setVersions((vs) => vs.map((x) => (x.id === current.id ? { ...x, title: name } : x)));
      setSaved(r.saved);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const pending = !!current && !current.image && !current.error;
  const unchanged = !!base && changed.length === 0;

  const axisRow = (a: Axis) => {
    const value = Number(draft[a.key] ?? MIDDLE);
    const isFrozen = frozen(a.key);
    return (
      <div
        key={a.key}
        className={`ng-axis${changed.includes(a.key) ? " changed" : ""}${isFrozen ? " frozen" : ""}`}
      >
        <b className="ng-axis-label">{a.label}</b>
        <input
          type="range"
          min={0}
          max={STOPS - 1}
          step={1}
          value={value}
          disabled={isFrozen}
          onChange={(e) => {
            const v = Number(e.target.value);
            edit((d) => ({ ...d, [a.key]: v }));
          }}
          aria-label={`${a.label}: ${obj?.B.name} to ${obj?.A.name}`}
        />
        {a.custom ? (
          <button className="ng-remove" disabled={isFrozen} title="Remove this slider" onClick={() => removeAxis(a.key)}>
            ×
          </button>
        ) : (
          <span />
        )}
      </div>
    );
  };

  return (
    <div className={`cl ng${defs ? " playing" : ""}`}>
      <MethodMenu active={5} title={t.menuTitle} comingSoon={t.comingSoon} />

      <div className="cl-work">
        <div className="cl-title">
          <span className="label">Method 5</span>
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
            {!defs && (
              <div className="cl-empty">
                {analysing ? (
                  <Spinner text={m.loadingText} />
                ) : (
                  <button className="primary" disabled={!obj || ids.A === ids.B} onClick={analyse}>
                    {m.instruction}
                  </button>
                )}
              </div>
            )}

            {defs && !current && (
              <div className="cl-empty">
                <p>{m.chooseText}</p>
              </div>
            )}

            {current && (
              <>
                <div className="cl-preferred">
                  <div className="mx-img">
                    {current.image ? (
                      <img src={current.image} alt={current.title} />
                    ) : current.error ? (
                      <div className="mx-img-error">
                        {current.error}
                        <button className="ghost" onClick={() => draw(current)}>
                          Try again
                        </button>
                      </div>
                    ) : (
                      <Spinner text={m.loadingImage} />
                    )}
                  </div>
                  <h3>{current.title}</h3>
                </div>
                {versions.length > 1 && (
                  <div className="cl-strip">
                    {versions.map((v) => (
                      <button
                        key={v.id}
                        className={`cl-thumb ver${v.id === currentId ? " on" : ""}`}
                        onClick={() => select(v)}
                        title={v.title}
                      >
                        {v.image ? <img src={v.image} alt="" /> : <div className="spinner small" />}
                        <span>{v.title.split(" · ").pop()}</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>

          <ObjectColumn side="A" object={obj?.A} />
        </div>

        {defs && (
          <section className="cl-sliders">
            <div className="ng-desk">
              <div className="ng-ends">
                <span className="B">← {obj?.B.name}</span>
                <span className="A">{obj?.A.name} →</span>
              </div>
              {axesOf(draft).map(axisRow)}
              {customCount < MAX_CUSTOM && (
                <form
                  className="ng-add"
                  onSubmit={(e) => {
                    e.preventDefault();
                    addAxis();
                  }}
                >
                  {adding ? (
                    <Spinner text={m.addingText} />
                  ) : (
                    <>
                      <input
                        value={quality}
                        onChange={(e) => setQuality(e.target.value)}
                        placeholder={m.addPlaceholder}
                        maxLength={60}
                        disabled={!canAdd}
                      />
                      <button className="ghost" type="submit" disabled={!canAdd || !quality.trim()}>
                        {m.addButton}
                      </button>
                    </>
                  )}
                </form>
              )}
            </div>
            <div className="cl-buttons">
              <button className="primary" disabled={pending || unchanged} onClick={generate}>
                {t.generateButton}
              </button>
              {m.oneChange && changed.length > 0 && <small className="st-need">{m.oneChangeText}</small>}
              <button className={`link cl-reset${changed.length ? "" : " off"}`} onClick={() => {
                  if (!current) return;
                  setDraft({ ...current.params });
                  setBase(current.params);
                }}>
                Reset changes
              </button>
              <button className="link cl-reset" disabled={atStart} onClick={resetAll}>
                {m.resetAllButton}
              </button>
              {naming === null ? (
                <button
                  className="ghost"
                  disabled={!current?.image}
                  onClick={() => current && setNaming(current.title.replace(/ · v\d+$/, ""))}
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
