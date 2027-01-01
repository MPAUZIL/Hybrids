"use client";

import { useRef, useState, type ReactNode } from "react";
import type { Settings } from "@/lib/settings-defaults";

/**
 * The end of the work in every mechanism: "This is our object", then a name if the pair wants one.
 * When saving fails the form stays open with everything in it, to try again.
 */
export default function Finish(props: {
  t: Pick<Settings["mechanisms"], "saveButton" | "nameLabel" | "nameHint" | "saveConfirmButton" | "savedText" | "savingText">;
  /** No object on the screen yet, or it is still being drawn. */
  disabled?: boolean;
  /** `request` stays the same when trying again, so the object is saved once. */
  save: (name: string, request: string) => Promise<unknown>;
  button?: string;
  hint?: string;
  onOpen?: (open: boolean) => void;
  /** Shown over the button, and hidden while naming. */
  children?: ReactNode;
}) {
  const { t, disabled, save, button, hint, onOpen, children } = props;
  const [name, setName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const request = useRef("");
  /** Set at once, so the second click of a double click is ignored. */
  const sent = useRef(false);

  const open = (yes: boolean) => {
    if (yes) request.current = Math.random().toString(36).slice(2, 10).padEnd(8, "0") + Date.now().toString(36);
    setName(yes ? "" : null);
    setSaved(false);
    setError("");
    onOpen?.(yes);
  };

  const submit = async () => {
    if (name === null || sent.current) return;
    sent.current = true;
    setSaving(true);
    setError("");
    try {
      await save(name.trim(), request.current);
      open(false);
      setSaved(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      sent.current = false;
      setSaving(false);
    }
  };

  if (name === null)
    return (
      <>
        {children}
        <button className="ghost" disabled={disabled} onClick={() => open(true)}>
          {button ?? t.saveButton}
        </button>
        {saved && <small className="cl-saved">{t.savedText}</small>}
      </>
    );
  return (
    <form
      className="cl-name"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label htmlFor="hybrid-name">{t.nameLabel}</label>
      <input id="hybrid-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={80} />
      <small>{hint ?? t.nameHint}</small>
      {error && <small className="cl-name-error">{error}</small>}
      <div className="row">
        <button className="primary" type="submit" disabled={saving || disabled}>
          {t.saveConfirmButton}
        </button>
        <button className="link" type="button" disabled={saving} onClick={() => open(false)}>
          Cancel
        </button>
      </div>
      {saving && (
        <div className="cl-saving">
          <div className="spinner" />
          {t.savingText}
        </div>
      )}
    </form>
  );
}
