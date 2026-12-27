"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ScreenState } from "@/lib/phase-b/screen";
import { TOPICS, type Answers, type B4View, type Topic } from "@/lib/phase-b/types";

type T = ScreenState["t"];
type Reply = { text: string; skipped: boolean };
type Send = (action: string, body?: Record<string, unknown>) => Promise<boolean>;

interface Props {
  project: number;
  b4: B4View;
  t: T;
  onState: (s: ScreenState) => void;
  reload: () => void;
}

const written = (s: string) => /[\p{L}\p{N}]/u.test(s);

/** Step B4: four questions, follow-up questions, the storyboard with its revisions, and the approval. */
export default function Storyboard({ project, b4, t, onState, reload }: Props) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  /** Set at once, so the second click of a double click is ignored. */
  const sent = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { stage } = b4;

  const post = useCallback(
    async (body: Record<string, unknown>) => {
      const r = await fetch("/api/phase-b/storyboard", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ project, ...body }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || t.b4Error);
      return j as ScreenState;
    },
    [project, t.b4Error],
  );

  const send: Send = async (action, body = {}) => {
    if (sent.current) return false;
    sent.current = true;
    clearTimeout(timer.current); // the action carries the texts itself
    setSending(true);
    setError("");
    try {
      onState(await post({ action, ...body }));
      return true;
    } catch (e) {
      setError(e instanceof TypeError ? t.b4Error : (e as Error).message);
      reload();
      return false;
    } finally {
      sent.current = false;
      setSending(false);
    }
  };

  /** Saves what is being typed, shortly after the last key. */
  const saveDraft = (body: Record<string, unknown>) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => post({ action: "draft", stage, ...body }).catch(() => {}), 500);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  // A message belongs to the moment it appeared in.
  useEffect(() => setError(""), [stage, b4.busy, b4.current, b4.followUps.length]);

  if (!b4.hybrid)
    return (
      <section className="pb-idle">
        <p>{t.b4NoHybrid}</p>
      </section>
    );

  const common = { b4, t, send, saveDraft, sending, error };
  const round = Math.max(0, ...b4.followUps.map((f) => f.round));
  return stage === "board" ? <Board {...common} /> : <Questions key={`${stage}-${round}`} {...common} />;
}

interface PartProps {
  b4: B4View;
  t: T;
  send: Send;
  saveDraft: (body: Record<string, unknown>) => void;
  sending: boolean;
  error: string;
}

function Hybrid({ b4 }: { b4: B4View }) {
  return (
    <figure className="sb-hybrid">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={b4.hybrid!.url} alt={b4.hybrid!.name} />
      <figcaption dir="auto">{b4.hybrid!.name}</figcaption>
    </figure>
  );
}

/** A failed AI call: what was written is still there. */
function Failed({ t, send, sending, answers, questions }: { t: T; send: Send; sending: boolean; answers?: Answers; questions?: boolean }) {
  const body = answers && { answers };
  return (
    <div className="sb-failed" role="alert">
      <span>{t.b4Error}</span>
      <button className="primary" onClick={() => send("retry", body)} disabled={sending}>
        {t.b4Retry}
      </button>
      {questions && (
        <button className="ghost" onClick={() => send("write", body)} disabled={sending}>
          {t.b4WithoutQuestions}
        </button>
      )}
    </div>
  );
}

function Questions({ b4, t, send, saveDraft, sending, error }: PartProps) {
  // Local while typing; the server's copy is only read when this round appears.
  const [answers, setAnswers] = useState<Answers>(b4.answers);
  const open = b4.followUps.filter((f) => f.open);
  const [replies, setReplies] = useState<Record<string, Reply>>(() => Object.fromEntries(open.map((f) => [f.id, { text: f.answer, skipped: f.skipped }])));
  const label: Record<Topic, string> = { why: t.b4Why, who: t.b4Who, where: t.b4Where, when: t.b4When };

  const locked = sending || !!b4.busy;
  const allFour = TOPICS.every((k) => written(answers[k]));
  const allReplied = open.every((f) => replies[f.id]?.skipped || written(replies[f.id]?.text ?? ""));

  const answer = (k: Topic, v: string) => {
    const next = { ...answers, [k]: v };
    setAnswers(next);
    saveDraft({ answers: next, replies });
  };
  const reply = (id: string, change: Partial<Reply>) => {
    const next = { ...replies, [id]: { ...(replies[id] ?? { text: "", skipped: false }), ...change } };
    setReplies(next);
    saveDraft({ answers, replies: next });
  };

  return (
    <section className="pb-step sb">
      <div className="pb-step-head">
        <h2>{t.b4Title}</h2>
        <p>{open.length ? t.b4FollowText : t.b4Text}</p>
      </div>
      <div className="sb-ask">
        <Hybrid b4={b4} />
        <div className="sb-questions">
          {TOPICS.map((k) => (
            <div className={`sb-q${open.some((f) => f.topic === k) ? " open" : ""}`} key={k}>
              <label htmlFor={`sb-${k}`}>{label[k]}</label>
              <textarea id={`sb-${k}`} dir="auto" rows={open.length ? 2 : 4} maxLength={2000} value={answers[k]} disabled={locked} onChange={(e) => answer(k, e.target.value)} />
              {b4.followUps
                .filter((f) => f.topic === k)
                .map((f) =>
                  !f.open ? (
                    <div className="sb-past" key={f.id} dir="auto">
                      <b>{f.question}</b> {f.skipped ? <i>{t.b4Skipped}</i> : f.answer}
                    </div>
                  ) : (
                    <div className="sb-follow" key={f.id}>
                      <label htmlFor={`sb-${f.id}`} dir="auto">
                        {f.question}
                      </label>
                      {replies[f.id]?.skipped ? (
                        <div className="sb-skipped">
                          <i>{t.b4Skipped}</i>
                          <button className="ghost" onClick={() => reply(f.id, { skipped: false })} disabled={locked}>
                            {t.b4Unskip}
                          </button>
                        </div>
                      ) : (
                        <div className="sb-reply">
                          <textarea id={`sb-${f.id}`} dir="auto" rows={2} maxLength={2000} value={replies[f.id]?.text ?? ""} disabled={locked} onChange={(e) => reply(f.id, { text: e.target.value })} />
                          <button className="ghost" onClick={() => reply(f.id, { skipped: true })} disabled={locked}>
                            {t.b4Skip}
                          </button>
                        </div>
                      )}
                    </div>
                  ),
                )}
            </div>
          ))}
        </div>
      </div>
      <div className="pb-move">
        {error && <span className="error">{error}</span>}
        {b4.busy ? (
          <span className="sb-wait" role="status">
            {b4.busy === "ask" ? t.b4Reading : t.b4Writing}
          </span>
        ) : b4.failed ? (
          <Failed t={t} send={send} sending={sending || !allFour} answers={answers} questions={b4.failed === "ask"} />
        ) : (
          <>
            {!allFour ? <span className="sb-hint">{t.b4AllFour}</span> : !allReplied && <span className="sb-hint">{t.b4AnswerOrSkip}</span>}
            <button className="primary" onClick={() => send("submit", { answers, replies })} disabled={locked || !allFour || !allReplied}>
              {t.b4Continue}
            </button>
          </>
        )}
      </div>
    </section>
  );
}

function Board({ b4, t, send, saveDraft, sending, error }: PartProps) {
  const [request, setRequest] = useState(b4.revision);
  const [reply, setReply] = useState(b4.clarify?.reply ?? "");
  const [asking, setAsking] = useState(false);
  const version = b4.versions.find((v) => v.id === b4.current) ?? b4.versions.at(-1)!;
  const newest = b4.versions.at(-1)!.id;

  // The request was carried out: empty the box. (After a failure the server keeps it.)
  const [seen, setSeen] = useState(newest);
  if (seen !== newest) {
    setSeen(newest);
    setRequest("");
    setReply("");
  }

  const locked = sending || !!b4.busy || b4.drawing;
  useEffect(() => setAsking(false), [version.id, b4.busy]);

  return (
    <section className="pb-step sb sb-board">
      <aside>
        <Hybrid b4={b4} />
        {b4.versions.length > 1 && (
          <div className="sb-versions">
            {b4.versions.map((v) => (
              <button key={v.id} className={v.id === version.id ? "on" : ""} aria-pressed={v.id === version.id} disabled={locked} onClick={() => v.id !== version.id && send("select", { version: v.id })}>
                {t.b4Version.replace("{n}", String(v.id))}
              </button>
            ))}
          </div>
        )}
      </aside>
      <ol className="sb-panels">
        {version.panels.map((p, i) => (
          <li key={i} className="sb-panel">
            <div className="sb-role">
              <b>{i + 1}</b> <span dir="auto">{p.role}</span>
              {version.changed.includes(i + 1) && <em>{t.b4Changed}</em>}
            </div>
            <div className="sb-pic">
              {p.status === "ready" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.url} alt={p.visual} />
              ) : (
                <div className="sb-visual">
                  <p dir="auto">{p.visual}</p>
                  {p.status === "pending" ? (
                    <span className="sb-wait">{t.b4Drawing}</span>
                  ) : (
                    <button className="ghost" disabled={locked} onClick={() => send("draw", { version: version.id })}>
                      {t.b4DrawAgain}
                    </button>
                  )}
                </div>
              )}
            </div>
            <h3 dir="auto">{p.title}</h3>
            <p dir="auto">{p.caption}</p>
          </li>
        ))}
      </ol>
      <div className="sb-foot">
        {b4.clarify && !b4.busy ? (
          <form
            className="sb-revise"
            onSubmit={(e) => {
              e.preventDefault();
              if (written(reply)) send("clarify", { reply });
            }}
          >
            <label htmlFor="sb-reply" dir="auto">
              {b4.clarify.question}
            </label>
            <small dir="auto">“{b4.clarify.request}”</small>
            <div className="sb-line">
              <textarea id="sb-reply" dir="auto" rows={2} maxLength={2000} placeholder={t.b4ClarifyPlaceholder} value={reply} disabled={locked} onChange={(e) => { setReply(e.target.value); saveDraft({ reply: e.target.value }); }} />
              <button className="primary" disabled={locked || !written(reply)}>{t.b4ReviseButton}</button>
              <button type="button" className="ghost" disabled={locked} onClick={() => { setReply(""); send("cancel"); }}>
                {t.b4ClarifyCancel}
              </button>
            </div>
          </form>
        ) : (
          <form
            className="sb-revise"
            onSubmit={(e) => {
              e.preventDefault();
              if (written(request)) send("revise", { text: request, version: version.id });
            }}
          >
            <label htmlFor="sb-request">{t.b4ReviseText}</label>
            <div className="sb-line">
              <textarea id="sb-request" dir="auto" rows={2} maxLength={2000} placeholder={t.b4RevisePlaceholder} value={request} disabled={sending || !!b4.busy} onChange={(e) => { setRequest(e.target.value); saveDraft({ text: e.target.value }); }} />
              <button className="ghost sb-update" disabled={locked || !written(request)}>{t.b4ReviseButton}</button>
            </div>
          </form>
        )}
        <div className="sb-end">
          {error && <span className="error">{error}</span>}
          {b4.busy ? (
            <span className="sb-wait" role="status">{t.b4Updating}</span>
          ) : b4.drawing ? (
            <span className="sb-wait" role="status">{t.b4Drawing}</span>
          ) : b4.failed ? (
            <Failed t={t} send={send} sending={sending} />
          ) : null}
          {asking ? (
            <div className="pb-ask">
              <span>{t.b4Confirm}</span>
              <button className="primary" onClick={() => send("approve", { version: version.id })} disabled={locked}>{t.yesButton}</button>
              <button className="ghost" onClick={() => setAsking(false)} disabled={sending}>{t.notYetButton}</button>
            </div>
          ) : (
            !b4.busy && <button className="primary" onClick={() => setAsking(true)} disabled={locked}>{t.b4Approve}</button>
          )}
        </div>
      </div>
    </section>
  );
}
