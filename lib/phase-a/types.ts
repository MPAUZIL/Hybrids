/** Phase A data model. Safe to import from client and server. */
import type { HybridObject, MechanismVisit, Product, Storyboard } from "../phase-b/types";

export type Stage = "consent" | "name" | "identity" | "object" | "story" | "analysis" | "features" | "done";

export const STAGE_ORDER: Stage[] = ["consent", "name", "identity", "object", "story", "analysis", "features", "done"];

/** Spec step number shown in the admin progress view for each stage. */
export const STAGE_STEP: Record<Stage, string> = {
  consent: "A1",
  name: "A2–A3", // one form for both steps
  identity: "A2–A3", // only projects saved when the two were separate questions; they see the form too
  object: "A4–A9",
  story: "A10–A11", // one form for both steps
  analysis: "A10–A11", // only projects saved when the story and A11 were separate; they see the form too
  features: "A12–A13",
  done: "A14",
};

/** Steps A10–A11: the five questions about the object. The first four are the same as in step B4. */
export const ANSWER_KEYS = ["why", "who", "where", "when", "memory"] as const;
export type AnswerKey = (typeof ANSWER_KEYS)[number];
export type ObjectAnswers = Record<AnswerKey, string>;
/** The answers the shared screen and Method 4 may use. The memory (step A11) is the participant's own to tell. */
export const SHARED_ANSWER_KEYS = ["why", "who", "where", "when"] as const satisfies readonly AnswerKey[];

/** Longest answer, and from how many words the counter shows. */
export const ANSWER_MAX_WORDS = 50;
export const ANSWER_COUNT_FROM = 40;
export const countWords = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** Answer fields of projects saved before the five questions: the last one with the short story, or all six before that. */
export const ANALYSIS_KEYS = [
  "whoUsesIt",
  "whenUsed",
  "whereUsed",
  "howUsed",
  "identityMeaning",
  "personalMeaning",
] as const;
export type AnalysisKey = (typeof ANALYSIS_KEYS)[number];

/** Box in 0–1000 coordinates of the object image: [x0, y0, x1, y1]. */
export type Box = [number, number, number, number];

export interface Feature {
  label: string;
  /** Where the label's arrow points on the studio picture, in 0–1000 of its width/height: [x, y]. */
  point?: [number, number];
  /** Older projects: crop box for the table thumbnail. */
  box?: Box;
  /** Colours: the swatch. */
  hex?: string;
  /** Older projects: served URL of the saved thumbnail. */
  thumbnailUrl?: string;
}

export const FEATURE_CATEGORIES = ["parts", "materials", "colours", "textures"] as const;
export type FeatureCategory = (typeof FEATURE_CATEGORIES)[number];
export type PhysicalFeatures = Record<FeatureCategory, Feature[]>;

export interface ImageCredit {
  title: string;
  creator: string;
  license: string;
  licenseUrl: string;
  sourceUrl: string;
  provider: string;
}

export interface ChatMessage {
  from: "bot" | "user";
  text: string;
  stage: Stage;
  at: string;
}

export interface Participant {
  participantId: 1 | 2;
  stage: Stage;
  consentGiven: boolean;
  firstName?: string;
  /** Optional: not every culture has one. */
  lastName?: string;
  /** Projects saved when the name was one question; it can't be split reliably. */
  firstAndLastName?: string;
  culturalIdentity: string;
  object: {
    name: string;
    imageSource: "" | "upload" | "gallery" | "web_search";
    /** Served URL of the selected image (for the preview and the export). */
    imageUrlOrData: string;
    /** File name inside data/project_N/images/ */
    imageFile: string;
    imageCredit: ImageCredit | null;
    /** Original gallery file name when chosen from the gallery. */
    galleryFile: string;
    /** Step A4: the shared theme they were given when they confirmed the object ("" = the usual guidance; missing in earlier projects). */
    sharedTheme?: string;
    /** When the participant confirmed the upload rights statement (uploads only; ISO time). */
    uploadRightsConfirmedAt?: string;
    /** Step 12a: the studio picture Gemini made (or the participant's own photo if that failed). */
    rendering?: { file: string; url: string; source: "gemini" | "original"; note?: string; w: number; h: number; /** Colour of the picture's edges, used for the label margins. */ bg?: string };
    /** Steps A10–A11. */
    answers?: ObjectAnswers;
    /** Only in earlier projects: the short story and the opening words Claude suggested for it (or a whole draft). */
    story?: { openings?: string[]; draft?: string; text: string };
    /** Only in earlier projects. */
    analysis?: Partial<Record<AnalysisKey, string>>;
    physicalFeatures: PhysicalFeatures;
  };
  chat: ChatMessage[];
  phaseACompleted: boolean;
  updatedAt: string;
}

export interface Project {
  projectId: string; // "project_N"
  serial: number;
  createdAt: string;
  participants: [Participant, Participant];
  /** Phase B on the shared screen: when each step started and ended, the objects they made and chose (B3) and their storyboard (B4). */
  phaseB?: { steps: Partial<Record<PhaseBStep, { startedAt: string; completedAt?: string }>>; products?: Product[]; mechanismVisits?: MechanismVisit[]; hybrid?: HybridObject; storyboard?: Storyboard };
}

/** Phase B steps in order. After the last one the shared screen shows a placeholder until more are specified. */
export const PHASE_B_STEPS = ["B1", "B2", "B3", "B4"] as const;
export type PhaseBStep = (typeof PHASE_B_STEPS)[number];

export const emptyFeatures = (): PhysicalFeatures => ({ parts: [], materials: [], colours: [], textures: [] });

export function emptyParticipant(id: 1 | 2): Participant {
  return {
    participantId: id,
    stage: "consent",
    consentGiven: false,
    firstName: "",
    lastName: "",
    culturalIdentity: "",
    object: {
      name: "",
      imageSource: "",
      imageUrlOrData: "",
      imageFile: "",
      imageCredit: null,
      galleryFile: "",
      uploadRightsConfirmedAt: "",
      physicalFeatures: emptyFeatures(),
    },
    chat: [],
    phaseACompleted: false,
    updatedAt: new Date().toISOString(),
  };
}

/** The questions behind the old answer fields. */
export const LEGACY_QUESTIONS: Record<AnalysisKey, string> = {
  whoUsesIt: "Who uses this object?",
  whenUsed: "When is it used? (time of day, time of year, or how often)",
  whereUsed: "Where is it used?",
  howUsed: "How is it used?",
  identityMeaning: "What does this object say about your identity?",
  personalMeaning: "Why is it meaningful to you?",
};

/** The request above the short story in earlier projects. */
export const LEGACY_STORY_QUESTION =
  "Think of a time this object is used. Here are three beginnings to help you remember. Continue one or more of them with your own memory: who, where, when. You can also change the opening words.";

/** What the participant told about the object, without the memory: the four answers, or the story of an earlier project. */
export function sharedAnswers({ answers, story }: Participant["object"], questions: Record<AnswerKey, string>): { q: string; a: string }[] {
  if (answers) return SHARED_ANSWER_KEYS.map((k) => ({ q: questions[k], a: answers[k] }));
  return story?.text.trim() ? [{ q: "", a: story.text.trim() }] : [];
}

/** The name others may see (the partner's phone and the shared screen): the first name only. Older projects have just the name as it was written. */
export const shownName = (p: Participant) => p.firstName || p.firstAndLastName?.trim() || "";
/** For the admin page and the export only. */
export const fullName = (p: Participant) => (p.firstName ? [p.firstName, p.lastName].filter(Boolean).join(" ") : p.firstAndLastName?.trim() || "");

export interface SharedTheme {
  on: boolean;
  /** Kept while the switch is off, for the next time. */
  theme: string;
}

/** What the participant page receives. */
export interface SessionView {
  project: number;
  participant: Participant;
  partnerName: string;
  partnerStage: Stage;
  /** Step A4: the shared theme, or "" for the usual guidance. */
  theme: string;
}

export interface WebImageResult {
  provider: "openverse" | "wikimedia";
  id: string;
  thumbnail: string;
  title: string;
  creator: string;
  license: string;
}
