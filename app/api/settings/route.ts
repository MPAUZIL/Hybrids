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
      selfOrganization: (({ name, principle, instruction, emptyText, loadingText, clickHint, objectButton, objectLoadingText, keepButton, againButton, backButton, scaleLabel }) => ({
        name, principle, instruction, emptyText, loadingText, clickHint, objectButton, objectLoadingText, keepButton, againButton, backButton, scaleLabel,
      }))(s.selfOrganization),
      split: (({ name, principle, instruction, emptyText, clickHint, captureButton, loadingLines, objectButton, objectLoadingText, keepButton, againButton, backButton, scaleLabel }) => ({
        name, principle, instruction, emptyText, clickHint, captureButton, loadingLines, objectButton, objectLoadingText, keepButton, againButton, backButton, scaleLabel,
      }))(s.split),
      symbolicTransfer: (({ name, principle, instruction, loadingText, chooseText, needText, loadingImage, functionLabel, symbolicLabel, aestheticLabel, scaleLabel }) => ({
        name, principle, instruction, loadingText, chooseText, needText, loadingImage, functionLabel, symbolicLabel, aestheticLabel, scaleLabel,
      }))(s.symbolicTransfer),
      negotiation: (({ name, principle, instruction, loadingText, chooseText, loadingImage, resetAllButton, addPlaceholder, addButton, addingText, oneChangeText, oneChange }) => ({
        name, principle, instruction, loadingText, chooseText, loadingImage, resetAllButton, addPlaceholder, addButton, addingText, oneChangeText, oneChange,
      }))(s.negotiation),
      plusMinus: (({ name, principle, instruction, loadingText, emptyText, clickHint, needText, fullText, clearButton, restoreButton, objectButton, objectLoadingText, keepButton, againButton, backButton, scaleLabel, useQuestion, usesLoading, usePlaceholder, useOwnButton, surpriseButton, opacity }) => ({
        name, principle, instruction, loadingText, emptyText, clickHint, needText, fullText, clearButton, restoreButton, objectButton, objectLoadingText, keepButton, againButton, backButton, scaleLabel, useQuestion, usesLoading, usePlaceholder, useOwnButton, surpriseButton, opacity,
      }))(s.plusMinus),
      sideBySide: (({ name, instruction, principle, loadingText, loadingImage, chooseText, extendLabel, newLabel, ownLabel, ownPlaceholder, ownButton, ownCount, addedLabel, allButton, dialsLoading, updateButton, updatingText, roundText, roundsDoneText, redrawButton, approveHint, approveButton, nameHint }) => ({
        name, instruction, principle, loadingText, loadingImage, chooseText, extendLabel, newLabel, ownLabel, ownPlaceholder, ownButton, ownCount, addedLabel, allButton, dialsLoading, updateButton, updatingText, roundText, roundsDoneText, redrawButton, approveHint, approveButton, nameHint,
      }))(s.sideBySide),
      grid: (({ name, principle, instruction, clickHint, linesLabel, randomButton, swapButton, coverButton, captureButton, objectButton, objectLoadingText, keepButton, againButton, backButton, scaleLabel }) => ({
        name, principle, instruction, clickHint, linesLabel, randomButton, swapButton, coverButton, captureButton, objectButton, objectLoadingText, keepButton, againButton, backButton, scaleLabel,
      }))(s.grid),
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
      { error: `Could not save settings: ${msg}` },
      { status: 500 },
    );
  }
}
