import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/phase-a/http";
import { getTheme, setTheme } from "@/lib/phase-a/theme";
import { isAdmin } from "@/lib/settings-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** { on, theme } for the admin page; a phone gets the theme only while it is on. */
export async function GET(req: Request) {
  try {
    const t = await getTheme();
    if (new URL(req.url).searchParams.has("admin")) {
      if (!isAdmin(req)) return NextResponse.json({ error: "Wrong admin password." }, { status: 401 });
      return NextResponse.json(t);
    }
    return NextResponse.json({ theme: t.on ? t.theme : "" });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Admin: { on, theme }. Reaches the phones at once. */
export async function POST(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Wrong admin password." }, { status: 401 });
  try {
    return NextResponse.json(await setTheme(await req.json()));
  } catch (e) {
    return errorResponse(e);
  }
}
