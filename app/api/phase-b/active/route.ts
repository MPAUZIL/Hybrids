import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/phase-a/http";
import { parseProjectNumber } from "@/lib/phase-a/store";
import { getActiveProject, setActiveProject } from "@/lib/phase-b/screen";
import { isAdmin } from "@/lib/settings-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ project: await getActiveProject() });
}

/** Admin: put a project on the shared screen. Body: { project: N } or { project: null } to clear it (waiting screen). */
export async function POST(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Wrong admin password." }, { status: 401 });
  try {
    const body = await req.json();
    const project = body.project === null ? null : parseProjectNumber(body.project);
    await setActiveProject(project);
    return NextResponse.json({ project });
  } catch (e) {
    return errorResponse(e);
  }
}
