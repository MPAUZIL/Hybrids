"use client";

import { useEffect, useRef, useState } from "react";
import { DEFAULT_SETTINGS, fill, type Settings } from "@/lib/settings-defaults";
import { ID, MAX_OWN, MAX_OWN_LENGTH, MAX_ROUNDS, SLIDER_STEPS, describeChange, type Design, type Dial } from "@/lib/mechanisms/side-by-side";
import type { MechObject, Side, Version } from "@/lib/mechanisms/types";
import { MethodMenu, ObjectColumn, loadPair } from "./Shell";

type Texts = Settings["mechanisms"];
type OwnTexts = Omit<
  Settings["sideBySide"],
  "model" | "effort" | "inspiration" | "rules" | "planSystem" | "ownSystem" | "dialsSystem" | "updateSystem" | "imagePrompt" | "previousText" | "checkSystem" | "fixText" | "openSystem" | "openPrompt" | "compareSystem"
>;

/** One object on the screen: an alternative, one the pair asked for, or the result of a round. */
interface Made {
  id: string;
  origin: "alternative" | "own" | "round";
  /** Counted within its origin, from 1. */
  n: number;
  design: Design;
  image?: string;
  error?: string;
  /** own: what the pair wrote. */
  use?: string;
  /** round: the object it was made from, and what was changed. */
  from?: string;
  changes?: string[];
  /** How many times the pair had it drawn again. */
  redrawn?: number;
}

/** The controls over one object: Claude's five, and where the pair moved them. */
interface Desk {
  dials?: Dial[];
  values: number[];
  error?: string;
}

async function post<T>(what: string, body: unknown): Promise<T> {
  const r = await fetch(what.startsWith("/") ? what : `/api/mechanisms/${ID}/${what}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({ error: `Server error (${r.status})` }));
  if (!r.ok) throw new Error(j.error || `Server error (${r.status})`);
  return j as T;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

function Spinner({ text }: { text?: string }) {
  return (
    <div className="loading">
      <div className="spinner" />
      {text && <div>{text}</div>}
    </div>
  );
}

/**
 * Method 7 (Side by Side) on one shared screen: three ways to join the two objects (and up to three
 * the pair asks for), then the chosen object with five controls over its use and three rounds to
 * change it. A round or an own use is counted only when its object was made.
 */
export default function SideBySide() {
  const [t, setT] = useState<Texts>(DEFAULT_SETTINGS.mechanisms);
  const [m, setM] = useState<OwnTexts>(DEFAULT_SETTINGS.sideBySide);
  const [obj, setObj] = useState<Record<Side, MechObject> | null>(null);
  const [made, setMade] = useState<Made[]>([]);
  /** The object shown large ("" = all the alternatives). */
  const [currentId, setCurrentId] = useState("");
  const [desks, setDesks] = useState<Record<string, Desk>>({});
  const [use, setUse] = useState("");
  const [planning, setPlanning] = useState(false);
  const [makingOwn, setMakingOwn] = useState(false);
  /** The object on the screen is being changed (a round) or drawn again; the controls wait. */
  const [working, setWorking] = useState<"" | "update" | "redraw">("");
  const updating = working !== "";
  const [error, setError] = useState("");
  /** The name while the pair writes it (null = not approving). */
  const [naming, setNaming] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  /** Objects whose controls were asked for, so they are asked for once. */
  const asked = useRef(new Set<string>());

  useEffect(() => {
    fetch("/api/settings?scope=mechanisms")
      .then((r) => r.json())
      .then((j) => {
        if (j.mechanisms) setT(j.mechanisms);
        if (j.sideBySide) setM(j.sideBySide);
      })
      .catch(() => {});
    loadPair()
      .then(setObj)
      .catch((e) => setError(message(e)));
  }, []);

  const ids = obj && { A: obj.A.id, B: obj.B.id };
  const current = made.find((x) => x.id === currentId);
  const firsts = made.filter((x) => x.origin !== "round");
  const own = made.filter((x) => x.origin === "own");
  const rounds = made.filter((x) => x.origin === "round");
  const roundsLeft = MAX_ROUNDS - rounds.length;
  const desk = current && desks[current.id];
  const changes = desk?.dials ? desk.dials.flatMap((d, i) => (desk.values[i] === d.value ? [] : [describeChange(d, desk.values[i])])) : [];

  const change = (id: string, to: Partial<Made>) => setMade((x) => x.map((o) => (o.id === id ? { ...o, ...to } : o)));

  const label = (o: Made) => {
    if (o.origin === "own") return m.ownLabel;
    if (o.origin === "round") return fill(m.roundText, { n: o.n, max: MAX_ROUNDS });
    if (o.n === 3 || !obj) return m.newLabel;
    const [a, b] = o.n === 1 ? [obj.A, obj.B] : [obj.B, obj.A];
    return fill(m.extendLabel, { name: a.name, other: b.name });
  };

  const draw = async (o: Made) => {
    change(o.id, { error: undefined });
    try {
      change(o.id, await post<{ image: string }>("draw", { ids, design: o.design }));
    } catch (e) {
      change(o.id, { error: message(e) });
    }
  };

  const start = async () => {
    if (!ids) return;
    setError("");
    setPlanning(true);
    try {
      const { alternatives } = await post<{ alternatives: Design[] }>("plan", { ids });
      const list = alternatives.map((design, i): Made => ({ id: `alternative_${i + 1}`, origin: "alternative", n: i + 1, design }));
      setMade(list);
      list.forEach(draw);
    } catch (e) {
      setError(message(e));
    }
    setPlanning(false);
  };

  const makeOwn = async () => {
    const wish = use.trim();
    if (!wish || makingOwn || own.length >= MAX_OWN) return;
    setError("");
    setMakingOwn(true);
    try {
      const { design } = await post<{ design: Design }>("own", { ids, use: wish });
      const { image } = await post<{ image: string }>("draw", { ids, design });
      const n = own.length + 1;
      setMade((x) => [...x, { id: `own_${n}`, origin: "own", n, design, image, use: wish }]);
      setUse("");
    } catch (e) {
      setError(message(e));
    }
    setMakingOwn(false);
  };

  const prepareDesk = async (o: Made) => {
    if (asked.current.has(o.id)) return;
    asked.current.add(o.id);
    setDesks((x) => ({ ...x, [o.id]: { values: [] } }));
    try {
      const { dials } = await post<{ dials: Dial[] }>("dials", { ids, design: o.design, image: o.image });
      setDesks((x) => ({ ...x, [o.id]: { dials, values: dials.map((d) => d.value) } }));
    } catch (e) {
      asked.current.delete(o.id);
      setDesks((x) => ({ ...x, [o.id]: { values: [], error: message(e) } }));
    }
  };

  const open = (o: Made, left = roundsLeft) => {
    setCurrentId(o.id);
    setNaming(null);
    setSaved(false);
    if (left > 0) prepareDesk(o);
  };

  const setDial = (i: number, v: number) =>
    setDesks((x) => {
      const d = x[currentId];
      return d ? { ...x, [currentId]: { ...d, values: d.values.map((old, k) => (k === i ? v : old)) } } : x;
    });

  const update = async () => {
    if (!current?.image || !changes.length || updating || roundsLeft < 1) return;
    setError("");
    setSaved(false);
    setWorking("update");
    try {
      const { design } = await post<{ design: Design }>("update", { ids, design: current.design, image: current.image, changes });
      const { image } = await post<{ image: string }>("draw", { ids, design, previous: current.image, changes });
      const n = rounds.length + 1;
      const next: Made = { id: `round_${n}`, origin: "round", n, design, image, from: current.id, changes };
      setMade((x) => [...x, next]);
      open(next, MAX_ROUNDS - n);
    } catch (e) {
      // Not counted: the controls stay as the pair set them, to try again.
      setError(message(e));
    }
    setWorking("");
  };

  /** The same design drawn again, when the picture did not come out well. Not a round. */
  const redraw = async () => {
    if (!current?.image || updating) return;
    setError("");
    setSaved(false);
    setWorking("redraw");
    try {
      const from = made.find((o) => o.id === current.from);
      const { image } = await post<{ image: string }>("draw", { ids, design: current.design, ...(from && { previous: from.image, changes: current.changes }) });
      change(current.id, { image, redrawn: (current.redrawn || 0) + 1 });
    } catch (e) {
      setError(message(e));
    }
    setWorking("");
  };

  const save = async () => {
    if (!current?.image || naming === null || saving) return;
    const name = naming.trim() || current.design.title;
    setError("");
    setSaving(true);
    try {
      await post("/api/mechanisms/save", {
        mechanism: ID,
        ids,
        name,
        chosenId: current.id,
        analysis: {
          ownUses: own.map((o) => o.use),
          rounds: rounds.map(({ n, from, changes: c }) => ({ round: n, from, changes: c })),
          namedBy: naming.trim() ? "participants" : "Claude",
        },
        versions: made.map(
          (o): Version => ({
            id: o.id,
            label: o.id,
            title: o.design.title,
            description: o.design.explanation,
            idea: o.design.idea,
            image: o.image,
            params: {
              origin: o.origin,
              joint: o.design.joint,
              added: o.design.added.join(", "),
              ...(o.use && { use: o.use }),
              ...(o.from && { from: o.from }),
              ...(o.changes && { changes: o.changes.join(" ") }),
              ...(o.redrawn && { redrawn: o.redrawn }),
            },
          }),
        ),
      });
      setNaming(null);
      setSaved(true);
    } catch (e) {
      setError(message(e));
    }
    setSaving(false);
  };

  const words = (o: Made) => (
    <>
      <small className="sbs-label">{label(o)}</small>
      <b>{o.design.title}</b>
      <span className="sbs-for">{o.design.explanation}</span>
      {o.design.added.length > 0 && (
        <small className="sbs-added">
          {m.addedLabel} {o.design.added.join(", ")}
        </small>
      )}
    </>
  );

  const card = (o: Made) => (
    <article key={o.id} className="sbs-card">
      <button disabled={!o.image} onClick={() => open(o)} title={o.design.explanation}>
        <div className="mx-img">{o.image ? <img src={o.image} alt={o.design.title} /> : !o.error && <Spinner text={m.loadingImage} />}</div>
        <div className="sbs-words">{words(o)}</div>
      </button>
      {o.error && (
        <div className="mx-img-error sbs-error">
          {o.error}
          <button className="ghost" onClick={() => draw(o)}>
            Try again
          </button>
        </div>
      )}
    </article>
  );

  const ownCard = (
    <form
      className="sbs-card sbs-own"
      onSubmit={(e) => {
        e.preventDefault();
        makeOwn();
      }}
    >
      <small className="sbs-label">
        {m.ownLabel} · {fill(m.ownCount, { n: own.length, max: MAX_OWN })}
      </small>
      {makingOwn ? (
        <Spinner text={m.loadingImage} />
      ) : (
        <>
          <textarea
            value={use}
            onChange={(e) => setUse(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.shiftKey) return;
              e.preventDefault();
              makeOwn();
            }}
            placeholder={m.ownPlaceholder}
            aria-label={m.ownPlaceholder}
            maxLength={MAX_OWN_LENGTH}
          />
          <button className="primary" type="submit" disabled={!use.trim()}>
            {m.ownButton}
          </button>
        </>
      )}
    </form>
  );

  const dial = (d: Dial, i: number) => {
    const v = desk!.values[i];
    const cls = v === d.value ? "" : " changed";
    if (d.kind === "choice")
      return (
        <div key={i} className={`pc list${cls}`}>
          <div className="pc-label">{d.label}</div>
          <div className="pc-choices" role="radiogroup" aria-label={d.label}>
            {d.options.map((o, k) => (
              <button key={k} role="radio" aria-checked={k === v} className={k === v ? "on" : ""} disabled={updating} onClick={() => setDial(i, k)} title={o}>
                {o}
              </button>
            ))}
          </div>
        </div>
      );
    return (
      <div key={i} className={`sbs-slider${cls}`}>
        <div className="pc-label">{d.label}</div>
        <input
          type="range"
          min={0}
          max={SLIDER_STEPS - 1}
          step={1}
          value={v}
          disabled={updating}
          onChange={(e) => setDial(i, Number(e.target.value))}
          aria-label={`${d.label}: ${d.options[0]} to ${d.options[1]}`}
        />
        <div className="sbs-ends">
          <span>{d.options[0]}</span>
          <span>{d.options[1]}</span>
        </div>
      </div>
    );
  };

  const round = Math.min(rounds.length + 1, MAX_ROUNDS);

  return (
    <div className="cl sbs">
      <MethodMenu active={7} title={t.menuTitle} comingSoon={t.comingSoon} />

      <div className="cl-work">
        <div className="cl-title">
          <span className="label">Method 7</span>
          <h2>{m.name}</h2>
          <p title={m.principle}>{m.principle}</p>
        </div>

        {error && (
          <div className="error cl-error" onClick={() => setError("")}>
            {error}
          </div>
        )}

        <div className="cl-grid">
          <ObjectColumn side="B" object={obj?.B} />

          <section className="cl-center">
            {!made.length && (
              <div className="cl-empty">
                {planning ? (
                  <Spinner text={m.loadingText} />
                ) : (
                  <button className="primary" disabled={!obj || obj.A.id === obj.B.id} onClick={start}>
                    {m.instruction}
                  </button>
                )}
              </div>
            )}

            {made.length > 0 && !current && (
              <>
                <p className="cl-hint">{m.chooseText}</p>
                <div className={`sbs-cards${firsts.length > 3 ? " many" : ""}`}>
                  {firsts.map(card)}
                  {(own.length < MAX_OWN || makingOwn) && ownCard}
                </div>
              </>
            )}

            {current && (
              <>
                <div className="sbs-current">
                  <div className={`mx-img${updating ? " busy" : ""}`}>
                    <img src={current.image} alt={current.design.title} />
                    {updating && <Spinner text={working === "redraw" ? m.loadingImage : m.updatingText} />}
                  </div>
                  <div className="sbs-words">
                    {words(current)}
                    <button className="ghost sbs-redraw" disabled={updating || naming !== null} onClick={redraw}>
                      {m.redrawButton}
                    </button>
                  </div>
                </div>
                <div className="cl-strip">
                  <button className="ghost sbs-all" disabled={updating} onClick={() => setCurrentId("")}>
                    {m.allButton}
                  </button>
                  {made
                    .filter((o) => o.image)
                    .map((o) => (
                      <button key={o.id} className={`cl-thumb ver${o.id === currentId ? " on" : ""}`} disabled={updating} onClick={() => open(o)} title={`${label(o)}: ${o.design.title}`}>
                        <img src={o.image} alt={o.design.title} />
                        <span>{o.origin === "alternative" ? o.n : o.origin === "own" ? `yours ${o.n}` : `round ${o.n}`}</span>
                      </button>
                    ))}
                </div>
              </>
            )}
          </section>

          <ObjectColumn side="A" object={obj?.A} />
        </div>

        {current && (
          <section className="cl-sliders">
            {roundsLeft < 1 ? (
              <div className="sbs-note">{m.roundsDoneText}</div>
            ) : desk?.dials ? (
              <div className="sbs-desk">
                <div className="sbs-sliders">{desk.dials.map((d, i) => d.kind === "slider" && dial(d, i))}</div>
                {desk.dials.map((d, i) => d.kind === "choice" && dial(d, i))}
              </div>
            ) : desk?.error ? (
              <div className="sbs-note">
                {desk.error}
                <button className="ghost" onClick={() => prepareDesk(current)}>
                  Try again
                </button>
              </div>
            ) : (
              <Spinner text={m.dialsLoading} />
            )}

            <div className="cl-buttons">
              {naming === null ? (
                <>
                  <div className="sbs-round">
                    {fill(m.roundText, { n: round, max: MAX_ROUNDS })}
                    <span aria-hidden>
                      {Array.from({ length: MAX_ROUNDS }, (_, i) => (
                        <i key={i} className={i < rounds.length ? "done" : i === rounds.length ? "now" : ""} />
                      ))}
                    </span>
                  </div>
                  <button className="primary" disabled={!changes.length || updating || roundsLeft < 1} onClick={update}>
                    {m.updateButton}
                  </button>
                  <button
                    className={`link cl-reset${changes.length && !updating && roundsLeft > 0 ? "" : " off"}`}
                    onClick={() => desk?.dials && setDesks((x) => ({ ...x, [current.id]: { ...desk, values: desk.dials!.map((d) => d.value) } }))}
                  >
                    Reset changes
                  </button>
                  {roundsLeft > 0 && !saved && <small className="sbs-finish">{m.approveHint}</small>}
                  <button className="ghost" disabled={updating} onClick={() => { setSaved(false); setNaming(""); }}>
                    {m.approveButton}
                  </button>
                  {saved && <small className="cl-saved">{t.savedText}</small>}
                </>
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
                  <small>{fill(m.nameHint, { name: current.design.title })}</small>
                  <div className="row">
                    <button className="primary" type="submit" disabled={saving}>
                      {t.saveConfirmButton}
                    </button>
                    <button className="link" type="button" onClick={() => setNaming(null)}>
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
