/** Phase B step B4 (storyboard) data model. Safe to import from client and server. */

export const TOPICS = ["why", "who", "where", "when"] as const;
export type Topic = (typeof TOPICS)[number];
export type Answers = Record<Topic, string>;

export const PANEL_COUNT = 6;
export const MAX_ANSWER = 2000;
/** Rounds of follow-up questions; each round asks at most one question per answer. */
export const MAX_ROUNDS = 2;

/** The hybrid object the pair made and chose, copied into the project. */
export interface HybridObject {
  name: string;
  imageFile: string;
  description: string;
  mechanism: string;
  /** Its id in the bank of products (step B3); in older projects, a folder in data/hybrids/. */
  sourceId: string;
  setAt: string;
}

/** Step B3: an object the pair approved in one of the mechanisms. */
export interface Product {
  id: number;
  mechanism: string;
  name: string;
  namedBy: "participants" | "Claude" | "";
  description: string;
  imageFile: string;
  createdAt: string;
  /** What the mechanism found in the two objects. */
  analysis: unknown;
  chosenVersion: string;
  /** Everything made in the same work, with its settings. `source` is what it was made from (the box, the strips or the pile). */
  versions: { id: string; label: string; title: string; description: string; params: Record<string, string | number>; idea: string; file: string; source?: string; error?: string }[];
  /** Given by the browser, so that a double click saves one product. */
  request: string;
}

/** One entry into a mechanism. `closedAt` is missing when the page was reloaded or closed meanwhile. */
export interface MechanismVisit {
  mechanism: string;
  openedAt: string;
  closedAt?: string;
  productId?: number;
}

/** What the shared screen receives for step B3. */
export interface B3View {
  methods: { id: string; name: string; principle: string }[];
  products: { id: number; name: string; description: string; method: string; url: string }[];
}

export interface FollowUp {
  id: string;
  topic: Topic;
  round: number;
  question: string;
  answer: string;
  skipped: boolean;
  askedAt: string;
  answeredAt?: string;
}

export interface Revision {
  id: string;
  /** Version the pair was looking at. */
  basedOn: number;
  text: string;
  /** Claude's one clarifying question, when the request wasn't clear, and the pair's reply. */
  question?: string;
  reply?: string;
  status: "working" | "clarify" | "done" | "failed" | "cancelled";
  at: string;
  resultVersion?: number;
}

export interface Panel {
  role: string;
  title: string;
  caption: string;
  visual: string;
  imageFile: string;
  imageStatus: "pending" | "ready" | "failed";
  drawnAt?: string;
}

export interface BoardVersion {
  id: number;
  createdAt: string;
  basedOn?: number;
  revisionId?: string;
  /** Panels (1–6) that differ from the version it is based on. */
  changed: number[];
  /** Fixed descriptions sent with every drawing, so the six pictures belong together. */
  setting: string;
  characters: string;
  /** Picture of the recurring people on a plain background, sent with every drawing so they stay the same. */
  peopleFile?: string;
  panels: Panel[];
}

export type JobKind = "ask" | "write" | "revise";

export interface Storyboard {
  stage: "answers" | "followups" | "board";
  /** What is typed but not sent yet. */
  drafts: { answers?: Partial<Answers>; replies?: Record<string, { text: string; skipped: boolean }>; revision?: string; reply?: string };
  /** The four answers as first sent. */
  initialAnswers?: Answers;
  /** The four answers the storyboard was made from (they can be edited until then). */
  answers?: Answers;
  answeredAt?: string;
  followUps: FollowUp[];
  revisions: Revision[];
  versions: BoardVersion[];
  currentVersion?: number;
  approvedVersion?: number;
  approvedAt?: string;
  /** Text job in progress; if the server restarts meanwhile it counts as failed. */
  job?: { kind: JobKind; startedAt: string };
  error?: { kind: JobKind; message: string; at: string };
}

export const emptyStoryboard = (): Storyboard => ({ stage: "answers", drafts: {}, followUps: [], revisions: [], versions: [] });

/** What the shared screen receives for step B4. */
export interface B4View {
  hybrid: { name: string; url: string } | null;
  stage: Storyboard["stage"];
  busy: JobKind | null;
  failed: JobKind | null;
  drawing: boolean;
  answers: Answers;
  followUps: (Pick<FollowUp, "id" | "topic" | "round" | "question" | "answer" | "skipped"> & { open: boolean })[];
  revision: string;
  /** The clarifying question waiting for a reply. */
  clarify: { question: string; request: string; reply: string } | null;
  current: number | null;
  versions: { id: number; changed: number[]; panels: { role: string; title: string; caption: string; visual: string; url: string; status: Panel["imageStatus"] }[] }[];
}
