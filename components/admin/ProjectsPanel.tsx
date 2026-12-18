"use client";

import QRCode from "qrcode";
import { useCallback, useEffect, useState } from "react";

interface ProjectSummary {
  serial: number;
  projectId: string;
  createdAt: string;
  participants: { id: 1 | 2; name: string; stage: string; step: string; objectName: string; done: boolean; updatedAt: string }[];
}

/** Admin: create projects, hand out participant links (with QR codes), follow progress, export. */
export default function ProjectsPanel({ headers }: { headers: () => Record<string, string> }) {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [lan, setLan] = useState<string[]>([]);
  const [host, setHost] = useState("");
  const [qr, setQr] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    const r = await fetch("/api/phase-a/projects", { headers: headers(), cache: "no-store" });
    const j = await r.json();
    if (!r.ok) return setMsg({ kind: "err", text: j.error });
    setProjects(j.projects);
    setLan(j.lan);
  }, [headers]);

  useEffect(() => {
    load();
    const id = setInterval(load, 5000); // live progress
    return () => clearInterval(id);
  }, [load]);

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

  const exportZip = async (n: number) => {
    setBusy(`export-${n}`);
    try {
      const r = await fetch(`/api/phase-a/projects/${n}/export`, { headers: headers() });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Export failed (${r.status})`);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await r.blob());
      a.download = `project_${n}.zip`;
      a.click();
      setMsg({ kind: "ok", text: `Downloaded project_${n}.zip. A copy was saved to ${r.headers.get("x-saved-to")}.` });
    } catch (e) {
      setMsg({ kind: "err", text: (e as Error).message });
    } finally {
      setBusy("");
    }
  };

  const openSideBySide = (n: number) => {
    const w = 420;
    const h = Math.min(860, screen.availHeight - 40);
    window.open(link(n, 1), `p${n}_1`, `width=${w},height=${h},left=0,top=0`);
    window.open(link(n, 2), `p${n}_2`, `width=${w},height=${h},left=${w + 20},top=0`);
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
      </div>
      {msg && <div className={msg.kind === "err" ? "error" : "okmsg"}>{msg.text}</div>}
      {projects?.length === 0 && <p className="intro">No projects yet. Create one to get the two participant links.</p>}

      {projects?.map((pr) => (
        <div className="project" key={pr.serial}>
          <div className="project-head">
            <h3>{pr.projectId}</h3>
            <div className="row">
              <button className="ghost" onClick={() => openSideBySide(pr.serial)}>
                Open both side by side
              </button>
              <button className="ghost" onClick={() => exportZip(pr.serial)} disabled={busy === `export-${pr.serial}`}>
                {busy === `export-${pr.serial}` ? "Exporting…" : "Export Project (ZIP / XLSX)"}
              </button>
            </div>
          </div>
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
                  </span>
                  <a href={link(pr.serial, p.id)} target={`p${pr.serial}_${p.id}`}>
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
