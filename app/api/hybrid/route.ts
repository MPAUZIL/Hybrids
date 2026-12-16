import { NextResponse } from "next/server";
import { askClaude, objectBlocks, toHttpError, who } from "@/lib/claude";
import { HYBRID_SCHEMA } from "@/lib/prompts";
import { fill, type Settings } from "@/lib/settings-defaults";
import { loadSettings } from "@/lib/settings-store";
import { parseObjects } from "@/lib/validate";
import type { Hybrid, Objects, Question } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

function transcript(cfg: Settings["hybrid"], objects: Objects, questions: Question[], answers: Record<string, string>) {
  return questions
    .map((q, i) => {
      const users = q.to === "both" ? (["A", "B"] as const) : [q.to];
      const a = users
        .map((u) => `  ${who(objects, u)}: ${(answers[`${i}-${u}`] || "").trim() || cfg.noAnswerText}`)
        .join("\n");
      return fill(cfg.transcriptItemTemplate, { n: i + 1, to: q.to, question: q.question, answers: a });
    })
    .join("\n\n");
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const objects = parseObjects(body.objects);
    const questions: Question[] = Array.isArray(body.questions) ? body.questions.slice(0, 20) : [];
    const answers: Record<string, string> = body.answers && typeof body.answers === "object" ? body.answers : {};
    const { shared, hybrid: cfg } = await loadSettings();
    const hybrid = await askClaude<Hybrid>({
      model: cfg.model,
      effort: cfg.effort,
      system: cfg.system,
      schema: HYBRID_SCHEMA,
      content: [
        ...objectBlocks(objects, shared.objectTemplate),
        {
          type: "text",
          text: fill(cfg.userTemplate, {
            transcript: transcript(cfg, objects, questions, answers),
            nameA: who(objects, "A"),
            nameB: who(objects, "B"),
          }),
        },
      ],
    });
    return NextResponse.json(hybrid);
  } catch (e) {
    const { status, message } = toHttpError(e);
    return NextResponse.json({ error: message }, { status });
  }
}
