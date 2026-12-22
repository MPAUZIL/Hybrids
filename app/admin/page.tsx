"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_SETTINGS, mergeSettings, type Settings } from "@/lib/settings-defaults";
import ProjectsPanel from "@/components/admin/ProjectsPanel";

type Kind = "text" | "textarea" | "code" | "number" | "effort" | "claudeModel" | "geminiModel" | "checkbox" | "aspect";

interface FieldDef {
  path: string;
  label: string;
  help?: string;
  kind: Kind;
  rows?: number;
}

interface SectionDef {
  id: string;
  title: string;
  intro: string;
  fields: FieldDef[];
}

const CLAUDE_PRESETS = [
  { id: "claude-opus-5-5", label: "Claude Opus 5.5: best quality (default)" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5: faster and about half the price" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5: fastest and cheapest" },
  { id: "claude-fable-5-2", label: "Claude Fable 5.2: most capable, slowest and most expensive" },
];

const EFFORTS =["default", "low", "medium", "high", "xhigh", "max"];
const ASPECTS = ["", "1:1", "3:4", "4:3", "2:3", "3:2", "9:16", "16:9", "4:5", "5:4", "21:9"];

const SECTIONS: SectionDef[] = [
  {
    id: "projects",
    title: "Projects",
    intro: "Create a project for each pair of participants. Each gets a link (or QR code) to open on their phone; on one computer, open each participant in a phone-size window and the shared screen with “Open shared screen”. A new project goes on the shared screen (/phase-b). Data is saved in data/project_N/ and exported to exports/.",
    fields: [],
  },
  {
    id: "phaseA",
    title: "Phase A texts",
    intro: "Every text the participant sees in steps A1–A14, in order.",
    fields: [
      { path: "phaseA.consentText", label: "Step A1: welcome and consent", kind: "textarea", rows: 6 },
      { path: "phaseA.acceptButton", label: "Step A1: accept button", kind: "text" },
      { path: "phaseA.declineButton", label: "Step A1: decline button", kind: "text" },
      { path: "phaseA.declinedNotice", label: "Step A1: shown after declining (back at the start, nothing saved)", kind: "text" },
      { path: "phaseA.nameQuestion", label: "Step A2: name question", kind: "text" },
      { path: "phaseA.identityQuestion", label: "Step A3: cultural identity question", kind: "textarea", rows: 2 },
      { path: "phaseA.objectIntro", label: "Step A4: object intro", kind: "textarea", rows: 4 },
      { path: "phaseA.uploadText", label: "Step A5: upload", kind: "text" },
      { path: "phaseA.uploadRightsText", label: "Step A5: rights statement", kind: "textarea", rows: 4, help: "Shown above the upload box. The participant must tick the checkbox before uploading; the time of confirmation is saved and exported." },
      { path: "phaseA.uploadRightsCheckbox", label: "Step A5: rights checkbox", kind: "text" },
      { path: "phaseA.noPhotoButton", label: "Steps A6–A7: button that opens gallery and web search", kind: "text" },
      { path: "phaseA.backToUploadButton", label: "Steps A6–A7: button back to upload", kind: "text" },
      { path: "phaseA.galleryText", label: "Step A6: gallery", kind: "text", help: "Pictures come from the Identity_objects_gallery folder. Add files there; the file name becomes the caption." },
      { path: "phaseA.searchText", label: "Step A7: web search", kind: "text", help: "Search returns only openly licensed images (Openverse, fallback Wikimedia Commons)." },
      { path: "phaseA.searchPlaceholder", label: "Step A7: search box placeholder", kind: "text" },
      { path: "phaseA.confirmText", label: "Step A9: confirm by naming", kind: "text" },
      { path: "phaseA.confirmButton", label: "Step A9: confirm button", kind: "text" },
      { path: "phaseA.storyQuestion", label: "Step A10: story request", kind: "textarea", rows: 3, help: "Shown above three lined rows, each starting with opening words suggested by Claude (see the Story openings tab). The participant continues one or more rows and may change the opening words." },
      { path: "phaseA.storyLoading", label: "Step A10: while the story is prepared", kind: "text" },
      { path: "phaseA.storySendButton", label: "Step A10: send button", kind: "text" },
      { path: "phaseA.storyEmpty", label: "Step A10: message while no row is continued (sending waits)", kind: "text" },
      { path: "phaseA.meaningQuestion", label: "Step A11: question", kind: "text" },
      { path: "phaseA.renderingLoading", label: "Step A12: while the studio picture is created", kind: "text" },
      { path: "phaseA.rerenderButton", label: "Step A12: button to create the picture again", kind: "text" },
      { path: "phaseA.renderFallbackNote", label: "Step A12: note when Gemini failed and the own photo is used", kind: "text" },
      { path: "phaseA.featuresLoading", label: "Step A12: while the labels are found", kind: "text" },
      { path: "phaseA.featuresText", label: "Step A13: text above the labelled picture", kind: "textarea", rows: 3, help: "The participant edits the labels directly on the picture (no chat, no AI)." },
      { path: "phaseA.moveButton", label: "Step A13: move-on button", kind: "text" },
      { path: "phaseA.finalText", label: "Step A14: final text", kind: "textarea", rows: 3, help: "{partner} = the partner’s name" },
      { path: "phaseA.partnerFallback", label: "Step A14: used while the partner’s name is unknown", kind: "text" },
    ],
  },
  {
    id: "phaseB",
    title: "Phase B texts",
    intro: "Texts on the shared screen (/phase-b): the waiting screen, the live view while the pair is on their phones, and steps B1–B2.",
    fields: [
      { path: "phaseB.idleTitle", label: "Waiting screen: title", kind: "text" },
      { path: "phaseB.idleText", label: "Waiting screen: text", kind: "text" },
      { path: "phaseB.workingText", label: "Live view: while a participant has not chosen an object yet", kind: "text" },
      { path: "phaseB.readyLabel", label: "Live view: badge when a participant finished Phase A", kind: "text" },
      { path: "phaseB.b1Title", label: "Step B1: title", kind: "text" },
      { path: "phaseB.b1Text", label: "Step B1: text", kind: "textarea", rows: 3 },
      { path: "phaseB.moveButton", label: "Steps B1–B2: move-on button", kind: "text" },
      { path: "phaseB.b1Confirm", label: "Step B1: question after the move-on button", kind: "text" },
      { path: "phaseB.yesButton", label: "Step B1: yes", kind: "text" },
      { path: "phaseB.notYetButton", label: "Step B1: not yet", kind: "text" },
      { path: "phaseB.b2Title", label: "Step B2: title", kind: "text" },
      { path: "phaseB.b2Text", label: "Step B2: text", kind: "textarea", rows: 6, help: "Leave an empty line between paragraphs." },
      { path: "phaseB.b2Question", label: "Step B2: highlighted question", kind: "textarea", rows: 3 },
      { path: "phaseB.afterText", label: "After B2: shown until the next step is specified", kind: "text" },
    ],
  },
  {
    id: "story",
    title: "Story openings",
    intro: "Step A10. Claude sees the object photo, its name and the participant’s cultural identity (never their name) and suggests three opening words (one to three words each), one per row, which the participant continues from their own memory.",
    fields: [
      { path: "story.model", label: "Claude model", kind: "claudeModel" },
      { path: "story.effort", label: "Effort", kind: "effort" },
      { path: "story.system", label: "System prompt: opening words", kind: "code", rows: 12, help: "Claude returns three openings; each is cut to at most three words." },
    ],
  },
  {
    id: "features",
    title: "Studio picture & labels",
    intro: "Steps A12–A13. First Gemini turns the participant’s photo into a studio picture on black. Then Claude sees that picture, the object’s name, the participant’s story and their step-A11 answer (never their name or identity) and names the colours, materials, textures and parts, each with a point on the picture; the app draws the labels and arrows. In step A13 the participant corrects the labels directly on the picture, without AI.",
    fields: [
      {
        path: "rendering.model",
        label: "Gemini image model (studio picture)",
        kind: "geminiModel",
        help: "Leave empty to use the model of the Image tab, else GEMINI_IMAGE_MODEL from .env.local (or gemini-2.5-flash-image). If Gemini fails, the participant’s own photo is labelled instead.",
      },
      { path: "rendering.prompt", label: "Studio picture prompt", kind: "code", rows: 12, help: "Sent to Gemini together with the participant’s photo. Placeholder: {object_name} (the name the participant gave the object)." },
      { path: "rendering.aspectRatio", label: "Studio picture aspect ratio", kind: "aspect", help: "Empty = the model decides." },
      { path: "features.model", label: "Claude model (labels)", kind: "claudeModel" },
      { path: "features.effort", label: "Effort", kind: "effort" },
      { path: "features.system", label: "System prompt: labelling the picture", kind: "code", rows: 16, help: "Claude returns parts, materials, colours (with a hex code) and textures, each with one point in pixels of the studio picture. At most 12 labels are kept." },
    ],
  },
  {
    id: "clash",
    title: "Method 1: Clash",
    intro: "The shared screen at /mechanisms/clash. Claude studies both cutouts and proposes 4 alternatives; Gemini draws each one; after the pair chooses, the sliders change the parameters and Gemini draws new versions. Slider names and the words each slider stop adds to the image prompt are in lib/mechanisms/clash.ts.",
    fields: [
      { path: "clash.name", label: "Name", kind: "text" },
      { path: "clash.inspiration", label: "Background inspiration (sent to Claude, not shown)", kind: "textarea", rows: 4 },
      { path: "clash.instruction", label: "Instruction on the start button (creates the 4 alternatives)", kind: "text" },
      { path: "clash.principle", label: "Design principle (shown at the top)", kind: "textarea", rows: 2 },
      { path: "clash.rules", label: "Rules (one per line)", kind: "textarea", rows: 6 },
      { path: "clash.model", label: "Claude model", kind: "claudeModel" },
      { path: "clash.effort", label: "Effort", kind: "effort" },
      {
        path: "clash.system",
        label: "System prompt: analysis and 4 alternatives",
        kind: "code",
        rows: 22,
        help: "Placeholders: {name} {inspiration} {principle} {rules} {actions}. Claude returns parts and features for each object, and 4 alternatives with a value for every slider.",
      },
      { path: "clash.userTemplate", label: "Request message", kind: "code", rows: 2, help: "Placeholders: {nameA} {nameB}" },
      {
        path: "clash.imageTemplate",
        label: "Image prompt (every version)",
        kind: "code",
        rows: 20,
        help: "Sent to Gemini with photo 1 = base object, photo 2 = the other object (and photo 3 = the current version, when the base stays the same). Placeholders: {baseName} {donorName} {feature} {place} {action} {scale} {contrast} {finish} {func} {order} {idea} {previous}",
      },
      { path: "clash.previousText", label: "Image prompt: text for photo 3", kind: "textarea", rows: 2, help: "Inserted as {previous}. Placeholder: {changes} (the sliders that moved, e.g. “Action: Overlay → Replace”)." },
    ],
  },
  {
    id: "selfOrganization",
    title: "Method 2: Self-Organization",
    intro: "The shared screen at /mechanisms/self-organization. Claude splits each object into 4–5 components; Gemini draws each component alone, which becomes a transparent cutout. This happens once per object: the result is kept in mechanisms/components/<object>/ (delete that folder to decompose again). The components then move and pile up in the browser; clicks let chance move the box. Parameter names: lib/mechanisms/self-organization.ts.",
    fields: [
      { path: "selfOrganization.name", label: "Name", kind: "text" },
      { path: "selfOrganization.instruction", label: "Instruction on the start button (decomposes the objects)", kind: "text" },
      { path: "selfOrganization.principle", label: "Principle (shown at the top)", kind: "textarea", rows: 2 },
      { path: "selfOrganization.emptyText", label: "Middle area before decomposing", kind: "text" },
      { path: "selfOrganization.loadingText", label: "Loading: decomposing", kind: "text" },
      { path: "selfOrganization.clickHint", label: "Hint on the space", kind: "text" },
      { path: "selfOrganization.captureButton", label: "Button: capture", kind: "text" },
      { path: "selfOrganization.model", label: "Claude model", kind: "claudeModel" },
      { path: "selfOrganization.effort", label: "Effort", kind: "effort" },
      { path: "selfOrganization.decomposeSystem", label: "System prompt: components of one object", kind: "code", rows: 16, help: "Placeholder: {name}. Claude returns for each component: name, look (for Gemini), count (copies) and size (relative to the object)." },
      { path: "selfOrganization.componentPrompt", label: "Gemini prompt: one component", kind: "code", rows: 8, help: "Sent with the object's cutout. Placeholders: {objectName} {component} {look}" },
    ],
  },
  {
    id: "mechanisms",
    title: "Methods: shared",
    intro: "Texts on the mechanism screens, and how gallery pictures are turned into transparent cutouts (mechanisms/objects/).",
    fields: [
      {
        path: "mechanisms.isolatePrompt",
        label: "Cutout: Gemini prompt",
        kind: "code",
        rows: 6,
        help: "Gemini redraws the object alone on a flat green (or magenta) background, which is then made transparent. Placeholder: {name}",
      },
      { path: "mechanisms.emptyText", label: "Middle area before the alternatives", kind: "text" },
      { path: "mechanisms.loadingPlan", label: "Loading: planning", kind: "text" },
      { path: "mechanisms.loadingImage", label: "Loading: image", kind: "text" },
      { path: "mechanisms.chooseText", label: "Alternatives: text", kind: "textarea", rows: 2 },
      { path: "mechanisms.chooseButton", label: "Button: choose", kind: "text" },
      { path: "mechanisms.generateButton", label: "Button: generate version", kind: "text" },
      { path: "mechanisms.saveButton", label: "Button: save", kind: "text" },
      { path: "mechanisms.savedText", label: "After saving", kind: "textarea", rows: 2 },
      { path: "mechanisms.menuTitle", label: "Menu title", kind: "text" },
      { path: "mechanisms.comingSoon", label: "Menu: methods not built yet", kind: "text" },
      { path: "mechanisms.nameLabel", label: "Saving: name field label", kind: "text" },
      { path: "mechanisms.saveConfirmButton", label: "Saving: confirm button", kind: "text" },
    ],
  },
  {
    id: "questions",
    title: "Questions",
    intro: "Step 2. Claude sees both photos and descriptions and writes the questions that connect the two objects.",
    fields: [
      {
        path: "questions.model",
        label: "Claude model",
        kind: "claudeModel",
        help: "Each Claude task has its own model choice, so you can, for example, use Sonnet here and Opus for the hybrid concept.",
      },
      {
        path: "questions.effort",
        label: "Effort",
        kind: "effort",
        help: "How hard Claude thinks. Higher is slower and costs more. 'default' sends nothing (needed for older models such as Haiku 4.5).",
      },
      { path: "questions.count", label: "Number of questions", kind: "number", help: "1–12" },
      {
        path: "questions.system",
        label: "System prompt",
        kind: "code",
        rows: 14,
        help: "Claude's role and rules for writing questions. Each question is returned with: who it is for (A, B or both), a theme, the question, and suggested answers.",
      },
      {
        path: "questions.userTemplate",
        label: "Request message",
        kind: "code",
        rows: 3,
        help: "Sent after the two objects. Placeholders: {count} {nameA} {nameB}",
      },
    ],
  },
  {
    id: "hybrid",
    title: "Hybrid concept",
    intro: "Step 3a. Claude reads the objects and all answers and returns a title, a concept text, and a prompt for the image model.",
    fields: [
      { path: "hybrid.model", label: "Claude model", kind: "claudeModel", help: "Can differ from the questions model." },
      { path: "hybrid.effort", label: "Effort", kind: "effort" },
      {
        path: "hybrid.system",
        label: "System prompt",
        kind: "code",
        rows: 14,
        help: "Rules for the hybrid. It must return: title, concept, image_prompt (the image_prompt is what the image model receives).",
      },
      {
        path: "hybrid.userTemplate",
        label: "Request message",
        kind: "code",
        rows: 3,
        help: "Sent after the two objects. Placeholders: {transcript} {nameA} {nameB}",
      },
      {
        path: "hybrid.transcriptItemTemplate",
        label: "Transcript: one question",
        kind: "code",
        rows: 3,
        help: "How each question and its answers are written into {transcript}. Placeholders: {n} {to} {question} {answers}",
      },
      { path: "hybrid.noAnswerText", label: "Text for an empty answer", kind: "text" },
    ],
  },
  {
    id: "image",
    title: "Image",
    intro: "Step 3b. Gemini generates the hybrid image.",
    fields: [
      {
        path: "image.model",
        label: "Gemini image model",
        kind: "geminiModel",
        help: "Leave empty to use GEMINI_IMAGE_MODEL from .env.local (or gemini-2.5-flash-image).",
      },
      {
        path: "image.promptTemplate",
        label: "Image prompt",
        kind: "code",
        rows: 6,
        help: "The full text sent to Gemini. Placeholders: {image_prompt} {title} {concept}",
      },
      {
        path: "image.sendPhotos",
        label: "Send both participants' photos to Gemini",
        kind: "checkbox",
        help: "On: Gemini blends the real photos. Off: it draws only from the text.",
      },
      { path: "image.aspectRatio", label: "Aspect ratio", kind: "aspect", help: "Empty = the model decides." },
    ],
  },
  {
    id: "shared",
    title: "Object description",
    intro: "How each participant's object is introduced to Claude (used in both Claude steps, followed by the photo).",
    fields: [
      {
        path: "shared.objectTemplate",
        label: "Object template",
        kind: "code",
        rows: 3,
        help: "Placeholders: {id} (A or B) {name} {desc}",
      },
    ],
  },
  {
    id: "ui",
    title: "Interface texts",
    intro: "Every text participants see on the tool page.",
    fields: [
      { path: "ui.titleStart", label: "Title", kind: "text" },
      { path: "ui.titleAccent", label: "Title (colored part)", kind: "text" },
      { path: "ui.steps.0", label: "Step 1 name", kind: "text" },
      { path: "ui.steps.1", label: "Step 2 name", kind: "text" },
      { path: "ui.steps.2", label: "Step 3 name", kind: "text" },
      { path: "ui.participantLabel", label: "Participant label", kind: "text", help: "Shown as “<label> A” / “<label> B”." },
      { path: "ui.nameLabel", label: "Name field label", kind: "text" },
      { path: "ui.namePlaceholder", label: "Name field placeholder", kind: "text" },
      { path: "ui.objectLabel", label: "Object field label", kind: "text" },
      { path: "ui.objectPlaceholder", label: "Object field placeholder", kind: "textarea", rows: 3 },
      { path: "ui.dropHint", label: "Picture area: main text", kind: "text" },
      { path: "ui.dropSubhint", label: "Picture area: small text", kind: "text" },
      { path: "ui.readyLabel", label: "Ready checkbox", kind: "text" },
      { path: "ui.exploreButton", label: "Button: go to questions", kind: "text" },
      { path: "ui.answerPlaceholder", label: "Answer placeholder", kind: "text" },
      { path: "ui.newQuestionsButton", label: "Button: new questions", kind: "text" },
      { path: "ui.generateButton", label: "Button: generate hybrid", kind: "text" },
      { path: "ui.anotherVersionButton", label: "Button: another version", kind: "text" },
      { path: "ui.loadingQuestions", label: "Loading: questions", kind: "text" },
      { path: "ui.loadingConcept", label: "Loading: concept", kind: "text" },
      { path: "ui.loadingImage", label: "Loading: image", kind: "text" },
    ],
  },
];

const getPath = (obj: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], obj);

function setPath<T>(obj: T, path: string, value: unknown): T {
  const copy = structuredClone(obj);
  const keys = path.split(".");
  let o = copy as Record<string, unknown>;
  keys.slice(0, -1).forEach((k) => (o = o[k] as Record<string, unknown>));
  o[keys.at(-1)!] = value;
  return copy;
}

export default function AdminPage() {
  const [password, setPassword] = useState("");
  const [needPassword, setNeedPassword] = useState(false);
  const [saved, setSaved] = useState<Settings | null>(null);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [models, setModels] = useState<{ claude: { id: string; name: string }[]; gemini: string[] }>({
    claude: [],
    gemini: [],
  });
  const [tab, setTab] = useState("projects");
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const headers = useCallback(
    (): Record<string, string> => ({ "content-type": "application/json", "x-admin-password": password }),
    [password],
  );

  const load = useCallback(async () => {
    const r = await fetch("/api/settings", { headers: headers() });
    if (r.status === 401) {
      setNeedPassword(true);
      if (password) setMsg({ kind: "err", text: "Wrong password." });
      return;
    }
    const s = mergeSettings(await r.json());
    setNeedPassword(false);
    setMsg(null);
    setSaved(s);
    setDraft(s);
    fetch("/api/models", { headers: headers() })
      .then((r) => r.json())
      .then((m) => m.claude && setModels(m))
      .catch(() => {});
  }, [headers, password]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dirty = useMemo(() => JSON.stringify(saved) !== JSON.stringify(draft), [saved, draft]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save() {
    if (!draft) return;
    setSaving(true);
    try {
      const r = await fetch("/api/settings", { method: "PUT", headers: headers(), body: JSON.stringify(draft) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
      const s = mergeSettings(j);
      setSaved(s);
      setDraft(s);
      setMsg({ kind: "ok", text: "Saved. The tool uses the new settings from the next request." });
    } catch (e) {
      setMsg({ kind: "err", text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  }

  function exportJson() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" }));
    a.download = "mediating-hybrids-settings.json";
    a.click();
  }

  async function importJson(file: File) {
    try {
      setDraft(mergeSettings(JSON.parse(await file.text())));
      setMsg({ kind: "ok", text: `Loaded ${file.name}. Review it, then press Save.` });
    } catch {
      setMsg({ kind: "err", text: "That file is not valid settings JSON." });
    }
  }

  if (needPassword) {
    return (
      <main className="admin-login">
        <h1>Settings</h1>
        <p>Enter the admin password (ADMIN_PASSWORD in .env.local).</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            load();
          }}
        >
          <input type="password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="primary" type="submit">Open</button>
        </form>
        {msg && <div className={msg.kind === "err" ? "error" : "okmsg"}>{msg.text}</div>}
      </main>
    );
  }

  if (!draft || !saved) return <main className="loading"><div className="spinner" /></main>;

  const section = SECTIONS.find((s) => s.id === tab)!;
  const changedIn = (s: SectionDef) => s.fields.some((f) => getPath(draft, f.path) !== getPath(saved, f.path));

  return (
    <div className="admin">
      <header>
        <h1>
          {draft.ui.titleStart} <span>{draft.ui.titleAccent}</span> · Settings
        </h1>
        <div className="row">
          <a className="ghost" href="/hybrid" target="_blank" rel="noreferrer">Hybrid tool ↗</a>
          <button className="ghost" onClick={exportJson}>Export</button>
          <button className="ghost" onClick={() => fileRef.current?.click()}>Import</button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importJson(f);
              e.target.value = "";
            }}
          />
          <button className="ghost" disabled={!dirty} onClick={() => setDraft(saved)}>Discard changes</button>
          <button className="primary" disabled={!dirty || saving} onClick={save}>
            {saving ? "Saving…" : dirty ? "Save" : "Saved"}
          </button>
        </div>
      </header>

      <div className="admin-body">
        <nav>
          {SECTIONS.map((s) => (
            <button key={s.id} className={tab === s.id ? "on" : ""} onClick={() => setTab(s.id)}>
              {s.title}
              {changedIn(s) && <span className="dot" title="Unsaved changes" />}
            </button>
          ))}
          <hr />
          <button
            className="danger"
            onClick={() => {
              if (confirm("Reset ALL settings to the defaults? (Nothing is saved until you press Save.)"))
                setDraft(structuredClone(DEFAULT_SETTINGS));
            }}
          >
            Reset everything to defaults
          </button>
        </nav>

        <section className="admin-main">
          {msg && <div className={msg.kind === "err" ? "error" : "okmsg"}>{msg.text}</div>}
          <h2>{section.title}</h2>
          <p className="intro">{section.intro}</p>

          {section.id === "projects" && <ProjectsPanel headers={headers} />}

          {section.fields.map((f) => {
            const value = getPath(draft, f.path);
            const def = getPath(DEFAULT_SETTINGS, f.path);
            const changed = value !== getPath(saved, f.path);
            const set = (v: unknown) => setDraft((d) => setPath(d!, f.path, v));
            return (
              <div className={`field ${changed ? "changed" : ""}`} key={f.path}>
                <div className="field-head">
                  <label htmlFor={f.path}>{f.label}</label>
                  {value !== def && (
                    <button className="link" onClick={() => set(def)}>Reset to default</button>
                  )}
                </div>
                <FieldInput f={f} value={value} set={set} models={models} />
                {f.help && <small>{f.help}</small>}
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}

function FieldInput({
  f,
  value,
  set,
  models,
}: {
  f: FieldDef;
  value: unknown;
  set: (v: unknown) => void;
  models: { claude: { id: string; name: string }[]; gemini: string[] };
}) {
  switch (f.kind) {
    case "textarea":
    case "code":
      return (
        <textarea
          id={f.path}
          className={f.kind === "code" ? "code" : ""}
          rows={f.rows ?? 4}
          value={String(value)}
          onChange={(e) => set(e.target.value)}
        />
      );
    case "number":
      return (
        <input id={f.path} type="number" min={1} max={12} value={Number(value)} onChange={(e) => set(Number(e.target.value))} />
      );
    case "checkbox":
      return (
        <label className="check">
          <input id={f.path} type="checkbox" checked={Boolean(value)} onChange={(e) => set(e.target.checked)} /> On
        </label>
      );
    case "effort":
      return (
        <select id={f.path} value={String(value)} onChange={(e) => set(e.target.value)}>
          {EFFORTS.map((x) => <option key={x}>{x}</option>)}
        </select>
      );
    case "aspect":
      return (
        <select id={f.path} value={String(value)} onChange={(e) => set(e.target.value)}>
          {ASPECTS.map((x) => <option key={x} value={x}>{x || "(model default)"}</option>)}
        </select>
      );
    case "claudeModel": {
      const ids = new Set(CLAUDE_PRESETS.map((p) => p.id));
      const others = models.claude.filter((m) => !ids.has(m.id));
      const known = ids.has(String(value)) || others.some((m) => m.id === value);
      return (
        <>
          <select
            id={f.path}
            value={known ? String(value) : "__custom"}
            onChange={(e) => set(e.target.value === "__custom" ? "" : e.target.value)}
          >
            <optgroup label="Recommended">
              {CLAUDE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </optgroup>
            {others.length > 0 && (
              <optgroup label="Other models on your account">
                {others.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} ({m.id})</option>
                ))}
              </optgroup>
            )}
            <option value="__custom">Custom model id…</option>
          </select>
          {!known && (
            <input
              style={{ marginTop: 8 }}
              value={String(value)}
              placeholder="e.g. claude-sonnet-5"
              onChange={(e) => set(e.target.value)}
            />
          )}
        </>
      );
    }
    case "geminiModel": {
      const listId = `${f.kind}-list`;
      return (
        <>
          <input id={f.path} list={listId} value={String(value)} onChange={(e) => set(e.target.value)} placeholder="model id" />
          <datalist id={listId}>
            {models.gemini.map((m) => <option key={m} value={m} />)}
          </datalist>
        </>
      );
    }
    default:
      return <input id={f.path} value={String(value)} onChange={(e) => set(e.target.value)} />;
  }
}
