/** Server-side state machine for steps 1–14. The participant page only sends actions; the server decides what comes next. */
import path from "path";
import { fill } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import {
  imageUrl,
  readProject,
  removeParticipantImages,
  renameImage,
  safeFileName,
  updateParticipant,
} from "./store";
import { currentTheme } from "./theme";
import {
  emptyParticipant,
  type ChatMessage,
  type Participant,
  type Project,
  type SessionView,
  type Stage,
  shownName,
  storyLines,
} from "./types";

export class FlowError extends Error {}

const say = (p: Participant, from: ChatMessage["from"], text: string) =>
  p.chat.push({ from, text, stage: p.stage, at: new Date().toISOString() });

export function view(project: Project, pid: 1 | 2, partnerFallback: string, theme: string): SessionView {
  const partner = project.participants[2 - pid];
  return {
    project: project.serial,
    participant: project.participants[pid - 1],
    partnerName: shownName(partner) || partnerFallback,
    partnerStage: partner.stage,
    theme,
  };
}

const required = (text: unknown) => {
  const t = typeof text === "string" ? text.trim().slice(0, 2000) : "";
  if (!t) throw new FlowError("Please write an answer first.");
  return t;
};

export type Action =
  | { action: "consent" }
  | { action: "decline" }
  | { action: "details"; firstName: string; lastName?: string; culturalIdentity: string }
  | { action: "answer"; text: string }
  | { action: "confirmObject"; name: string; /** The theme on the participant's screen. */ theme?: string }
  | { action: "story"; lines: string[] }
  | { action: "finish" };

export async function runAction(n: number, pid: 1 | 2, a: Action): Promise<Project> {
  const [{ phaseA: t }, theme] = await Promise.all([loadSettings(), currentTheme()]);

  if (a.action === "decline") {
    await removeParticipantImages(n, pid);
    return updateParticipant(n, pid, (p, project) => {
      project.participants[pid - 1] = emptyParticipant(pid);
    });
  }

  return updateParticipant(n, pid, async (p) => {
    const expect = (...stages: Stage[]) => {
      if (!stages.includes(p.stage)) throw new FlowError("That doesn’t fit the current step. Please reload the page.");
    };

    switch (a.action) {
      case "consent":
        expect("consent");
        p.consentGiven = true;
        p.stage = "name";
        return;

      case "details": {
        // Steps 2–3: one form. The last name may stay empty.
        expect("name", "identity");
        const line = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 100) : "");
        const firstName = line(a.firstName);
        const identity = typeof a.culturalIdentity === "string" ? a.culturalIdentity.trim().slice(0, 2000) : "";
        if (!firstName || !identity) throw new FlowError(t.detailsMissing);
        p.firstName = firstName;
        p.lastName = line(a.lastName);
        delete p.firstAndLastName;
        p.culturalIdentity = identity;
        p.stage = "object";
        return;
      }

      case "answer": {
        const text = required(a.text);
        if (p.stage === "analysis") {
          // Step 11: the only question left after the story.
          say(p, "user", text);
          p.object.analysis.personalMeaning = text;
          p.stage = "features";
        } else {
          throw new FlowError("This step doesn't take a typed answer.");
        }
        return;
      }

      case "confirmObject": {
        expect("object");
        const name = required(a.name).slice(0, 120);
        if (!p.object.imageFile) throw new FlowError("Please choose a picture first.");
        if ((a.theme ?? "") !== theme) throw new FlowError("The guidance has just changed. Please read it again before you confirm.");
        p.object.sharedTheme = theme;
        // Give the image its final, readable name: <object_name>_p<id>.jpg
        const ext = path.extname(p.object.imageFile) || ".jpg";
        const finalName = `${safeFileName(name)}_p${pid}${ext}`;
        if (finalName !== p.object.imageFile) {
          await renameImage(n, p.object.imageFile, finalName);
          p.object.imageFile = finalName;
        }
        p.object.imageUrlOrData = imageUrl(n, finalName);
        p.object.name = name;
        say(p, "bot", theme ? fill(t.objectThemeGuide, { theme }) : t.objectGuide);
        say(p, "bot", t.objectIntro);
        say(p, "bot", t.confirmText);
        say(p, "user", name);
        p.stage = "story";
        say(p, "bot", t.storyQuestion);
        return;
      }

      case "story": {
        // Step 10: one line per opening; at least one must be continued. Lines left with only the opening are dropped.
        expect("story");
        const story = (p.object.story ??= { openings: [], text: "" });
        if (!story.openings?.length) throw new FlowError("The opening words aren't ready yet.");
        const lines = storyLines(a.lines, story.openings);
        if (!lines.length) throw new FlowError(t.storyEmpty);
        const text = lines.join("\n");
        story.text = text;
        say(p, "user", text);
        p.stage = "analysis";
        say(p, "bot", t.meaningQuestion);
        return;
      }

      case "finish":
        expect("features");
        if (!Object.values(p.object.physicalFeatures).some((l) => l.length))
          throw new FlowError("Please keep at least one label.");
        p.stage = "done";
        p.phaseACompleted = true;
        return;

      default:
        throw new FlowError("Unknown action.");
    }
  });
}

export async function getView(n: number, pid: 1 | 2) {
  const [project, { phaseA }, theme] = await Promise.all([readProject(n), loadSettings(), currentTheme()]);
  return view(project, pid, phaseA.partnerFallback, theme);
}
