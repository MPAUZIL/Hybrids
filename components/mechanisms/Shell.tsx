"use client";

import { useContext, useState, type ReactNode } from "react";
import { METHODS } from "@/lib/mechanisms/list";
import type { MechObject, Side } from "@/lib/mechanisms/types";
import { Session, type MechanismSession } from "./session";

/**
 * The left column: at /mechanisms the menu of all methods; in step B3 the way back to the menu screen.
 * `made`: there is work that would be lost, so leaving asks first.
 */
export function MethodMenu({ active, title, made }: { active: number; title: string; made: boolean }) {
  const session = useContext(Session);
  const [asking, setAsking] = useState(false);
  return (
    <aside className="cl-menu">
      <h1>
        Mediating <span>Hybrids</span>
      </h1>
      {session ? (
        asking ? (
          <div className="cl-leave">
            <p>{session.t.b3LeaveQuestion}</p>
            <button className="primary" onClick={() => setAsking(false)}>
              {session.t.b3Stay}
            </button>
            <button className="ghost" onClick={session.onLeave}>
              {session.t.b3Leave}
            </button>
          </div>
        ) : (
          <button className="ghost" onClick={() => (made ? setAsking(true) : session.onLeave())}>
            ← {session.t.b3Back}
          </button>
        )
      ) : (
        <>
          <div className="label">{title}</div>
          <nav>
            {METHODS.map((x) => (
              <a key={x.n} href={x.href} className={x.n === active ? "on" : ""}>
                <small>Method {x.n}</small>
                {x.name}
              </a>
            ))}
          </nav>
        </>
      )}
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

/** The pair's own objects in step B3; at /mechanisms the fixed ones: ?a=…&b=… picks them, otherwise the first two. */
export async function loadPair(session: MechanismSession | null): Promise<Record<Side, MechObject> | null> {
  if (session) return session.pair;
  const j = await fetch("/api/mechanisms/objects").then((r) => r.json());
  const list: MechObject[] = j.objects || [];
  const q = new URLSearchParams(window.location.search);
  const pick = (k: string, fallback: number) => list.find((o) => o.id === q.get(k)) || list[fallback];
  const A = pick("a", 0), B = pick("b", 1);
  return A && B ? { A, B } : null;
}
