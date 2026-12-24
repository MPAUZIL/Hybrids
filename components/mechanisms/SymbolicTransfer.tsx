"use client";

import { useEffect, useState } from "react";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/settings-defaults";
import {
  DEFAULT_PARAMS, ID, PARAMS, SEP, featureKey, splitLabels,
  type Feature, type SymbolicAnalysis,
} from "@/lib/mechanisms/symbolic-transfer";
import type { MechObject, Params, Side, Version } from "@/lib/mechanisms/types";
import { MethodMenu, ObjectColumn, loadPair } from "./Shell";
import ParamControl from "./ParamControl";

type Texts = Settings["mechanisms"];
type MechTexts = Pick<
  Settings["symbolicTransfer"],
  | "name" | "principle" | "instruction" | "loadingText" | "chooseText" | "needText" | "loadingImage"
  | "functionLabel" | "symbolicLabel" | "aestheticLabel" | "scaleLabel"
>;

async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({ error: `Server error (${r.status})` }));
  if (!r.ok) throw new Error(j.error || `Server error (${r.status})`);
  return j as T;
}

const SIDES: Side[] = ["A", "B"];
const KEYS = ["fromA", "fromB", ...PARAMS.map((p) => p.key)];
const sameParams = (a: Params, b: Params) => KEYS.every((k) => String(a[k] ?? "") === String(b[k] ?? ""));

function Spinner({ text }: { text?: string }) {
  return (
    <div className="loading">
      <div className="spinner" />
      {text && <div>{text}</div>}
    </div>
  );
}

/**
 * Method 4 (Symbolic Transfer) on one shared screen: Claude finds the symbolic and aesthetic
 * features of each object. The pair first chooses the features to take from each object (under
 * each object), then, in the bar below, the neutral object (vase, bowl or candlesticks), its place
 * between sculptural and functional, and the ceramic; Gemini makes each version as one neutral ceramic object.
 */
export default function SymbolicTransfer() {
  const [t, setT] = useState<Texts>(DEFAULT_SETTINGS.mechanisms);
  const [m, setM] = useState<MechTexts>(DEFAULT_SETTINGS.symbolicTransfer);
  const [obj, setObj] = useState<Record<Side, MechObject> | null>(null);
  const [analysis, setAnalysis] = useState<SymbolicAnalysis | null>(null);
  const [analysing, setAnalysing] = useState(false);
  const [versions, setVersions] = useState<Version[]>([]);
  const [currentId, setCurrentId] = useState("");
  const [draft, setDraft] = useState<Params>({ ...DEFAULT_PARAMS });
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [naming, setNaming] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/settings?scope=mechanisms")
      .then((r) => r.json())
      .then((j) => {
        if (j.mechanisms) setT(j.mechanisms);
        if (j.symbolicTransfer) setM(j.symbolicTransfer);
      })
      .catch(() => {});
    loadPair()
      .then(setObj)
      .catch((e) => setError(String(e)));
  }, []);

  const ids = obj ? { A: obj.A.id, B: obj.B.id } : { A: "", B: "" };
  const current = versions.find((v) => v.id === currentId);

  const analyse = async () => {
    if (!obj) return;
    setAnalysing(true);
    setError("");
    try {
      const r = await post<{ analysis: SymbolicAnalysis }>(`/api/mechanisms/${ID}/analyse`, { ids });
      setAnalysis(r.analysis);
    } catch (e) {
      setError((e as Error).message);
    }
    setAnalysing(false);
  };

  const setParam = (key: string, value: string | number) => {
    setSaved("");
    setDraft((d) => ({ ...d, [key]: value }));
  };

  /** Adds or removes one feature of one object, keeping the order of the analysis. */
  const toggle = (s: Side, label: string) => {
    if (!analysis) return;
    const on = new Set(splitLabels(draft[featureKey(s)]));
    if (on.has(label)) on.delete(label);
    else on.add(label);
    setParam(featureKey(s), analysis[s].features.filter((f) => on.has(f.label)).map((f) => f.label).join(SEP));
  };

  const chosen = (p: Params, s: Side): Feature[] => {
    const on = new Set(splitLabels(p[featureKey(s)]));
    return analysis ? analysis[s].features.filter((f) => on.has(f.label)) : [];
  };

  const draw = async (v: Version, previous?: string, fromParams?: Params) => {
    setVersions((vs) => vs.map((x) => (x.id === v.id ? { ...x, error: undefined } : x)));
    try {
      const { image } = await post<{ image: string }>(`/api/mechanisms/${ID}/draw`, {
        ids,
        params: v.params,
        features: { A: chosen(v.params, "A"), B: chosen(v.params, "B") },
        previous,
        fromParams,
      });
      setVersions((vs) => vs.map((x) => (x.id === v.id ? { ...x, image } : x)));
    } catch (e) {
      setVersions((vs) => vs.map((x) => (x.id === v.id ? { ...x, error: (e as Error).message } : x)));
    }
  };

  const neutralName = (p: Params) => def("neutral").stops![Number(p.neutral) || 0]?.label || "";
  const ready = SIDES.every((s) => chosen(draft, s).length > 0);

  const generate = async () => {
    if (!obj || !ready) return;
    const n = versions.length + 1;
    const from = (s: Side) => `${obj[s].name}: ${chosen(draft, s).map((f) => f.label).join(", ")}`;
    const v: Version = {
      id: `v${n}-${Date.now()}`,
      label: `version_${n}`,
      title: `${neutralName(draft)} · v${n}`,
      description: `${neutralName(draft)} with ${from("A")}; ${from("B")}`,
      params: { ...draft },
      idea: "",
    };
    setVersions((vs) => [...vs, v]);
    setCurrentId(v.id);
    setSaved("");
    // Same neutral object: the new version evolves from the one on screen.
    const keep = current?.image && current.params.neutral === draft.neutral;
    await draw(v, keep ? current.image : undefined, keep ? current.params : undefined);
  };

  const select = (v: Version) => {
    setCurrentId(v.id);
    setDraft({ ...v.params });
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
        analysis,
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

  const changed = current ? !sameParams(current.params, draft) : false;
  const pending = !!current && !current.image && !current.error;

  const objectColumn = (s: Side) => {
    const on = new Set(splitLabels(draft[featureKey(s)]));
    const was = new Set(current ? splitLabels(current.params[featureKey(s)]) : []);
    return (
      <ObjectColumn side={s} object={obj?.[s]} highlighted={on.size > 0}>
        {analysis && (
          <div className="st-features">
            <div className="st-func">
              <small>{m.functionLabel}</small> {analysis[s].function}
            </div>
            {(["symbolic", "aesthetic"] as const).map((kind) => (
              <div key={kind} className="st-group">
                <small>{kind === "symbolic" ? m.symbolicLabel : m.aestheticLabel}</small>
                <div className="st-chips">
                  {analysis[s].features
                    .filter((f) => f.kind === kind)
                    .map((f) => (
                      <button
                        key={f.label}
                        className={`st-chip${on.has(f.label) ? " on" : ""}${current && on.has(f.label) !== was.has(f.label) ? " changed" : ""}`}
                        aria-pressed={on.has(f.label)}
                        title={f.text}
                        onClick={() => toggle(s, f.label)}
                      >
                        {f.label}
                      </button>
                    ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </ObjectColumn>
    );
  };

  const paramProps = (key: string) => ({
    value: draft[key],
    changed: !!current && String(draft[key]) !== String(current.params[key]),
    onChange: (v: string | number) => setParam(key, v),
  });
  const def = (key: string) => PARAMS.find((p) => p.key === key)!;

  return (
    <div className={`cl st${analysis ? " playing" : ""}`}>
      <MethodMenu active={4} title={t.menuTitle} comingSoon={t.comingSoon} />

      <div className="cl-work">
        <div className="cl-title">
          <span className="label">Method 4</span>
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
            {!analysis && (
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

            {analysis && !current && (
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
                  <h3 title={current.description}>{current.title}</h3>
                </div>
                {versions.length > 1 && (
                  <div className="cl-strip">
                    {versions.map((v) => (
                      <button
                        key={v.id}
                        className={`cl-thumb ver${v.id === currentId ? " on" : ""}`}
                        onClick={() => select(v)}
                        title={v.description}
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

          {objectColumn("A")}
        </div>

        {analysis && (
          <section className="cl-sliders">
            <div className="cl-desk st-desk">
              <ParamControl def={def("neutral")} {...paramProps("neutral")} />
              <ParamControl def={{ ...def("form"), label: m.scaleLabel }} {...paramProps("form")} />
              <span className="cl-desk-divider" />
              <div className="st-ceramic">
                <ParamControl def={def("ceramic")} {...paramProps("ceramic")} />
              </div>
            </div>
            <div className="cl-buttons">
              <button className="primary" disabled={!ready || pending} onClick={generate}>
                {t.generateButton}
              </button>
              {!ready && <small className="st-need">{m.needText}</small>}
              <button className={`link cl-reset${changed ? "" : " off"}`} onClick={() => current && setDraft({ ...current.params })}>
                Reset changes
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
