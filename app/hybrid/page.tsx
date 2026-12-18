"use client";

import { useEffect, useState } from "react";
import ObjectPanel, { toJpegDataUrl, type PanelState } from "@/components/ObjectPanel";
import type { Hybrid, Objects, Question, UserId } from "@/lib/types";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/settings-defaults";

const emptyUser = (): PanelState => ({ name: "", desc: "", img: null, ready: false });
const USERS: UserId[] = ["A", "B"];

async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({ error: `Server error (${r.status})` }));
  if (!r.ok) throw new Error(j.error || `Server error (${r.status})`);
  return j as T;
}

function Loading({ text }: { text: string }) {
  return (
    <div className="loading">
      <div className="spinner" />
      <div>{text}</div>
    </div>
  );
}

const ErrorBox = ({ msg }: { msg: string }) => (msg ? <div className="error">{msg}</div> : null);

export default function Home() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [users, setUsers] = useState<Record<UserId, PanelState>>({ A: emptyUser(), B: emptyUser() });
  const [activeUser, setActiveUser] = useState<UserId>("A");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [hybrid, setHybrid] = useState<Hybrid | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string>("");
  const [error, setError] = useState("");
  const [keys, setKeys] = useState<{ anthropic: boolean; gemini: boolean } | null>(null);
  const [ui, setUi] = useState<Settings["ui"]>(DEFAULT_SETTINGS.ui);

  const who = (u: UserId) => users[u].name.trim() || `${ui.participantLabel} ${u}`;
  const objects = (): Objects =>
    Object.fromEntries(USERS.map((u) => [u, { name: users[u].name, desc: users[u].desc, img: users[u].img! }])) as Objects;

  useEffect(() => {
    fetch("/api/status").then((r) => r.json()).then(setKeys).catch(() => {});
    fetch("/api/settings?scope=ui").then((r) => r.json()).then((j) => j.ui && setUi(j.ui)).catch(() => {});
  }, []);

  // Ctrl+V anywhere on step 1 pastes an image into the last-touched panel.
  useEffect(() => {
    if (step !== 1) return;
    const onPaste = async (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith("image/"));
      if (!item) return;
      e.preventDefault();
      try {
        const img = await toJpegDataUrl(item.getAsFile()!);
        setUsers((s) => ({ ...s, [activeUser]: { ...s[activeUser], img } }));
      } catch (err) {
        setError((err as Error).message);
      }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [step, activeUser]);

  const go = (n: 1 | 2 | 3) => {
    setStep(n);
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const missing = USERS.flatMap((u) => {
    const x = users[u];
    if (!x.ready) return [];
    return [
      ...(!x.img ? [`${ui.participantLabel} ${u} still needs a picture.`] : []),
      ...(!x.desc.trim() ? [`${ui.participantLabel} ${u} still needs a description.`] : []),
    ];
  });
  const bothReady = USERS.every((u) => users[u].ready && users[u].img && users[u].desc.trim());

  async function makeQuestions() {
    go(2);
    setBusy(ui.loadingQuestions);
    try {
      const out = await post<{ questions: Question[] }>("/api/questions", { objects: objects() });
      setQuestions(out.questions);
      setAnswers({});
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function makeHybrid(reuseConcept: boolean) {
    go(3);
    setImage(null);
    try {
      let h = hybrid;
      if (!reuseConcept || !h) {
        setHybrid(null);
        setBusy(ui.loadingConcept);
        h = await post<Hybrid>("/api/hybrid", { objects: objects(), questions, answers });
        setHybrid(h);
      }
      setBusy(ui.loadingImage);
      const out = await post<{ image: string }>("/api/image", {
        objects: objects(),
        prompt: h.image_prompt,
        title: h.title,
        concept: h.concept,
      });
      setImage(out.image);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  function restart() {
    if (!confirm("Clear both objects and start a new session?")) return;
    setUsers({ A: emptyUser(), B: emptyUser() });
    setQuestions([]);
    setAnswers({});
    setHybrid(null);
    setImage(null);
    go(1);
  }

  const transcript = () =>
    questions
      .map((q, i) => {
        const us = q.to === "both" ? USERS : [q.to];
        return `Q${i + 1}: ${q.question}\n` + us.map((u) => `  ${who(u)}: ${answers[`${i}-${u}`] || "(no answer)"}`).join("\n");
      })
      .join("\n\n");

  function downloadNotes() {
    if (!hybrid) return;
    const txt = `${hybrid.title}\n\n${hybrid.concept}\n\n--- Objects ---\n${who("A")}: ${users.A.desc}\n${who("B")}: ${users.B.desc}\n\n--- Conversation ---\n${transcript()}\n\n--- Image prompt ---\n${hybrid.image_prompt}\n`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([txt], { type: "text/plain" }));
    a.download = `${slug()}.txt`;
    a.click();
  }
  const slug = () =>
    (hybrid?.title || "hybrid").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "hybrid";

  const Pair = ({ sep }: { sep: string }) => (
    <div className="pair">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="A" src={users.A.img!} alt="" />
      <span className="x">{sep}</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="B" src={users.B.img!} alt="" />
    </div>
  );

  const missingKeys = keys && [!keys.anthropic && "ANTHROPIC_API_KEY", !keys.gemini && "GEMINI_API_KEY"].filter(Boolean);

  return (
    <>
      <header>
        <h1>
          {ui.titleStart} <span>{ui.titleAccent}</span>
        </h1>
        <div className="steps">
          {ui.steps.map((s, i) => (
            <b key={s} className={step === i + 1 ? "on" : ""}>{s}</b>
          ))}
        </div>
      </header>

      <main>
        {missingKeys && missingKeys.length > 0 && (
          <div className="notice">
            Missing <code>{missingKeys.join(" and ")}</code> in <code>.env.local</code>. Add the key(s) and restart the
            server.
          </div>
        )}

        {step === 1 && (
          <section>
            <div className="split">
              {USERS.map((u) => (
                <ObjectPanel
                  key={u}
                  user={u}
                  value={users[u]}
                  active={activeUser === u}
                  onActivate={() => setActiveUser(u)}
                  onChange={(patch) => {
                    setError("");
                    setUsers((s) => ({ ...s, [u]: { ...s[u], ...patch } }));
                  }}
                  onError={setError}
                  ui={ui}
                />
              ))}
            </div>
            <div className="center">
              <button className="primary" disabled={!bothReady} onClick={makeQuestions}>
                {ui.exploreButton}
              </button>
            </div>
            <ErrorBox msg={error || missing.join("\n")} />
          </section>
        )}

        {step === 2 && (
          <section>
            <Pair sep="×" />
            {busy ? (
              <Loading text={busy} />
            ) : (
              questions.map((q, i) => {
                const us = q.to === "both" ? USERS : [q.to];
                return (
                  <div className="q" key={i}>
                    <div className="meta">
                      <span className={`tag ${q.to}`}>{q.to === "both" ? "Both" : who(q.to)}</span>
                      {q.theme}
                    </div>
                    <h3>{q.question}</h3>
                    <div className={`answers ${us.length > 1 ? "two" : ""}`}>
                      {us.map((u) => {
                        const k = `${i}-${u}`;
                        return (
                          <div className={`ans ${u}`} key={k}>
                            <div className="label">{who(u)}</div>
                            <textarea
                              placeholder={ui.answerPlaceholder}
                              value={answers[k] || ""}
                              onChange={(e) => setAnswers((a) => ({ ...a, [k]: e.target.value }))}
                            />
                            <div className="sugg">
                              {q.suggestions.map((s) => (
                                <button
                                  key={s}
                                  onClick={() => setAnswers((a) => ({ ...a, [k]: a[k] ? `${a[k]}, ${s}` : s }))}
                                >
                                  {s}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
            <ErrorBox msg={error} />
            <div className="center">
              <button className="ghost" onClick={() => go(1)}>← Back to objects</button>
              <button className="ghost" disabled={!!busy} onClick={makeQuestions}>{ui.newQuestionsButton}</button>
              <button className="primary" disabled={!!busy || questions.length === 0} onClick={() => makeHybrid(false)}>
                {ui.generateButton}
              </button>
            </div>
          </section>
        )}

        {step === 3 && (
          <section>
            {!hybrid && busy ? (
              <Loading text={busy} />
            ) : (
              hybrid && (
                <div className="result">
                  <div className="img">
                    {image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img alt={hybrid.title} src={image} />
                    ) : busy ? (
                      <Loading text={busy} />
                    ) : null}
                  </div>
                  <div className="card">
                    <h2>{hybrid.title}</h2>
                    <p>{hybrid.concept}</p>
                    <div style={{ display: "flex" }}>
                      <Pair sep="+" />
                    </div>
                    {image && (
                      <div className="row">
                        <a className="primary" download={`${slug()}.png`} href={image}>Download image</a>
                        <button className="ghost" onClick={downloadNotes}>Download session notes</button>
                      </div>
                    )}
                    <details>
                      <summary>Image prompt</summary>
                      <p>{hybrid.image_prompt}</p>
                    </details>
                  </div>
                </div>
              )
            )}
            <ErrorBox msg={error} />
            <div className="center">
              <button className="ghost" onClick={() => go(2)}>← Back to questions</button>
              <button className="ghost" disabled={!!busy || !hybrid} onClick={() => makeHybrid(true)}>
                {ui.anotherVersionButton}
              </button>
              <button className="ghost" onClick={restart}>Start over</button>
            </div>
          </section>
        )}
      </main>
    </>
  );
}
