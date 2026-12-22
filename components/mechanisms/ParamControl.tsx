"use client";

import type { ParamDef } from "@/lib/mechanisms/types";

interface Props {
  def: ParamDef;
  value: string | number;
  changed: boolean;
  /** Stops for baseParts / donorFeatures. */
  list?: string[];
  onChange: (v: string | number) => void;
  /** Lay the choices out in a row, or the slider across, left = first stop. */
  horizontal?: boolean;
}

/**
 * One parameter. "list": a column of choices (one is picked).
 * "slider": a vertical slider with the stop names beside it, for things that are "more or less".
 * horizontal: choices in a row, and the slider across with the stop names under it.
 */
export default function ParamControl({ def, value, changed, list, onChange, horizontal }: Props) {
  let labels: string[];
  let index: number;
  if (def.kind === "count") {
    labels = Array.from({ length: def.max! - def.min! + 1 }, (_, i) => String(def.min! + i));
    index = Math.max(0, Math.min(labels.length - 1, Number(value) - def.min!));
  } else if (def.kind === "fixed") {
    labels = def.stops!.map((s) => s.label);
    index = Math.max(0, Math.min(labels.length - 1, Number(value) || 0));
  } else {
    labels = list?.length ? list : [String(value)];
    index = Math.max(0, labels.indexOf(String(value)));
  }
  const set = (i: number) => {
    if (def.kind === "count") onChange(def.min! + i);
    else if (def.kind === "fixed") onChange(i);
    else onChange(labels[i]);
  };

  if (def.control === "list") {
    return (
      <div className={`pc list${horizontal ? " h" : ""}${changed ? " changed" : ""}`} title={def.help}>
        <div className="pc-label">{def.label}</div>
        <div className="pc-choices" role="radiogroup" aria-label={def.label}>
          {labels.map((l, i) => (
            <button key={l + i} role="radio" aria-checked={i === index} className={i === index ? "on" : ""} onClick={() => set(i)} title={l}>
              {def.stops?.[i]?.icon && <i>{def.stops[i].icon}</i>}
              {l}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={`pc slider${horizontal ? " h" : ""}${changed ? " changed" : ""}`} title={def.help}>
      <div className="pc-label">{def.label}</div>
      <div className="pc-body">
        <input
          type="range"
          min={0}
          max={Math.max(0, labels.length - 1)}
          step={1}
          value={index}
          disabled={labels.length < 2}
          onChange={(e) => set(Number(e.target.value))}
          aria-label={def.label}
        />
        {/* Vertical: top = last stop, matching the slider. Horizontal: left = first stop. */}
        <div className="pc-stops">
          {labels
            .map((l, i) => ({ l, i }))
            [horizontal ? "slice" : "reverse"]()
            .map(({ l, i }) => (
              <button key={l + i} className={i === index ? "on" : ""} onClick={() => set(i)} title={l}>
                {l}
              </button>
            ))}
        </div>
      </div>
    </div>
  );
}
