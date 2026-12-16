import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Tells the page which keys are configured (never the keys themselves). */
export function GET() {
  return NextResponse.json({
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
    gemini: Boolean(process.env.GEMINI_API_KEY),
  });
}
