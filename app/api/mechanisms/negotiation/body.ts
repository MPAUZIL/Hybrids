import type { Axis } from "@/lib/mechanisms/negotiation";
import type { Params } from "@/lib/mechanisms/types";

const text = (v: unknown, max: number) => String(v ?? "").slice(0, max);

/** The qualities as the browser keeps them (the analysis stays in the browser). */
export function parseAxes(v: unknown): Axis[] {
  return (Array.isArray(v) ? v : []).slice(0, 16).map((a: Axis) => ({
    key: text(a?.key, 40),
    label: text(a?.label, 40),
    A: { label: text(a?.A?.label, 60), detail: text(a?.A?.detail, 400) },
    B: { label: text(a?.B?.label, 60), detail: text(a?.B?.detail, 400) },
  }));
}

export const parseParams = (v: unknown): Params => (v && typeof v === "object" ? (v as Params) : {});
export const parseImage = (v: unknown) => (typeof v === "string" && v.startsWith("data:image/") ? v : undefined);
