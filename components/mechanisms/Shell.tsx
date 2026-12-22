"use client";

import type { ReactNode } from "react";
import { METHODS } from "@/lib/mechanisms/list";
import type { MechObject, Side } from "@/lib/mechanisms/types";

/** The left menu with all methods (the ones not built yet are greyed out). */
export function MethodMenu({ active, title, comingSoon }: { active: number; title: string; comingSoon: string }) {
  return (
    <aside className="cl-menu">
      <h1>
        Mediating <span>Hybrids</span>
      </h1>
      <div className="label">{title}</div>
      <nav>
        {METHODS.map((x) =>
          x.href ? (
            <a key={x.n} href={x.href} className={x.n === active ? "on" : ""}>
              <small>Method {x.n}</small>
              {x.name}
            </a>
          ) : (
            <span key={x.n} className="soon">
              <small>Method {x.n}</small>
              {comingSoon}
            </span>
          ),
        )}
      </nav>
    </aside>
  );
}

/** One participant's object (A on the right, B on the left). */
export function ObjectColumn(props: {
  side: Side;
  object?: MechObject;
  role?: string;
  highlighted?: boolean;
  /** When set, clicking the picture calls it. */
  onPick?: () => void;
  pickLabel?: string;
  children?: ReactNode;
}) {
  const { side, object, role, highlighted, onPick, pickLabel, children } = props;
  return (
    <section className={`cl-obj ${side}${highlighted ? " base" : ""}${onPick ? " pickable" : ""}`}>
      <div className="cl-obj-head">
        <small>Participant {side === "A" ? 1 : 2}</small>
        {role && <span className="cl-role">{role}</span>}
      </div>
      <button className="mx-cutout" disabled={!onPick} onClick={onPick} title={onPick ? pickLabel : undefined}>
        {object ? <img src={object.url} alt={object.name} /> : null}
        {onPick && pickLabel && <span className="cl-make-base">{pickLabel}</span>}
      </button>
      <div className="cl-obj-name">{object?.name}</div>
      {children}
    </section>
  );
}

/** Loads the prepared objects; ?a=…&b=… picks them, otherwise the first two. */
export async function loadPair(): Promise<Record<Side, MechObject> | null> {
  const j = await fetch("/api/mechanisms/objects").then((r) => r.json());
  const list: MechObject[] = j.objects || [];
  const q = new URLSearchParams(window.location.search);
  const pick = (k: string, fallback: number) => list.find((o) => o.id === q.get(k)) || list[fallback];
  const A = pick("a", 0), B = pick("b", 1);
  return A && B ? { A, B } : null;
}
