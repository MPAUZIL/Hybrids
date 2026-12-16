import Anthropic from "@anthropic-ai/sdk";
import { fill, type Effort } from "./settings-defaults";
import type { Objects, UserId } from "./types";

/** Models that accept server-side refusal fallbacks with `fallbacks: "default"`. */
const FALLBACK_MODELS = new Set([
  "claude-opus-5-5",
  "claude-opus-5",
  "claude-sonnet-5-5",
  "claude-fable-5-2",
  "claude-fable-5-1",
]);

let client: Anthropic | null = null;
function getClient() {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new ConfigError("ANTHROPIC_API_KEY is missing. Add it to .env.local and restart the server.");
  }
  client ??= new Anthropic(); // reads ANTHROPIC_API_KEY
  return client;
}

export class ConfigError extends Error {}

export const who = (objects: Objects, u: UserId) => objects[u].name.trim() || `Participant ${u}`;

function dataUrlParts(dataUrl: string) {
  const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(dataUrl);
  if (!m) throw new Error("Invalid image data.");
  return { media_type: m[1] as "image/jpeg" | "image/png" | "image/webp" | "image/gif", data: m[2] };
}

/** Text + image blocks describing both objects. */
export function objectBlocks(objects: Objects, template: string): Anthropic.ContentBlockParam[] {
  return (["A", "B"] as const).flatMap((u) => [
    { type: "text" as const, text: fill(template, { id: u, name: who(objects, u), desc: objects[u].desc.trim() }) },
    { type: "image" as const, source: { type: "base64" as const, ...dataUrlParts(objects[u].img) } },
  ]);
}

/** One Claude call that returns JSON matching `schema`. */
export async function askClaude<T>(opts: {
  model: string;
  effort: Effort;
  system: string;
  content: Anthropic.ContentBlockParam[];
  schema: Record<string, unknown>;
}): Promise<T> {
  const params: Record<string, unknown> = {
    model: opts.model,
    max_tokens: 16000,
    output_config: {
      ...(opts.effort !== "default" && { effort: opts.effort }),
      format: { type: "json_schema", schema: opts.schema },
    },
    system: opts.system,
    messages: [{ role: "user", content: opts.content }],
  };
  if (FALLBACK_MODELS.has(opts.model)) {
    params.betas = ["server-side-fallback-2026-07-01"];
    params.fallbacks = "default";
  }
  // Cast: keeps compiling even if the installed SDK's types lag behind newer request fields.
  const res = (await getClient().beta.messages.create(params as never)) as Anthropic.Beta.BetaMessage;

  if (res.stop_reason === "refusal") {
    throw new Error("Claude declined this request. Try rephrasing the descriptions.");
  }
  if (res.stop_reason === "max_tokens") {
    throw new Error("Claude's answer was cut off. Try fewer questions or a shorter prompt.");
  }
  const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  return JSON.parse(text) as T;
}

/** Turns any error into a status code and a message that is safe to show participants. */
export function toHttpError(e: unknown): { status: number; message: string } {
  if (e instanceof ConfigError) return { status: 500, message: e.message };
  if (e instanceof Anthropic.AuthenticationError)
    return { status: 500, message: "The Anthropic API key was rejected. Check ANTHROPIC_API_KEY in .env.local." };
  if (e instanceof Anthropic.RateLimitError)
    return { status: 429, message: "Too many requests right now. Wait a moment and try again." };
  if (e instanceof Anthropic.APIError) return { status: 502, message: `Claude API error: ${e.message}` };
  return { status: 500, message: e instanceof Error ? e.message : String(e) };
}
