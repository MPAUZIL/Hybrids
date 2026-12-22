import { NextResponse } from "next/server";
import { isAdmin, loadSettings, saveSettings } from "@/lib/settings-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** ?scope=ui returns only the interface texts (public). Otherwise the full settings (admin). */
export async function GET(req: Request) {
  const s = await loadSettings();
  const scope = new URL(req.url).searchParams.get("scope");
  if (scope === "ui") return NextResponse.json({ ui: s.ui });
  if (scope === "phaseA") return NextResponse.json({ phaseA: s.phaseA });
  if (scope === "mechanisms") {
    const { name, principle, instruction } = s.clash;
    return NextResponse.json({
      mechanisms: s.mechanisms,
      clash: { name, principle, instruction },
      selfOrganization: (({ name, principle, instruction, emptyText, loadingText, clickHint, captureButton }) => ({
        name, principle, instruction, emptyText, loadingText, clickHint, captureButton,
      }))(s.selfOrganization),
    });
  }
  if (!isAdmin(req)) return NextResponse.json({ error: "Wrong admin password." }, { status: 401 });
  return NextResponse.json(s);
}

export async function PUT(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Wrong admin password." }, { status: 401 });
  try {
    return NextResponse.json(await saveSettings(await req.json()));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json(
      { error: `Could not save settings: ${msg}. On hosts with a read-only disk (such as Vercel), use Export and commit config/settings.json instead.` },
      { status: 500 },
    );
  }
}
