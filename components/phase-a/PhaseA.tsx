"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_SETTINGS, fill, type Settings } from "@/lib/settings-defaults";
import { buildAnnotationSvg, labelsReady } from "@/lib/phase-a/annotate";
import { countBlanks, countSentences, type SessionView } from "@/lib/phase-a/types";
import { call } from "./api";
import { ChatInput, ChatLog } from "./Chat";
import ObjectPicker from "./ObjectPicker";

type T = Settings["phaseA"];

/** Steps 1–14 for one participant. All state lives on the server; this page only renders it and sends actions. */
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

      {me.stage === "story" && <StoryStage t={t} view={view} project={project} p={p} onView={setView} act={act} />}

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

/** Step 10: Claude's story with blanks (____) in an editable box; the participant fills them in and may change the rest. */
function StoryStage({
  t,
  view,
  project,
  p,
  onView,
  act,
}: {
  t: T;
  view: SessionView;
  project: number;
  p: 1 | 2;
  onView: (v: SessionView) => void;
  act: (body: Record<string, unknown>) => Promise<boolean>;
}) {
  const draft = view.participant.object.story?.draft || "";
  const [text, setText] = useState(draft);
  const [loading, setLoading] = useState(!draft);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const v = await call<SessionView>("/api/phase-a/story", { project, p });
      onView(v);
      setText(v.participant.object.story?.draft || "");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [project, p, onView]);

  useEffect(() => {
    if (!draft && !started.current) {
      started.current = true;
      load();
    }
  }, [draft, load]);

  const norm = (s: string) => s.replace(/\s+/g, " ").trim();
  const unchanged = norm(text) === norm(draft);
  const sentences = countSentences(text);
  const blanks = countBlanks(text);

  const send = async () => {
    setSending(true);
    await act({ action: "story", text });
    setSending(false);
  };

  return (
    <main className="pa-chatpage pa-story">
      <ObjectCard view={view} />
      <p className="pa-story-q">{t.storyQuestion}</p>
      {loading ? (
        <div className="loading">
          <div className="spinner" />
          <div>{t.storyLoading}</div>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <textarea dir="auto" rows={10} value={text} onChange={(e) => setText(e.target.value)} disabled={!draft} />
          <div className="pa-story-foot">
            <small className={sentences > 3 ? "warn" : ""}>
              {sentences} / 3 sentences{sentences > 3 ? ` · ${t.storyTooLong}` : ""}
              {draft && unchanged && text.trim() ? ` · ${t.storyUnchanged}` : blanks > 0 ? ` · ${t.storyBlanksLeft}` : ""}
            </small>
            <button className="primary" type="submit" disabled={!draft || unchanged || blanks > 0 || !text.trim() || sending}>
              {sending ? "…" : t.storySendButton}
            </button>
          </div>
        </form>
      )}
      {error && (
        <div className="error">
          {error}
          <button className="ghost" style={{ marginLeft: 12 }} onClick={load}>
            Try again
          </button>
        </div>
      )}
    </main>
  );
}

/** Steps 12–13: the studio picture with labelled arrows, a chat for corrections, and the move-on button. */
function FeaturesStage({ t, view, project, p, onView }: { t: T; view: SessionView; project: number; p: 1 | 2; onView: (v: SessionView) => void }) {
  const o = view.participant.object;
  const f = o.physicalFeatures;
  const rendering = o.rendering;
  const ready = !!rendering && labelsReady(f);
  const [phase, setPhase] = useState<"" | "render" | "label">("");
  const [pending, setPending] = useState("");
  const [askMove, setAskMove] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);

  // 16a then 16b, each only if not done yet (a reload continues where it stopped).
  const build = useCallback(
    async (again = false) => {
      setError("");
      try {
        let v = view;
        if (again || !v.participant.object.rendering) {
          setPhase("render");
          v = await call<SessionView>("/api/phase-a/features", { project, p, phase: "render", again });
          onView(v);
        }
        if (!labelsReady(v.participant.object.physicalFeatures)) {
          setPhase("label");
          onView(await call("/api/phase-a/features", { project, p, phase: "label" }));
        }
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setPhase("");
      }
    },
    [view, project, p, onView],
  );

  useEffect(() => {
    if (!ready && !started.current) {
      started.current = true;
      build();
    }
  }, [ready, build]);

  const svg = useMemo(
    () => (rendering ? buildAnnotationSvg(f, { href: rendering.url, width: rendering.w, height: rendering.h, background: rendering.bg }) : ""),
    [f, rendering],
  );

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

  const busy = !!phase || !!pending;

  return (
    <main className="pa-features">
      <div className="pa-features-top">
        {rendering ? (
          <div className={`pa-annotated ${phase || pending ? "updating" : ""}`}>
            {ready ? (
              <div className="pa-annotated-svg" dangerouslySetInnerHTML={{ __html: svg }} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={rendering.url} alt={o.name} />
            )}
            {phase === "label" && (
              <div className="pa-annotated-msg">
                <div className="spinner small" />
                <span>{t.featuresLoading}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="loading">
            <div className="spinner" />
            <div>{phase === "render" || !error ? t.renderingLoading : ""}</div>
          </div>
        )}
        {rendering?.source === "original" && <small className="pa-note">{t.renderFallbackNote}</small>}
        {phase === "render" && rendering && (
          <div className="loading">
            <div className="spinner small" />
            <div>{t.renderingLoading}</div>
          </div>
        )}
        {error && (
          <div className="error">
            {error}
            {!ready && (
              <button className="ghost" style={{ marginLeft: 12 }} onClick={() => build()}>
                Try again
              </button>
            )}
          </div>
        )}
        {ready && (
          <button className="link pa-rerender" onClick={() => build(true)} disabled={busy}>
            ↻ {t.rerenderButton}
          </button>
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
                <button className="primary" onClick={finish} disabled={busy}>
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

/** Step 14: invitation to join the partner, diagram placeholder, export. */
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
