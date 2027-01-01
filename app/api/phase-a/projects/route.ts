import os from "os";
import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/phase-a/http";
import { createProject, listProjectNumbers, readProject } from "@/lib/phase-a/store";
import { fullName, STAGE_STEP } from "@/lib/phase-a/types";
import { setActiveProject } from "@/lib/phase-b/screen";
import { isAdmin } from "@/lib/settings-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Addresses of this computer on the local network, so phones on the same Wi-Fi can open the links. */
function lanAddresses() {
  if (process.env.VERCEL) return [];
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === "IPv4" && !i.internal && !i.address.startsWith("169.254."))
    .map((i) => i!.address);
}

export async function GET(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Wrong admin password." }, { status: 401 });
  try {
    const all = await Promise.all((await listProjectNumbers()).reverse().map(readProject));
    const projects = all.map((p) => ({
      serial: p.serial,
      projectId: p.projectId,
      createdAt: p.createdAt,
      products: p.phaseB?.products?.length ?? 0,
      hybridName: p.phaseB?.hybrid?.name ?? "",
      participants: p.participants.map((x) => ({
        id: x.participantId,
        name: fullName(x),
        stage: x.stage === "story" || x.stage === "analysis" ? "questions" : x.stage,
        step: STAGE_STEP[x.stage],
        objectName: x.object.name,
        theme: x.object.sharedTheme,
        done: x.phaseACompleted,
        updatedAt: x.updatedAt,
      })),
    }));
    return NextResponse.json({ projects, lan: lanAddresses() });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Wrong admin password." }, { status: 401 });
  try {
    const p = await createProject();
    await setActiveProject(p.serial); // a new project goes on the shared screen (spec, chapter 4)
    return NextResponse.json({ serial: p.serial, projectId: p.projectId });
  } catch (e) {
    return errorResponse(e);
  }
}
