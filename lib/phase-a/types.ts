/** Phase A data model. Safe to import from client and server. */

export type Stage = "consent" | "name" | "identity" | "object" | "analysis" | "features" | "done";

export const STAGE_ORDER: Stage[] = ["consent", "name", "identity", "object", "analysis", "features", "done"];

/** Spec step number shown in the admin progress view for each stage. */
export const STAGE_STEP: Record<Stage, string> = {
  consent: "1",
  name: "2",
  identity: "3",
  object: "4–9",
  analysis: "10–15",
  features: "16–17",
  done: "18",
};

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
  /** Parts, materials, textures: where to crop the thumbnail from. */
  box?: Box;
  /** Colours: the swatch. */
  hex?: string;
  /** Served URL of the saved thumbnail (crop or swatch). */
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
  firstAndLastName: string;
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
    analysis: Record<AnalysisKey, string>;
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
}

export const emptyFeatures = (): PhysicalFeatures => ({ parts: [], materials: [], colours: [], textures: [] });

export function emptyParticipant(id: 1 | 2): Participant {
  return {
    participantId: id,
    stage: "consent",
    consentGiven: false,
    firstAndLastName: "",
    culturalIdentity: "",
    object: {
      name: "",
      imageSource: "",
      imageUrlOrData: "",
      imageFile: "",
      imageCredit: null,
      galleryFile: "",
      analysis: { whoUsesIt: "", whenUsed: "", whereUsed: "", howUsed: "", identityMeaning: "", personalMeaning: "" },
      physicalFeatures: emptyFeatures(),
    },
    chat: [],
    phaseACompleted: false,
    updatedAt: new Date().toISOString(),
  };
}

/** Index of the next unanswered analysis question (6 = all answered). */
export const nextAnalysisIndex = (p: Participant) => ANALYSIS_KEYS.findIndex((k) => !p.object.analysis[k].trim());

/** What the participant page receives. */
export interface SessionView {
  project: number;
  participant: Participant;
  partnerName: string;
  partnerStage: Stage;
}

export interface WebImageResult {
  provider: "openverse" | "wikimedia";
  id: string;
  thumbnail: string;
  title: string;
  creator: string;
  license: string;
}
