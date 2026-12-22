import { NextResponse } from "next/server";
import { toHttpError } from "@/lib/claude";
import { GeminiError } from "@/lib/gemini";
import type { Side } from "@/lib/mechanisms/types";

export function errorResponse(e: unknown) {
  if (e instanceof GeminiError) return NextResponse.json({ error: e.message }, { status: e.status });
  const { status, message } = toHttpError(e);
  return NextResponse.json({ error: message }, { status });
}

export function parseIds(v: unknown): Record<Side, string> {
  const o = v as Record<string, unknown> | null;
  const a = String(o?.A || ""), b = String(o?.B || "");
  if (!a || !b) throw new Error("Choose two objects.");
  return { A: a, B: b };
}
