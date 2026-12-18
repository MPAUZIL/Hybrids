"use client";

import { useEffect, useRef, useState } from "react";
import type { ChatMessage } from "@/lib/phase-a/types";

/** Chat history plus an input. The chat is only an input/instruction channel; other components render the data. */
export function ChatLog({ messages, pending }: { messages: ChatMessage[]; pending?: string }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, pending]);
  return (
    <div className="pa-chat">
      {messages.map((m, i) => (
        <div key={i} dir="auto" className={`bubble ${m.from}`}>{m.text}</div>
      ))}
      {pending && <div dir="auto" className="bubble user pending">{pending}</div>}
      <div ref={end} />
    </div>
  );
}

export function ChatInput({
  onSend,
  disabled,
  placeholder = "Type your answer…",
}: {
  onSend: (text: string) => Promise<boolean>;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    if (await onSend(t)) setText("");
    setBusy(false);
  };
  return (
    <form
      className="pa-input"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <textarea
        rows={1}
        dir="auto"
        value={text}
        placeholder={placeholder}
        disabled={disabled || busy}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            send();
          }
        }}
        autoFocus
      />
      <button className="primary" type="submit" disabled={disabled || busy || !text.trim()} aria-label="Send">
        {busy ? "…" : "Send"}
      </button>
    </form>
  );
}
