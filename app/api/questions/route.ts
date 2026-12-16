import { NextResponse } from "next/server";
import { askClaude, objectBlocks, toHttpError, who } from "@/lib/claude";
import { QUESTIONS_SCHEMA } from "@/lib/prompts";
import { fill } from "@/lib/settings-defaults";
import { loadSettings } from "@/lib/settings-store";
import { parseObjects } from "@/lib/validate";
import type { Question } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: Request) {
  try {
    const objects = parseObjects((await req.json()).objects);
    const { shared, questions: cfg } = await loadSettings();
    const out = await askClaude<{ questions: Question[] }>({
      model: cfg.model,
      effort: cfg.effort,
      system: cfg.system,
      schema: QUESTIONS_SCHEMA,
      content: [
        ...objectBlocks(objects, shared.objectTemplate),
        {
          type: "text",
          text: fill(cfg.userTemplate, { count: cfg.count, nameA: who(objects, "A"), nameB: who(objects, "B") }),
        },
      ],
    });
    return NextResponse.json(out);
  } catch (e) {
    const { status, message } = toHttpError(e);
    return NextResponse.json({ error: message }, { status });
  }
}
