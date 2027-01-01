"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import type { MechObject, Side } from "@/lib/mechanisms/types";
import type { ScreenState } from "@/lib/phase-b/screen";
import type { B3View } from "@/lib/phase-b/types";
import Clash from "../mechanisms/Clash";
import Grid from "../mechanisms/Grid";
import Negotiation from "../mechanisms/Negotiation";
import PlusMinus from "../mechanisms/PlusMinus";
import SelfOrganization from "../mechanisms/SelfOrganization";
import { Session, type MechanismSession } from "../mechanisms/session";
import SideBySide from "../mechanisms/SideBySide";
import Split from "../mechanisms/Split";
import SymbolicTransfer from "../mechanisms/SymbolicTransfer";
import Header from "./Header";

const SCREENS: Record<string, ComponentType> = {
  clash: Clash,
  "self-organization": SelfOrganization,
  split: Split,
  "symbolic-transfer": SymbolicTransfer,
  negotiation: Negotiation,
  "plus-and-minus": PlusMinus,
  "side-by-side": SideBySide,
  grid: Grid,
};

interface Props {
  project: number;
  b3: B3View;
  t: ScreenState["t"];
  onState: (s: ScreenState) => void;
  reload: () => void;
}

/** Step B3: the menu of mechanisms with the objects made so far, or one mechanism at work. Always opens on the menu. */
export default function Mechanisms({ project, b3, t, onState, reload }: Props) {
  const [pair, setPair] = useState<Record<Side, MechObject> | null>(null);
  /** The mechanism the pair works in ("" = the menu). */
  const [working, setWorking] = useState("");
  /** The product shown large (0 = none). */
  const [shown, setShown] = useState(0);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** Set at once, so the second click of a double click is ignored. */
  const sent = useRef(false);

  const post = useCallback(
    async <R,>(body: Record<string, unknown>): Promise<R> => {
      const r = await fetch("/api/phase-b/mechanisms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ project, ...body }) });
      const j = await r.json().catch(() => ({ error: `Server error (${r.status})` }));
      if (!r.ok) throw new Error(j.error || `Server error (${r.status})`);
      return j as R;
    },
    [project],
  );

  const prepare = useCallback(() => {
    setError("");
    post<{ objects: Record<Side, MechObject> }>({ action: "objects" })
      .then((j) => setPair(j.objects))
      .catch((e) => setError((e as Error).message));
  }, [post]);
  useEffect(prepare, [prepare]);

  const open = (id: string) => {
    setError("");
    setWorking(id);
    // Only a record for the research: the work goes on without it.
    post({ action: "open", mechanism: id }).catch(() => {});
  };

  const choose = async () => {
    if (sent.current) return;
    sent.current = true;
    setBusy(true);
    setError("");
    try {
      onState(await post<ScreenState>({ action: "choose", id: shown }));
    } catch (e) {
      setError((e as Error).message);
      reload();
    } finally {
      sent.current = false;
      setBusy(false);
    }
  };

  const session = useMemo<MechanismSession | null>(
    () =>
      pair && {
        project,
        pair,
        t,
        onSaved: (s) => {
          onState(s);
          setWorking("");
        },
        onLeave: () => {
          setWorking("");
          post({ action: "leave", mechanism: working }).catch(() => {});
        },
      },
    [project, pair, t, onState, post, working],
  );

  // The newest object is at the end of the row: make sure it is seen.
  const bank = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (bank.current) bank.current.scrollLeft = bank.current.scrollWidth;
  }, [b3.products.length, working]);

  const Screen = SCREENS[working];
  if (Screen && session)
    return (
      <Session.Provider value={session}>
        <Screen />
      </Session.Provider>
    );

  const product = b3.products.find((p) => p.id === shown);
  const close = () => {
    setShown(0);
    setAsking(false);
  };
  return (
    <main className="pb-screen mm">
      <Header project={project} />
      <div className="pb-step-head">
        <h2>{t.b3Title}</h2>
        <p>{t.b3Text}</p>
      </div>
      {error && !product ? (
        <div className="mm-status">
          <span className="error">{error}</span>
          {!pair && (
            <button className="ghost" onClick={prepare}>
              {t.b4Retry}
            </button>
          )}
        </div>
      ) : (
        !pair && (
          <div className="mm-status">
            <div className="spinner" />
            {t.b3Preparing}
          </div>
        )
      )}
      <section className="mm-cards">
        {b3.methods.map((x) => (
          <button key={x.id} className="mm-card" disabled={!pair} onClick={() => open(x.id)}>
            <h3>{x.name}</h3>
            <p>{x.principle}</p>
          </button>
        ))}
      </section>
      <section className="mm-bank">
        <div className="mm-bank-head">
          <h3>{t.b3Bank}</h3>
          <p>{b3.products.length ? t.b3BankText : t.b3BankEmpty}</p>
        </div>
        {b3.products.length > 0 && (
          <div className="mm-products" ref={bank}>
            {b3.products.map((p) => (
              <button key={p.id} className="mm-product" onClick={() => setShown(p.id)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" />
                <b dir="auto">{p.name}</b>
                <small>{p.method}</small>
              </button>
            ))}
          </div>
        )}
      </section>

      {product && (
        <div className="mm-over" onClick={busy ? undefined : close}>
          <div className="mm-large" role="dialog" aria-modal="true" aria-label={product.name} onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={product.url} alt={product.name} />
            <div className="mm-words">
              <small>{product.method}</small>
              <h2 dir="auto">{product.name}</h2>
              {product.description && <p>{product.description}</p>}
              {error && <span className="error">{error}</span>}
              {asking ? (
                <>
                  <p className="mm-question">{t.b3Confirm}</p>
                  <div className="row">
                    <button className="primary" onClick={choose} disabled={busy}>
                      {busy ? "…" : t.yesButton}
                    </button>
                    <button className="ghost" onClick={() => setAsking(false)} disabled={busy}>
                      {t.notYetButton}
                    </button>
                  </div>
                </>
              ) : (
                <div className="row">
                  <button className="primary" onClick={() => setAsking(true)}>
                    {t.b3Choose}
                  </button>
                  <button className="ghost" onClick={close}>
                    {t.b3Close}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
