import { NextResponse } from "next/server";
import { toHttpError } from "../claude";
import { FlowError } from "./flow";
import { NotFoundError } from "./store";

/** Maps any thrown error to a JSON response with a message participants can read. */
export function errorResponse(e: unknown) {
  if (e instanceof NotFoundError) return NextResponse.json({ error: e.message }, { status: 404 });
  if (e instanceof FlowError) return NextResponse.json({ error: e.message }, { status: 409 });
  const { status, message } = toHttpError(e);
  return NextResponse.json({ error: message }, { status });
}
