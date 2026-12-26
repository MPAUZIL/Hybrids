"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/settings-defaults";
import { FIRST_FORM, FIRST_USEFUL, FORMS, GROW, ID, MAX_SCALE, MAX_SHEETS, MAX_USE, MIN_SCALE, TURN } from "@/lib/mechanisms/plus-and-minus";
import type { FlatPart, MechObject, Side, Version } from "@/lib/mechanisms/types";
import { MethodMenu, ObjectColumn, loadPair } from "./Shell";
import { boxOf, contains, corners, drawPile, moveTo, nextLayer, toSheet, type Placed, type Sheet } from "./sheets";

type Texts = Settings["mechanisms"];
type PmTexts = Omit<
  Settings["plusMinus"],
  "model" | "effort" | "partsSystem" | "partPrompt" | "objectPrompt"
  | "usesSystem" | "useText" | "formSculptural" | "formLeaningSculptural" | "formBetween" | "formLeaningFunctional" | "formFunctional"
>;

/** The object Gemini made (or is making) from the pile. */
interface Result {
  /** The pile as it was, as one picture and as a list from the bottom to the top. */
  arrangement: string;
  pile: Placed[];
  form: number;
  /** What the pair decided it is for; "" when they left it to Gemini, none when they were not asked. */
  use?: string;
  /** The object that was on screen when the scale moved (shown faintly meanwhile). */
  previous?: string;
  image?: string;
  error?: string;
  /** Set once kept: the id of its version. */
  keptId?: string;
}

/** A drag in progress. The offset is from the pointer to the sheet's centre. */
interface Drag {
  /** The copy in the pile; none when it is a sheet from the side (a new copy). */
  id?: string;
  key: string;
  mode: "move" | "turn" | "size";
  /** The copy when turning or resizing started. */
  from?: Placed;
  px: number;
  py: number;
  dx: number;
  dy: number;
  moved: boolean;
}

/** "What is it for?", asked over the object before a functional one is made. */
interface Asking {
  form: number;
  /** Claude's ideas; none while they are on their way. */
  uses?: string[];
}

/** Each side's tray is this share of the table's width; the pile is between them. */
const TRAY = 0.24;
const TILT = [-7, 5, -4, 8, -6];

async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({ error: `Server error (${r.status})` }));
  if (!r.ok) throw new Error(j.error || `Server error (${r.status})`);
  return j as T;
}

/**
 * Method 6 on the shared screen: the parts of both objects lie on see-through sheets, one group on
 * each side, with the complete object among them. Dragging a sheet into the shared pile adds a copy
 * of it, so each can be used many times. The pair turns, resizes and reorders the copies, or drags
 * them out; Gemini turns the pile into one object, and they can go on and make more.
 */
export default function PlusMinus() {
  const [t, setT] = useState<Texts>(DEFAULT_SETTINGS.mechanisms);
  const [tx, setTx] = useState<PmTexts>(DEFAULT_SETTINGS.plusMinus);
  const [obj, setObj] = useState<Record<Side, MechObject> | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sheets, setSheets] = useState<Sheet[]>([]);
  /** From the bottom to the top. */
  const [pile, setPile] = useState<Placed[]>([]);
  /** The chosen copy in the pile (its id), or a sheet at the side (its key). */
  const [selected, setSelected] = useState<string | null>(null);
  /** The pile that was just cleared, so it can be brought back. */
  const [cleared, setCleared] = useState<Placed[] | null>(null);
  /** The copy being dragged, where it is now (its place in the pile changes when it is dropped). */
  const [held, setHeld] = useState<Placed | null>(null);
  const drag = useRef<Drag | null>(null);
  /** Where the handles sit while one of them is being dragged, so they don't jump to another side. */
  const [grip, setGrip] = useState<{ corner: number; below: boolean } | null>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const [table, setTable] = useState({ w: 0, h: 0 });
  const [result, setResult] = useState<Result | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [ownUse, setOwnUse] = useState("");
  /** Claude's ideas for each pile (by its picture), so they are asked for once. */
  const ideas = useRef(new Map<string, string[]>());
  const [kept, setKept] = useState<Version[]>([]);
  const [naming, setNaming] = useState<string | null>(null);
  const [saved, setSaved] = useState("");
  /** Kept objects remember their pile and use, so the scale and "Again" work on them too. */
  const piles = useRef(new Map<string, { pile: Placed[]; use?: string }>());
  const count = useRef(0);
  const newId = () => `copy-${++count.current}`;
  /** Counts requests, so an answer that comes after "Back" or a newer request is ignored. */
  const ask = useRef(0);

  useEffect(() => {
    fetch("/api/settings?scope=mechanisms")
      .then((r) => r.json())
      .then((j) => {
        if (j.mechanisms) setT(j.mechanisms);
        if (j.plusMinus) setTx((x) => ({ ...x, ...j.plusMinus }));
      })
      .catch(() => {});
    loadPair().then(setObj).catch((e) => setError(String(e)));
  }, []);

  const ready = sheets.length > 0;
  useEffect(() => {
    const el = tableRef.current;
    if (!ready || !el) return;
    const ro = new ResizeObserver(() => setTable({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready]);

  const start = async () => {
    if (!obj) return;
    setLoading(true);
    setError("");
    try {
      const lists = await Promise.all(
        (["B", "A"] as const).map(async (side) => {
          const { parts } = await post<{ parts: FlatPart[] }>(`/api/mechanisms/${ID}/parts`, { id: obj[side].id });
          const whole = { name: obj[side].name, look: "", size: 1, url: obj[side].url, whole: true };
          return Promise.all([whole, ...parts].map((p, i) => toSheet(p, side, i)));
        }),
      );
      setSheets(lists.flat());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const H = table.h || 1;
  const opacity = Math.max(20, Math.min(100, Number(tx.opacity) || 70)) / 100;
  const sheetOf = (key: string) => sheets.find((s) => s.key === key)!;
  /** The chosen copy's layer, −1 when none is chosen (or a sheet at the side is). */
  const at = pile.findIndex((p) => p.id === selected);

  /** Where a sheet lies on its own side, a little smaller so that the group fits there. */
  const home = (s: Sheet): Placed => {
    const group = sheets.filter((x) => x.side === s.side);
    const i = group.indexOf(s), W = table.w / H, tray = W * TRAY;
    const fx = i % 2 ? 0.62 : 0.38;
    return {
      id: s.key,
      key: s.key,
      x: (s.side === "B" ? -W / 2 : W / 2 - tray) + tray * fx,
      y: -0.5 + 0.26 + (group.length > 1 ? (i * 0.6) / (group.length - 1) : 0.25),
      rot: TILT[i % TILT.length] * (s.side === "A" ? -1 : 1),
      scale: Math.min(1, (tray * 0.72) / s.w, 0.25 / s.h),
    };
  };

  // The pointer, measured like the places in the pile.
  const point = (e: PointerEvent) => {
    const r = tableRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left - r.width / 2) / H, y: (e.clientY - r.top - r.height / 2) / H };
  };
  /** The sheets under a point, the top one first: ids of copies in the pile, keys of sheets at the side. */
  const under = (x: number, y: number): string[] => [
    ...[...pile].reverse().filter((p) => contains(boxOf(p, sheets), x, y)).map((p) => p.id),
    ...[...sheets].reverse().filter((s) => contains(boxOf(home(s), sheets), x, y)).map((s) => s.key),
  ];

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || result) return;
    const p = point(e);
    const hits = under(p.x, p.y);
    if (!hits.length) return setSelected(null);
    // The chosen sheet can be dragged even when others cover it.
    const id = selected && hits.includes(selected) ? selected : hits[0];
    const placed = pile.find((q) => q.id === id);
    const h = placed ?? home(sheetOf(id));
    // A sheet from the side grows to its full size; the pointer stays on the same spot of it.
    const k = placed ? 1 : h.scale;
    tableRef.current!.setPointerCapture(e.pointerId);
    drag.current = { id: placed?.id, key: h.key, mode: "move", px: p.x, py: p.y, dx: (h.x - p.x) / k, dy: (h.y - p.y) / k, moved: false };
  };
  /** The handles are on the side of the sheet nearest the middle, so they stay reachable at the table's edge. */
  const gripOf = (q: Placed) => {
    const far = corners(boxOf(q, sheets)).map(([x, y]) => Math.max(Math.abs(y) / 0.5, Math.abs(x) / ((table.w / H) * 0.5)));
    // Bottom right, unless another corner is needed.
    const corner = far[2] < 0.94 ? 2 : far.indexOf(Math.min(...far));
    const s = sheetOf(q.key), a = ((q.rot - 90) * Math.PI) / 180, reach = (s.h * q.scale) / 2 + 30 / H;
    return { corner, below: Math.abs(q.y + Math.sin(a) * reach) > 0.5 };
  };
  /** The turning handle and the resizing corner of the chosen copy. */
  const onHandle = (e: PointerEvent, q: Placed, mode: "turn" | "size") => {
    e.stopPropagation();
    if (e.button !== 0) return;
    const p = point(e);
    tableRef.current!.setPointerCapture(e.pointerId);
    drag.current = { id: q.id, key: q.key, mode, px: p.x, py: p.y, dx: 0, dy: 0, from: q, moved: true };
    setGrip(gripOf(q));
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const p = point(e);
    if (!d.moved && Math.hypot(p.x - d.px, p.y - d.py) * H < 5) return;
    if (d.mode !== "move") {
      const at = pile.find((q) => q.id === d.id);
      if (!at) return;
      if (d.mode === "size") {
        const from = Math.hypot(d.px - at.x, d.py - at.y) || 0.01;
        change(at.id, { scale: fit((d.from!.scale * Math.hypot(p.x - at.x, p.y - at.y)) / from) });
        return;
      }
      const angle = (x: number, y: number) => (Math.atan2(y - at.y, x - at.x) * 180) / Math.PI;
      let rot = d.from!.rot + angle(p.x, p.y) - angle(d.px, d.py);
      if (Math.abs(rot - Math.round(rot / 90) * 90) < 3) rot = Math.round(rot / 90) * 90; // snaps straight
      change(at.id, { rot });
      return;
    }
    if (!d.moved) {
      d.moved = true;
      setSelected(d.id ?? null);
    }
    setHeld(dragged(d, p));
  };
  /** Where the dragged copy is now. */
  const dragged = (d: Drag, p: { x: number; y: number }): Placed => {
    const from = pile.find((q) => q.id === d.id);
    return { id: from?.id ?? "new", key: d.key, x: p.x + d.dx, y: p.y + d.dy, rot: from?.rot ?? home(sheetOf(d.key)).rot, scale: from?.scale ?? 1 };
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    setGrip(null);
    if (!d || d.mode !== "move") return;
    if (!d.moved) {
      // Clicking again on the same spot chooses the sheet below.
      const p = point(e);
      const hits = under(p.x, p.y);
      setSelected(hits.length ? hits[(hits.indexOf(selected ?? "") + 1) % hits.length] : null);
      return;
    }
    drop(dragged(d, point(e)));
    setHeld(null);
  };
  const onCancel = () => {
    drag.current = null;
    setGrip(null);
    setHeld(null);
  };

  const full = pile.length >= MAX_SHEETS;
  const fit = (scale: number) => Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale));
  const change = (id: string | null, to: Partial<Placed>) => setPile((x) => x.map((q) => (q.id === id ? { ...q, ...to } : q)));

  /** Plus: dropped in the middle, a new copy lands on top. Minus: a copy dropped outside is gone. */
  const drop = (at: Placed) => {
    const half = (table.w / H) * (0.5 - TRAY);
    const inside = Math.abs(at.x) <= half && Math.abs(at.y) <= 0.5;
    if (pile.some((q) => q.id === at.id)) {
      if (inside) return change(at.id, at);
      setPile((x) => x.filter((q) => q.id !== at.id));
      setSelected(null);
    } else if (inside && !full) {
      const id = newId();
      setPile((x) => [...x, { ...at, id }]);
      setSelected(id);
      setCleared(null);
    }
  };

  const order = (index: number) => {
    if (selected && index >= 0) setPile((x) => moveTo(x, selected, index));
  };
  const turn = (deg: number) => at >= 0 && change(selected, { rot: pile[at].rot + deg });
  const grow = (by: number) => at >= 0 && change(selected, { scale: fit(pile[at].scale * by) });
  /** Another copy with the same size and turn, right above this one and a little to the side. */
  const duplicate = () => {
    if (at < 0 || full) return;
    const id = newId(), q = pile[at];
    setPile((x) => [...x.slice(0, at + 1), { ...q, id, x: q.x + 0.05, y: q.y + 0.05 }, ...x.slice(at + 1)]);
    setSelected(id);
  };
  const clear = () => {
    if (pile.length) setCleared(pile);
    setPile(pile.length ? [] : cleared ?? []);
    if (!pile.length) setCleared(null);
    setSelected(null);
  };
  const plusMinus = () => {
    if (!selected) return;
    if (at >= 0) {
      setPile((x) => x.filter((q) => q.id !== selected));
      setSelected(null);
    } else drop({ id: "new", key: selected, x: (pile.length % 5) * 0.05 - 0.1, y: (pile.length % 4) * 0.05 - 0.08, rot: 0, scale: 1 });
  };

  const chosen = selected ? sheets.find((s) => s.key === (pile[at]?.key ?? selected)) : undefined;
  const up = at < 0 ? -1 : nextLayer(pile, selected!, 1, sheets);
  const down = at < 0 ? -1 : nextLayer(pile, selected!, -1, sheets);

  const has = (side: Side) => pile.some((p) => sheetOf(p.key).side === side);
  const both = ready && has("A") && has("B");

  /** The sheets from top to bottom, for the server. */
  const layersOf = (x: Placed[]) => [...x].reverse().map((p) => ({ side: sheetOf(p.key).side, name: sheetOf(p.key).name, whole: !!sheetOf(p.key).whole, scale: p.scale }));

  /** A move on the scale: a functional object needs a use first, the others are made right away. */
  const moveTowards = async (r: Result, form: number) => {
    if (form < FIRST_USEFUL) return makeObject(r, form, r.image);
    setOwnUse("");
    const have = ideas.current.get(r.arrangement);
    setAsking({ form, uses: have });
    if (have || !obj) return;
    let uses: string[] = [];
    try {
      ({ uses } = await post<{ uses: string[] }>(`/api/mechanisms/${ID}/uses`, { ids: { A: obj.A.id, B: obj.B.id }, arrangement: r.arrangement, layers: layersOf(r.pile) }));
      ideas.current.set(r.arrangement, uses);
    } catch {
      // Without ideas they can still write a use or leave it to Gemini.
    }
    setAsking((a) => (a && !a.uses ? { ...a, uses } : a));
  };

  /**
   * Gemini makes one object from the pile as it is now (or, from, as it was for an object on
   * screen). previous: the object on screen, shown faintly while the scale moves.
   */
  const makeObject = async (from?: Result, form = FIRST_FORM, previous?: string, use?: string) => {
    if (!obj) return;
    setAsking(null);
    const used = from?.pile ?? pile;
    const r: Result = { arrangement: from?.arrangement ?? drawPile(used, sheets, opacity), pile: used, form, previous, use };
    const k = ++ask.current;
    setResult(r);
    try {
      const { image } = await post<{ image: string }>(`/api/mechanisms/${ID}/object`, {
        ids: { A: obj.A.id, B: obj.B.id },
        arrangement: r.arrangement,
        layers: layersOf(used),
        form,
        use,
      });
      if (k === ask.current) setResult({ ...r, image });
    } catch (e) {
      if (k === ask.current) setResult({ ...r, error: (e as Error).message });
    }
  };
  const back = () => {
    ask.current++;
    setAsking(null);
    setResult(null);
  };

  /** Keeps the object on show; returns its version and the list it is now in. */
  const keep = (): { v: Version; all: Version[] } | null => {
    if (!result?.image) return null;
    const have = kept.find((v) => v.id === result.keptId);
    if (have) return { v: have, all: kept };
    const n = kept.length + 1;
    const v: Version = {
      id: `o${n}-${Date.now()}`,
      label: `object_${n}`,
      title: `Object ${n}`,
      description: FORMS[result.form],
      params: {
        form: FORMS[result.form],
        ...(result.use !== undefined && { use: result.use || "left to Gemini" }),
        opacity: `${Math.round(opacity * 100)}%`,
        // Top to bottom, with each sheet's place from the middle (shares of the table's height), its size and its turn.
        layers: [...result.pile]
          .reverse()
          .map((p) => `${sheetOf(p.key).side}: ${sheetOf(p.key).name} (x ${p.x.toFixed(2)}, y ${p.y.toFixed(2)}, ${Math.round(p.scale * 100)}%, ${Math.round(((p.rot % 360) + 360) % 360)}°)`)
          .join("; "),
      },
      idea: "",
      image: result.image,
      source: result.arrangement,
    };
    piles.current.set(v.id, { pile: result.pile, use: result.use });
    const all = [...kept, v];
    setKept(all);
    setResult({ ...result, keptId: v.id });
    return { v, all };
  };
  const show = (v: Version) => {
    ask.current++;
    setAsking(null);
    setResult({
      arrangement: v.source || "",
      pile: piles.current.get(v.id)?.pile ?? [],
      use: piles.current.get(v.id)?.use,
      form: Math.max(0, FORMS.indexOf(v.description as (typeof FORMS)[number])),
      image: v.image,
      keptId: v.id,
    });
  };

  const save = async () => {
    if (naming === null || !obj) return;
    const k = keep() ?? (kept.length ? { v: kept[kept.length - 1], all: kept } : null);
    if (!k) return;
    setError("");
    try {
      const r = await post<{ saved: string }>("/api/mechanisms/save", {
        mechanism: ID,
        ids: { A: obj.A.id, B: obj.B.id },
        analysis: { parts: sheets.filter((s) => !s.whole).map(({ side, name, look, size }) => ({ side, name, look, size })) },
        versions: k.all,
        chosenId: k.v.id,
        name: naming.trim() || k.v.title,
      });
      setSaved(r.saved);
      setNaming(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const busy = !!result && !result.image && !result.error;
  const locked = !!result;
  const canSave = !!result?.image || (!busy && kept.length > 0);

  /** A copy in the pile (layer ≥ 0), a sheet at the side (−1), or a new copy on its way in (held). */
  const sheetEl = (placed: Placed, layer: number) => {
    const s = sheetOf(placed.key);
    const isHeld = held?.id === placed.id;
    const p = isHeld ? held! : placed;
    const isOn = selected === placed.id && !locked;
    return (
      <div
        key={placed.id}
        className={`pm-sheet ${s.side}${isOn ? " on" : ""}${isHeld ? " held" : ""}`}
        role="button"
        tabIndex={0}
        aria-pressed={isOn}
        aria-label={`${s.name}, ${layer >= 0 ? `layer ${layer + 1} of ${pile.length}` : "beside the pile"}`}
        title={s.name}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          if (!locked) setSelected(placed.id);
        }}
        style={{
          left: table.w / 2 + p.x * H,
          top: table.h / 2 + p.y * H,
          width: s.w * H * p.scale,
          height: s.h * H * p.scale,
          padding: s.margin * H * p.scale,
          transform: `translate(-50%,-50%) rotate(${p.rot}deg)`,
          // A sheet from the pile keeps its layer while it moves; a new one comes from above.
          zIndex: layer >= 0 ? 50 + layer : isHeld ? 200 : 1 + sheets.indexOf(s),
        }}
      >
        <img src={s.url} alt="" draggable={false} style={{ opacity }} />
      </div>
    );
  };

  /** The chosen copy's outline, turning handle and resizing corner, above everything so a covered sheet can be seen. */
  const outline = () => {
    if (!chosen || at < 0 || locked) return null;
    const p = held?.id === selected ? held! : pile[at];
    const g = grip ?? gripOf(p);
    return (
      <div
        className={`pm-outline ${chosen.side}`}
        style={{ left: table.w / 2 + p.x * H, top: table.h / 2 + p.y * H, width: chosen.w * H * p.scale, height: chosen.h * H * p.scale, transform: `translate(-50%,-50%) rotate(${p.rot}deg)` }}
      >
        <span className={`pm-turn${g.below ? " below" : ""}`} title="Turn" onPointerDown={(e) => onHandle(e, p, "turn")}>
          ↻
        </span>
        <span className={`pm-size c${g.corner}`} title="Resize" onPointerDown={(e) => onHandle(e, p, "size")} />
      </div>
    );
  };

  const askUse = (r: Result, a: Asking) => {
    const make = (use: string) => makeObject(r, a.form, r.image, use);
    const options = [...(r.use ? [r.use] : []), ...(a.uses ?? []).filter((u) => u !== r.use)];
    return (
      <div className="pm-ask" role="dialog" aria-label={tx.useQuestion}>
        <button className="pm-ask-close" onClick={() => setAsking(null)} aria-label="Close">
          ×
        </button>
        <h3>{tx.useQuestion}</h3>
        <div className="pm-uses">
          {options.map((u) => (
            <button key={u} className={u === r.use ? "on" : ""} onClick={() => make(u)}>
              {u}
            </button>
          ))}
          {!a.uses && (
            <span className="pm-uses-loading">
              <span className="spinner small" /> {tx.usesLoading}
            </span>
          )}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (ownUse.trim()) make(ownUse.trim());
          }}
        >
          <input value={ownUse} onChange={(e) => setOwnUse(e.target.value)} placeholder={tx.usePlaceholder} aria-label={tx.usePlaceholder} maxLength={MAX_USE} />
          <button className="primary" type="submit" disabled={!ownUse.trim()}>
            {tx.useOwnButton}
          </button>
          <button className="ghost" type="button" onClick={() => make("")}>
            {tx.surpriseButton}
          </button>
        </form>
      </div>
    );
  };

  const tray = (side: Side) => (
    <div className={`pm-tray ${side}`} style={{ width: `${TRAY * 100}%` }}>
      <small>Participant {side === "A" ? 1 : 2}</small>
      <b>{obj?.[side].name}</b>
    </div>
  );

  return (
    <div className="cl">
      <MethodMenu active={6} title={t.menuTitle} comingSoon={t.comingSoon} />

      <div className="cl-work">
        <div className="cl-title">
          <span className="label">Method 6</span>
          <h2>{tx.name}</h2>
          <p title={tx.principle}>{tx.principle}</p>
        </div>

        {error && (
          <div className="error cl-error" onClick={() => setError("")}>
            {error}
          </div>
        )}

        {!ready ? (
          <div className="cl-grid">
            <ObjectColumn side="B" object={obj?.B} />
            <section className="cl-center">
              <div className="cl-empty">
                {loading ? (
                  <div className="loading">
                    <div className="spinner" />
                    <div>{tx.loadingText}</div>
                  </div>
                ) : (
                  <button className="primary" disabled={!obj} onClick={start}>
                    {tx.instruction}
                  </button>
                )}
              </div>
            </section>
            <ObjectColumn side="A" object={obj?.A} />
          </div>
        ) : (
          <>
            <div className="pm-table" ref={tableRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}>
              {tray("B")}
              {tray("A")}
              <div className={`pm-zone${held ? " open" : ""}`} style={{ left: `${TRAY * 100}%`, right: `${TRAY * 100}%` }}>
                {!pile.length && <p>{tx.emptyText}</p>}
              </div>
              {table.h > 0 && sheets.map((s) => sheetEl(home(s), -1))}
              {pile.map(sheetEl)}
              {held?.id === "new" && sheetEl(held, -1)}
              {outline()}
              {!locked && pile.length > 0 && (!both || full || pile.length < 4) && <span className="so-hint pm-hint">{full ? tx.fullText : both ? tx.clickHint : tx.needText}</span>}
              {result && (
                <div className="so-result pm-result" style={{ left: `${TRAY * 100}%`, right: `${TRAY * 100}%` }} onPointerDown={(e) => e.stopPropagation()}>
                  <div className="so-result-img">
                    {result.image ? (
                      <img src={result.image} alt="The new object" />
                    ) : (
                      <>
                        <img className="faint" src={result.previous || result.arrangement} alt="" />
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
                    {result.image && (
                      <figure className="so-result-from" title="The layers it was made from">
                        <img src={result.arrangement} alt="" />
                      </figure>
                    )}
                    <span className="so-result-form">
                      {FORMS[result.form]}
                      {result.use && ` · ${result.use}`}
                    </span>
                    {asking && askUse(result, asking)}
                  </div>
                  {(result.image || result.previous) && (
                    <div className="so-scale" role="radiogroup" aria-label={tx.scaleLabel}>
                      <span className="pc-label">{tx.scaleLabel}</span>
                      <div>
                        {FORMS.map((f, i) => (
                          <button
                            key={f}
                            role="radio"
                            aria-checked={i === result.form}
                            className={i === result.form ? "on" : i === asking?.form ? "next" : ""}
                            // The same place again only makes sense to choose another use.
                            disabled={!result.image || i === asking?.form || (i === result.form && i < FIRST_USEFUL)}
                            onClick={() => moveTowards(result, i)}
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
                        {result.keptId ? "Kept ✓" : tx.keepButton}
                      </button>
                    )}
                    {!busy && (
                      <button className="ghost" onClick={() => makeObject(result, result.form, undefined, result.use)} title="Another object from the same layers, at the same place on the scale and with the same use">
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

            <section className="cl-sliders pm-panel">
              <div className="cl-desk pm-desk">
                <div className="pm-layers">
                  <div className="pm-layers-head">
                    <div className="pc-label">Layers, from top to bottom{pile.length ? ` (${pile.length})` : ""}</div>
                    {(pile.length > 0 || cleared) && (
                      <button className="link" onClick={clear} disabled={locked}>
                        {pile.length ? tx.clearButton : tx.restoreButton}
                      </button>
                    )}
                  </div>
                  <ol>
                    {[...pile].reverse().map((p) => {
                      const s = sheetOf(p.key);
                      return (
                        <li key={p.id}>
                          <button className={`${s.side}${selected === p.id ? " on" : ""}`} disabled={locked} onClick={() => setSelected(p.id)} title={s.name}>
                            <img src={s.url} alt="" />
                            <span>{s.name}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                </div>
                <div className="pm-tools">
                  <div className="pc-label">
                    {chosen ? chosen.name : "Click a sheet to choose it"}
                    {at >= 0 && ` · ${Math.round(pile[at].scale * 100)}%`}
                  </div>
                  <div className="pm-tool-row">
                    <button onClick={() => order(pile.length - 1)} disabled={locked || at < 0 || at === pile.length - 1}>
                      <i>⤒</i>To the top
                    </button>
                    <button onClick={() => order(up)} disabled={locked || up < 0} title="Above the next sheet that overlaps it">
                      <i>↑</i>One layer up
                    </button>
                    <button onClick={() => order(down)} disabled={locked || down < 0} title="Below the next sheet that overlaps it">
                      <i>↓</i>One layer down
                    </button>
                    <button onClick={() => order(0)} disabled={locked || at <= 0}>
                      <i>⤓</i>To the bottom
                    </button>
                    <button onClick={() => turn(-TURN)} disabled={locked || at < 0}>
                      <i>↺</i>Turn left
                    </button>
                    <button onClick={() => turn(TURN)} disabled={locked || at < 0}>
                      <i>↻</i>Turn right
                    </button>
                    <button onClick={() => grow(1 / GROW)} disabled={locked || at < 0 || pile[at].scale <= MIN_SCALE}>
                      <i>⤡</i>Smaller
                    </button>
                    <button onClick={() => grow(GROW)} disabled={locked || at < 0 || pile[at].scale >= MAX_SCALE}>
                      <i>⤢</i>Bigger
                    </button>
                    <button onClick={duplicate} disabled={locked || at < 0 || full}>
                      <i>⧉</i>Duplicate
                    </button>
                    <button onClick={plusMinus} disabled={locked || !chosen || (at < 0 && full)}>
                      <i>{at < 0 ? "+" : "−"}</i>
                      {at < 0 ? "Add to the pile" : "Take out"}
                    </button>
                  </div>
                </div>
              </div>
              <div className="cl-buttons">
                <button className="primary" onClick={() => makeObject()} disabled={!both || locked} title={both ? undefined : tx.needText}>
                  {tx.objectButton}
                </button>
                {naming === null ? (
                  <button
                    className="ghost"
                    disabled={!canSave}
                    onClick={() => setNaming(result?.image && !result.keptId ? `Object ${kept.length + 1}` : (kept.find((v) => v.id === result?.keptId) ?? kept[kept.length - 1]).title)}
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
          </>
        )}
      </div>
    </div>
  );
}
