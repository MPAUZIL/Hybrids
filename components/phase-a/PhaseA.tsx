"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_SETTINGS, fill, type Settings } from "@/lib/settings-defaults";
import type { SessionView } from "@/lib/phase-a/types";
import { call } from "./api";
import { ChatInput, ChatLog } from "./Chat";
import FeaturesTable from "./FeaturesTable";
import ObjectPicker from "./ObjectPicker";

type T = Settings["phaseA"];

/** Steps 1–18 for one participant. All state lives on the server; this page only renders it and sends actions. */
export default function PhaseA({ project, p }: { project: number; p: 1 | 2 }) {
  const [t, setT] = useState<T>(DEFAULT_SETTINGS.phaseA);
  const [view, setView] = useState<SessionView | null>(null);
  const [error, setError] = useState("");
  const [fatal, setFatal] = useState("");
  const [declined, setDeclined] = useState(false);

  const load = useCallback(async () => {
    try {
      setView(await call(`/api/phase-a/session?project=${project}&p=${p}`));
    } catch (e) {
      setFatal((e as Error).message);
    }
  }, [project, p]);

  useEffect(() => {
    fetch("/api/settings?scope=phaseA").then((r) => r.json()).then((j) => j.phaseA && setT(j.phaseA)).catch(() => {});
    load();
  }, [load]);

  const act = async (body: Record<string, unknown>) => {
    setError("");
    try {
      setView(await call("/api/phase-a/session", { project, p, ...body }));
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };

  if (fatal) {
    return (
      <main className="pa-landing">
        <div className="error">{fatal}</div>
      </main>
    );
  }
  if (!view) {
    return (
      <main className="pa-landing">
        <div className="spinner" />
      </main>
    );
  }

  const me = view.participant;
  const chat = me.chat;

  return (
    <div className="pa" data-stage={me.stage}>
      <header className="pa-head">
        <h1>
          Mediating <span>Hybrids</span>
        </h1>
        <small>
          Project {project} · Participant {p}
        </small>
      </header>

      {me.stage === "consent" && (
        <main className="pa-consent">
          {declined && <div className="notice">{t.declinedNotice}</div>}
          <p>{t.consentText}</p>
          <div className="row">
            <button className="primary" onClick={() => act({ action: "consent" }).then(() => setDeclined(false))}>
              {t.acceptButton}
            </button>
            <button
              className="ghost"
              onClick={async () => {
                if (await act({ action: "decline" })) setDeclined(true);
              }}
            >
              {t.declineButton}
            </button>
          </div>
        </main>
      )}

      {(me.stage === "name" || me.stage === "identity") && (
        <main className="pa-chatpage">
          <ChatLog messages={chat} />
          <ChatInput key={me.stage} onSend={(text) => act({ action: "answer", text })} />
        </main>
      )}

      {me.stage === "object" && (
        <main className="pa-wide">
          <ObjectPicker t={t} view={view} project={project} p={p} onView={setView} />
        </main>
      )}

      {me.stage === "analysis" && (
        <main className="pa-chatpage">
          <ObjectCard view={view} />
          <ChatLog messages={chat.filter((m) => m.stage === "analysis")} />
          <ChatInput onSend={(text) => act({ action: "answer", text })} />
        </main>
      )}

      {me.stage === "features" && <FeaturesStage t={t} view={view} project={project} p={p} onView={setView} />}

      {me.stage === "done" && <DoneScreen t={t} view={view} project={project} reload={load} />}

      {error && <div className="error pa-error">{error}</div>}
    </div>
  );
}

function ObjectCard({ view }: { view: SessionView }) {
  const o = view.participant.object;
  return (
    <div className="pa-objcard">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={o.imageUrlOrData} alt={o.name} />
      <strong>{o.name}</strong>
    </div>
  );
}

/** Steps 16–17: the live table, a chat for corrections, and the move-on button. */
function FeaturesStage({ t, view, project, p, onView }: { t: T; view: SessionView; project: number; p: 1 | 2; onView: (v: SessionView) => void }) {
  const f = view.participant.object.physicalFeatures;
  const ready = f.parts.length + f.materials.length + f.colours.length + f.textures.length > 0;
  const [building, setBuilding] = useState(!ready);
  const [pending, setPending] = useState("");
  const [askMove, setAskMove] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);

  const build = useCallback(async () => {
    setBuilding(true);
    setError("");
    try {
      onView(await call("/api/phase-a/features", { project, p }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBuilding(false);
    }
  }, [project, p, onView]);

  useEffect(() => {
    if (!ready && !started.current) {
      started.current = true;
      build();
    }
  }, [ready, build]);

  const send = async (message: string) => {
    setPending(message);
    setError("");
    try {
      const v = await call<SessionView & { moveOn: boolean }>("/api/phase-a/features", { project, p, message });
      onView(v);
      if (v.moveOn) setAskMove(true);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setPending("");
    }
  };

  const finish = async () => {
    setError("");
    try {
      onView(await call("/api/phase-a/session", { project, p, action: "finish" }));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <main className="pa-features">
      <div className="pa-features-top">
        <ObjectCard view={view} />
        {building && !ready ? (
          <div className="loading">
            <div className="spinner" />
            <div>{t.featuresLoading}</div>
          </div>
        ) : (
          <FeaturesTable features={f} updating={!!pending} />
        )}
        {error && (
          <div className="error">
            {error}
            {!ready && (
              <button className="ghost" style={{ marginLeft: 12 }} onClick={build}>
                Try again
              </button>
            )}
          </div>
        )}
      </div>

      {ready && (
        <>
          <ChatLog messages={view.participant.chat.filter((m) => m.stage === "features")} pending={pending} />
          {askMove ? (
            <div className="pa-move-ask">
              <span>{t.moveConfirm}</span>
              <button className="primary" onClick={finish}>Yes</button>
              <button className="ghost" onClick={() => setAskMove(false)}>Not yet</button>
            </div>
          ) : (
            <>
              <ChatInput onSend={send} placeholder="Correct or add a feature…" />
              <div className="pa-move">
                <button className="primary" onClick={finish} disabled={!!pending}>
                  {t.moveButton}
                </button>
              </div>
            </>
          )}
        </>
      )}
    </main>
  );
}

/** Step 18: invitation to join the partner, diagram placeholder, export. */
function DoneScreen({ t, view, project, reload }: { t: T; view: SessionView; project: number; reload: () => void }) {
  const [exporting, setExporting] = useState(false);
  const [msg, setMsg] = useState("");

  // Keep the partner's name current.
  useEffect(() => {
    const id = setInterval(reload, 4000);
    return () => clearInterval(id);
  }, [reload]);

  const exportZip = async () => {
    setExporting(true);
    setMsg("");
    try {
      let r = await fetch(`/api/phase-a/projects/${project}/export`);
      if (r.status === 401) {
        const pw = prompt("Admin password");
        if (pw === null) return;
        r = await fetch(`/api/phase-a/projects/${project}/export`, { headers: { "x-admin-password": pw } });
      }
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Export failed (${r.status})`);
      const blob = await r.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `project_${project}.zip`;
      a.click();
      setMsg(`Downloaded. A copy was also saved to ${r.headers.get("x-saved-to") || "exports/"}.`);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <main className="pa-done">
      <p className="pa-final">{fill(t.finalText, { partner: view.partnerName })}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="pa-diagram" src="/phase-a/diagram.svg" alt="Diagram placeholder" />
      <div className="pa-export">
        <button className="ghost" onClick={exportZip} disabled={exporting}>
          {exporting ? "Preparing…" : t.exportButton}
        </button>
        {msg && <small>{msg}</small>}
      </div>
    </main>
  );
}
