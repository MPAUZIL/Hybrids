import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/settings-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Lists the Claude models and Gemini image models the configured keys can use. */
export async function GET(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Wrong admin password." }, { status: 401 });

  const claude: { id: string; name: string }[] = [];
  const gemini: string[] = [];

  if (process.env.ANTHROPIC_API_KEY) {
    try {
      for await (const m of new Anthropic().models.list()) claude.push({ id: m.id, name: m.display_name });
    } catch {}
  }
  if (process.env.GEMINI_API_KEY) {
    try {
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", {
        headers: { "x-goog-api-key": process.env.GEMINI_API_KEY },
      });
      const j = await r.json();
      for (const m of j.models || []) {
        const id = String(m.name).replace("models/", "");
        if (/image/i.test(id) && /gemini|imagen/i.test(id) && (m.supportedGenerationMethods || []).includes("generateContent"))
          gemini.push(id);
      }
    } catch {}
  }
  return NextResponse.json({ claude, gemini });
}
