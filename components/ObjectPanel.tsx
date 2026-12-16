"use client";

import { useRef, useState } from "react";
import type { UserId } from "@/lib/types";
import type { Settings } from "@/lib/settings-defaults";

export interface PanelState {
  name: string;
  desc: string;
  img: string | null;
  ready: boolean;
}

interface Props {
  user: UserId;
  value: PanelState;
  active: boolean;
  onActivate: () => void;
  onChange: (patch: Partial<PanelState>) => void;
  onError: (msg: string) => void;
  ui: Settings["ui"];
}

/** Reads an image file and downscales it to max 1024px JPEG so requests stay small. */
export function toJpegDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, 1024 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      const g = c.getContext("2d")!;
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.9));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file couldn't be read as an image."));
    };
    img.src = url;
  });
}

export default function ObjectPanel({ user, value, active, onActivate, onChange, onError, ui }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const load = async (blob: Blob) => {
    try {
      onChange({ img: await toJpegDataUrl(blob) });
    } catch (e) {
      onError((e as Error).message);
    }
  };

  const pasteFromClipboard = async () => {
    try {
      for (const item of await navigator.clipboard.read()) {
        const t = item.types.find((t) => t.startsWith("image/"));
        if (t) return load(await item.getType(t));
      }
      onError("No picture found on the clipboard. Copy an image first, then try again.");
    } catch {
      onError("The browser blocked clipboard access. Click the panel and press Ctrl+V instead.");
    }
  };

  return (
    <div className={`panel ${user} ${active ? "active" : ""}`} onPointerDown={onActivate} onFocus={onActivate}>
      <h2>
        {ui.participantLabel} {user}
      </h2>
      <div>
        <div className="label">{ui.nameLabel}</div>
        <input placeholder={ui.namePlaceholder} value={value.name} onChange={(e) => onChange({ name: e.target.value })} />
      </div>
      <div>
        <div className="label">{ui.objectLabel}</div>
        <textarea
          placeholder={ui.objectPlaceholder}
          value={value.desc}
          onChange={(e) => onChange({ desc: e.target.value, ready: false })}
        />
      </div>
      <div
        className={`drop ${over ? "over" : ""}`}
        tabIndex={0}
        role="button"
        aria-label={`Add a picture for participant ${user}`}
        onClick={() => fileRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            fileRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const f = [...e.dataTransfer.files].find((f) => f.type.startsWith("image/"));
          if (f) load(f);
        }}
      >
        {value.img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img alt={`Object of participant ${user}`} src={value.img} />
        ) : (
          <div className="hint">
            <strong>{ui.dropHint}</strong>
            {ui.dropSubhint}
          </div>
        )}
      </div>
      <div className="row">
        <button className="chipbtn" onClick={() => fileRef.current?.click()}>Upload…</button>
        <button className="chipbtn" onClick={pasteFromClipboard}>Paste from clipboard</button>
        {value.img && (
          <button className="chipbtn" onClick={() => onChange({ img: null, ready: false })}>Remove picture</button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) load(f);
            e.target.value = "";
          }}
        />
      </div>
      <label className="ready">
        <input type="checkbox" checked={value.ready} onChange={(e) => onChange({ ready: e.target.checked })} />
        {ui.readyLabel}
      </label>
    </div>
  );
}
