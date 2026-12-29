"use client";

import QRCode from "qrcode";
import { useCallback, useEffect, useState } from "react";
import { SETTINGS_TOPIC } from "@/lib/storage/topics";
import type { SharedTheme } from "@/lib/phase-a/types";
import { useLive } from "../useLive";

interface ProjectSummary {
  serial: number;
  projectId: string;
  createdAt: string;
  /** Step B3: how many objects are in the bank, and the final one ("" = not chosen yet). */
  products: number;
  hybridName: string;
  participants: { id: 1 | 2; name: string; stage: string; step: string; objectName: string; /** Step A4: the theme they were given ("" = none); missing before the object is confirmed and in earlier projects. */ theme?: string; done: boolean; updatedAt: string }[];
}

/** Admin: create projects, hand out participant links (with QR codes), follow progress, export. */
export default function ProjectsPanel({ headers }: { headers: () => Record<string, string> }) {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [lan, setLan] = useState<string[]>([]);
  const [host, setHost] = useState("");
  const [qr, setQr] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState("");
  const [theme, setTheme] = useState<SharedTheme | null>(null);
  /** What is typed in the theme field and not saved yet. */
  const [draft, setDraft] = useState<string | null>(null);
  const [onScreen, setOnScreen] = useState<number | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/phase-a/projects", { headers: headers(), cache: "no-store" });
    const j = await r.json();
    if (!r.ok) return setMsg({ kind: "err", text: j.error });
    setProjects(j.projects);
    setLan(j.lan);
    const a = await fetch("/api/phase-b/active", { cache: "no-store" }).then((x) => x.json()).catch(() => null);
    if (a) setOnScreen(a.project);
    const th = await fetch("/api/phase-a/theme?admin=1", { headers: headers(), cache: "no-store" });
    if (th.ok) setTheme(await th.json());
  }, [headers]);

  useLive(load, (topic) => topic !== SETTINGS_TOPIC); // live progress of every project

  // Default link host: this browser's address, or the computer's LAN address so phones can reach it.
  const origins = [typeof window !== "undefined" ? window.location.origin : "", ...lan.map((ip) => `http://${ip}:${typeof window !== "undefined" ? window.location.port || "80" : ""}`)].filter(Boolean);
  const origin = host || origins[0] || "";
  const link = (n: number, p: number) => `${origin}/?project=${n}&p=${p}`;

  useEffect(() => {
    if (!projects) return;
    (async () => {
      const next: Record<string, string> = {};
      for (const pr of projects.slice(0, 12))
        for (const p of [1, 2]) next[link(pr.serial, p)] = await QRCode.toDataURL(link(pr.serial, p), { margin: 1, width: 192 });
      setQr(next);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects, origin]);

  const create = async () => {
    setBusy("create");
    try {
      const r = await fetch("/api/phase-a/projects", { method: "POST", headers: headers() });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setMsg({ kind: "ok", text: `${j.projectId} created. Open both participant links below.` });
      await load();
    } catch (e) {
      setMsg({ kind: "err", text: (e as Error).message });
    } finally {
      setBusy("");
    }
  };

  const typed = (draft ?? theme?.theme ?? "").trim();
  const saveTheme = async (on: boolean) => {
    setBusy("theme");
    try {
      const r = await fetch("/api/phase-a/theme", { method: "POST", headers: headers(), body: JSON.stringify({ on, theme: typed }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setTheme(j);
      setDraft(null);
      setMsg(null);
    } catch (e) {
      setMsg({ kind: "err", text: (e as Error).message });
    } finally {
      setBusy("");
    }
  };
  /** The pair's themes differ. Whoever has not confirmed an object yet will get the current one. */
  const themesDiffer = (pr: ProjectSummary) => {
    if (pr.participants.every((p) => p.theme === undefined)) return false;
    const now = theme?.on ? theme.theme : "";
    const [a, b] = pr.participants.map((p) => p.theme ?? (p.objectName ? "" : now));
    return a !== b;
  };

  const exportZip = async (n: number) => {
    setBusy(`export-${n}`);
    try {
      const r = await fetch(`/api/phase-a/projects/${n}/export`, { headers: headers() });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Export failed (${r.status})`);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await r.blob());
      a.download = `project_${n}.zip`;
      a.click();
      const copy = r.headers.get("x-saved-to");
      setMsg({ kind: "ok", text: `Downloaded project_${n}.zip.${copy ? ` A copy was saved to ${copy}.` : ""}` });
    } catch (e) {
      setMsg({ kind: "err", text: (e as Error).message });
    } finally {
      setBusy("");
    }
  };

  /** Phase B: which project the shared screen shows (null = waiting screen). */
  const showOnScreen = async (n: number | null) => {
    const r = await fetch("/api/phase-b/active", { method: "POST", headers: headers(), body: JSON.stringify({ project: n }) });
    const j = await r.json();
    if (!r.ok) return setMsg({ kind: "err", text: j.error });
    setOnScreen(j.project);
    setMsg({ kind: "ok", text: n === null ? "The shared screen now waits for the next project." : `project_${n} is now on the shared screen.` });
  };

  /** One participant in a phone-size window (one window per click, so pop-up blockers allow it). */
  const openParticipant = (e: React.MouseEvent, n: number, p: 1 | 2) => {
    e.preventDefault();
    const w = 420;
    const h = Math.min(860, screen.availHeight - 40);
    window.open(link(n, p), `p${n}_${p}`, `width=${w},height=${h},left=${(p - 1) * (w + 20)},top=0`);
  };

  /** Puts the project on the shared screen and opens the shared screen in a new window. */
  const openSharedScreen = (n: number) => {
    // Open first, while the click still counts for pop-up blockers.
    const left = 2 * 420 + 40;
    const w = Math.max(640, screen.availWidth - left);
    window.open(`${origin}/phase-b`, "phase-b", `width=${w},height=${screen.availHeight - 40},left=${left},top=0`);
    if (onScreen !== n) showOnScreen(n);
  };

  return (
    <div>
      <div className="projects-actions">
        <button className="primary" onClick={create} disabled={busy === "create"}>
          {busy === "create" ? "Creating…" : "+ New project"}
        </button>
        {origins.length > 1 && (
          <label className="row" style={{ gap: 6 }}>
            Links use
            <select value={origin} onChange={(e) => setHost(e.target.value)} style={{ width: "auto" }}>
              {origins.map((o) => (
                <option key={o} value={o}>
                  {o}
                  {o.includes("localhost") ? " (this computer only)" : " (phones on the same Wi-Fi)"}
                </option>
              ))}
            </select>
          </label>
        )}
        {onScreen !== null && (
          <button className="ghost" onClick={() => showOnScreen(null)}>
            Clear shared screen
          </button>
        )}
      </div>
      {theme && (
        <div className={`theme-box ${theme.on ? "on" : ""}`}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (typed && typed !== theme.theme) saveTheme(theme.on);
            }}
          >
            <label>
              <input type="checkbox" role="switch" checked={theme.on} disabled={busy === "theme" || (!theme.on && !typed)} onChange={(e) => saveTheme(e.target.checked)} />
              Shared theme
            </label>
            <input type="text" dir="auto" aria-label="Theme or purpose" maxLength={120} placeholder="e.g. welcoming guests" value={draft ?? theme.theme} onChange={(e) => setDraft(e.target.value)} />
            {typed && typed !== theme.theme && (
              <button className="primary" type="submit" disabled={busy === "theme"}>{theme.on ? "Update on the phones" : "Save"}</button>
            )}
          </form>
          {theme.on ? (
            <span>
              <strong>On for every pair</strong>, until you switch it off: objects that have to do with “{theme.theme}”.
            </span>
          ) : (
            <small>Off. When it is on, every pair in step A4 is asked for objects that have to do with this theme or purpose. A broad purpose works better than a kind of object.</small>
          )}
        </div>
      )}
      {msg && <div className={msg.kind === "err" ? "error" : "okmsg"}>{msg.text}</div>}
      {projects?.length === 0 && <p className="intro">No projects yet. Create one to get the two participant links.</p>}

      {projects?.map((pr) => (
        <div className="project" key={pr.serial}>
          <div className="project-head">
            <h3>{pr.projectId}</h3>
            <div className="row">
              {onScreen === pr.serial && (
                <span className="okmsg" style={{ margin: 0, padding: "6px 10px" }}>On the shared screen</span>
              )}
              <button className="ghost" onClick={() => openSharedScreen(pr.serial)}>
                Open shared screen
              </button>
              <button className="ghost" onClick={() => exportZip(pr.serial)} disabled={busy === `export-${pr.serial}`}>
                {busy === `export-${pr.serial}` ? "Exporting…" : "Export Project (ZIP / XLSX)"}
              </button>
            </div>
          </div>
          {(pr.products > 0 || pr.hybridName) && (
            <p className="intro" style={{ margin: "0 0 12px" }}>
              Hybrid objects made: {pr.products}
              {pr.hybridName && ` · final object: ${pr.hybridName}`}
            </p>
          )}
          {themesDiffer(pr) && <p className="warn">⚠ The two participants don’t have the same shared theme.</p>}
          <div className="project-parts">
            {pr.participants.map((p) => (
              <div className="ppart" key={p.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {qr[link(pr.serial, p.id)] && <img className="qr" src={qr[link(pr.serial, p.id)]} alt={`QR code for participant ${p.id}`} />}
                <div className="info">
                  <strong>
                    Participant {p.id}
                    {p.name ? ` · ${p.name}` : ""}
                  </strong>
                  <span className="stage">
                    Step <b>{p.step}</b> ({p.stage}){p.done ? " ✓ Phase A complete" : ""}
                    {p.objectName ? ` · object: ${p.objectName}` : ""}
                    {p.theme ? ` · theme: ${p.theme}` : ""}
                  </span>
                  <a href={link(pr.serial, p.id)} onClick={(e) => openParticipant(e, pr.serial, p.id as 1 | 2)}>
                    Open participant {p.id}
                  </a>
                  <code>{link(pr.serial, p.id)}</code>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
