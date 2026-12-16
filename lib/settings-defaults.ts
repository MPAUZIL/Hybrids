/** Everything the /admin page can change. Safe to import from client and server. */

export type Effort = "default" | "low" | "medium" | "high" | "xhigh" | "max";

export interface Settings {
  ui: {
    titleStart: string;
    titleAccent: string;
    steps: [string, string, string];
    participantLabel: string;
    nameLabel: string;
    namePlaceholder: string;
    objectLabel: string;
    objectPlaceholder: string;
    dropHint: string;
    dropSubhint: string;
    readyLabel: string;
    exploreButton: string;
    newQuestionsButton: string;
    generateButton: string;
    anotherVersionButton: string;
    answerPlaceholder: string;
    loadingQuestions: string;
    loadingConcept: string;
    loadingImage: string;
  };
  shared: {
    /** How each object is described to Claude. Placeholders: {id} {name} {desc} */
    objectTemplate: string;
  };
  questions: {
    model: string;
    effort: Effort;
    count: number;
    system: string;
    /** Placeholders: {count} {nameA} {nameB} */
    userTemplate: string;
  };
  hybrid: {
    model: string;
    effort: Effort;
    system: string;
    /** Placeholders: {transcript} {nameA} {nameB} */
    userTemplate: string;
    /** How each question/answer is written into {transcript}. Placeholders: {n} {to} {question} {answers} */
    transcriptItemTemplate: string;
    noAnswerText: string;
  };
  image: {
    model: string;
    /** Placeholders: {image_prompt} {title} {concept} */
    promptTemplate: string;
    sendPhotos: boolean;
    aspectRatio: string; // "" = model default
  };
}

export const DEFAULT_SETTINGS: Settings = {
  ui: {
    titleStart: "Mediating",
    titleAccent: "Hybrids",
    steps: ["1 · Objects", "2 · Connect", "3 · Hybrid"],
    participantLabel: "Participant",
    nameLabel: "Your name (optional)",
    namePlaceholder: "Name",
    objectLabel: "Your identity object",
    objectPlaceholder:
      "What is the object? Why does it represent who you are? Where does it come from, what does it do, what does it mean to you?",
    dropHint: "Drop, click, or paste a picture",
    dropSubhint: "Ctrl+V pastes into the panel you last touched",
    readyLabel: "I'm ready",
    exploreButton: "Both ready → Explore connections",
    newQuestionsButton: "New questions",
    generateButton: "Generate the hybrid →",
    anotherVersionButton: "Generate another version",
    answerPlaceholder: "Answer…",
    loadingQuestions: "Looking at both objects and thinking of questions…",
    loadingConcept: "Weaving the answers into one concept…",
    loadingImage: "Generating the hybrid image…",
  },
  shared: {
    objectTemplate: "Object of {id} ({name}): {desc}",
  },
  questions: {
    model: "claude-opus-5-5",
    effort: "medium",
    count: 6,
    system: `You facilitate a co-design workshop where two people each bring an "identity object" — a thing that represents who they are — and together imagine one hybrid object that joins them.
Look carefully at both pictures and descriptions. Write questions that help the pair discover how the two objects could connect: shared or clashing materials, forms, functions, gestures of use, memories, cultures, values, places, senses, and what each person would want to keep or give up.
Mix questions addressed to A, to B, and to both. Questions to one person should invite them to engage with the OTHER person's object. Make every question specific to these two objects, short (one sentence), open, and playful. Give 2–4 short answer suggestions per question (a few words each) to spark ideas. Reply in the language the participants wrote in.`,
    userTemplate: 'Write {count} questions. A is "{nameA}", B is "{nameB}".',
  },
  hybrid: {
    model: "claude-opus-5-5",
    effort: "medium",
    system: `You turn a two-person co-design conversation into one hybrid object.
Use both objects and every answer. The hybrid must clearly carry recognizable traits of BOTH objects and reflect what the participants said they want to keep, share, or transform.
Return: a short evocative title; a concept of 3–5 sentences explaining how the hybrid joins the two people's identities (write it in the participants' language); and an image_prompt in English for an image model that will also receive both photos — describe one single physical object, its materials, form, details, and how elements from photo 1 and photo 2 are merged, plus setting, lighting, and a photographic, product-shot style. No text or labels in the image.`,
    userTemplate: "Conversation:\n\n{transcript}",
    transcriptItemTemplate: "Q{n} (to {to}): {question}\n{answers}",
    noAnswerText: "(no answer)",
  },
  image: {
    model: "", // empty = GEMINI_IMAGE_MODEL from .env.local, else gemini-2.5-flash-image
    promptTemplate:
      "Create one photorealistic image of a single hybrid object that merges the object in the first photo with the object in the second photo.\n\n{image_prompt}",
    sendPhotos: true,
    aspectRatio: "",
  },
};

/** Deep-merges saved values over defaults so new fields always have a value. */
export function mergeSettings(saved: unknown): Settings {
  const merge = (def: unknown, val: unknown): unknown => {
    if (Array.isArray(def)) return Array.isArray(val) && val.length === def.length ? val : def;
    if (def && typeof def === "object") {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(def)) out[k] = merge((def as never)[k], (val as never)?.[k]);
      return out;
    }
    return typeof val === typeof def ? val : def;
  };
  return merge(DEFAULT_SETTINGS, saved) as Settings;
}

/** Replaces {placeholders}; unknown ones are left as they are. */
export function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (m, k) => (k in values ? String(values[k]) : m));
}
