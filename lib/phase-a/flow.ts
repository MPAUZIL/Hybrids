/** Server-side state machine for steps 1–14. The participant page only sends actions; the server decides what comes next. */
import path from "path";
import { promises as fs } from "fs";
import { loadSettings } from "../settings-store";
import {
  imagesDir,
  imageUrl,
  readProject,
  removeParticipantImages,
  safeFileName,
  updateParticipant,
} from "./store";
import {
  countBlanks,
  emptyParticipant,
  type ChatMessage,
  type Participant,
  type Project,
  type SessionView,
  type Stage,
} from "./types";

export class FlowError extends Error {}

const say = (p: Participant, from: ChatMessage["from"], text: string) =>
  p.chat.push({ from, text, stage: p.stage, at: new Date().toISOString() });

export function view(project: Project, pid: 1 | 2, partnerFallback: string): SessionView {
  const partner = project.participants[2 - pid];
  return {
    project: project.serial,
    participant: project.participants[pid - 1],
    partnerName: partner.firstAndLastName.trim() || partnerFallback,
    partnerStage: partner.stage,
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
  | { action: "answer"; text: string }
  | { action: "confirmObject"; name: string }
  | { action: "story"; text: string }
  | { action: "finish" };

export async function runAction(n: number, pid: 1 | 2, a: Action): Promise<Project> {
  const { phaseA: t } = await loadSettings();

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
        say(p, "bot", t.nameQuestion);
        return;

      case "answer": {
        const text = required(a.text);
        if (p.stage === "name") {
          say(p, "user", text);
          p.firstAndLastName = text.slice(0, 200);
          p.stage = "identity";
          say(p, "bot", t.identityQuestion);
        } else if (p.stage === "identity") {
          say(p, "user", text);
          p.culturalIdentity = text;
          p.stage = "object";
          say(p, "bot", t.objectIntro);
        } else if (p.stage === "analysis") {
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
        // Give the image its final, readable name: <object_name>_p<id>.jpg
        const ext = path.extname(p.object.imageFile) || ".jpg";
        const finalName = `${safeFileName(name)}_p${pid}${ext}`;
        if (finalName !== p.object.imageFile) {
          await fs.rename(path.join(imagesDir(n), p.object.imageFile), path.join(imagesDir(n), finalName));
          p.object.imageFile = finalName;
        }
        p.object.imageUrlOrData = imageUrl(n, finalName);
        p.object.name = name;
        say(p, "bot", t.confirmText);
        say(p, "user", name);
        p.stage = "story";
        say(p, "bot", t.storyQuestion);
        return;
      }

      case "story": {
        // Step 10: the participant fills in the blanks of Claude's draft (and may change anything else).
        expect("story");
        const text = required(a.text);
        const story = (p.object.story ??= { draft: "", text: "" });
        if (!story.draft) throw new FlowError("The example story isn't ready yet.");
        const norm = (s: string) => s.replace(/\s+/g, " ").trim();
        if (norm(text) === norm(story.draft)) throw new FlowError(t.storyUnchanged);
        if (countBlanks(text) > 0) throw new FlowError(t.storyBlanksLeft);
        story.text = text;
        say(p, "user", text);
        p.stage = "analysis";
        say(p, "bot", t.meaningQuestion);
        return;
      }

      case "finish":
        expect("features");
        if (!p.object.physicalFeatures.parts.length && !p.object.physicalFeatures.colours.length)
          throw new FlowError("The table isn't ready yet.");
        p.stage = "done";
        p.phaseACompleted = true;
        return;

      default:
        throw new FlowError("Unknown action.");
    }
  });
}

export async function getView(n: number, pid: 1 | 2) {
  const [project, { phaseA }] = await Promise.all([readProject(n), loadSettings()]);
  return view(project, pid, phaseA.partnerFallback);
}
