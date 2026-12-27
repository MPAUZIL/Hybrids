/** Adds step B4 to the project export: storyboard.xlsx and the folder storyboard/ with the hybrid object and every picture. */
import ExcelJS from "exceljs";
import type JSZip from "jszip";
import { readImage } from "../phase-a/store";
import type { Project } from "../phase-a/types";
import type { Settings } from "../settings-defaults";
import { TOPICS } from "./types";

export async function addStoryboard(folder: JSZip, n: number, project: Project, t: Settings["phaseB"]) {
  const hybrid = project.phaseB?.hybrid;
  const sb = project.phaseB?.storyboard;
  if (!hybrid && !sb) return;

  const files = new Set([hybrid?.imageFile, ...(sb?.versions.flatMap((v) => [v.peopleFile, ...v.panels.map((p) => p.imageFile)]) ?? [])].filter((f): f is string => !!f));
  for (const f of files) {
    try {
      folder.file(`storyboard/${f}`, await readImage(n, f));
    } catch {}
  }

  const wb = new ExcelJS.Workbook();
  const sheet = (name: string, cols: [header: string, width: number][], rows: (string | number)[][]) => {
    const ws = wb.addWorksheet(name);
    ws.columns = cols.map(([header, width]) => ({ header, width, style: { alignment: { wrapText: true, vertical: "top" as const } } }));
    ws.addRows(rows);
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: "frozen", ySplit: 1 }];
  };
  const question = { why: t.b4Why, who: t.b4Who, where: t.b4Where, when: t.b4When };

  sheet("Hybrid object", [["Name", 28], ["Description", 60], ["Mechanism", 20], ["Saved as", 14], ["Picture", 30]],
    hybrid ? [[hybrid.name, hybrid.description, hybrid.mechanism, hybrid.sourceId, `storyboard/${hybrid.imageFile}`]] : []);
  sheet("Answers", [["Question", 36], ["First answer", 60], ["Answer used for the storyboard", 60], ["Answered at", 26]],
    TOPICS.map((k) => [question[k], sb?.initialAnswers?.[k] ?? "", sb?.answers?.[k] ?? "", sb?.answeredAt ?? ""]));
  sheet("Follow-up questions", [["About", 36], ["Round", 8], ["Question (Claude)", 50], ["Answer", 60], ["Skipped", 10], ["Asked at", 26], ["Answered at", 26]],
    (sb?.followUps ?? []).map((f) => [question[f.topic], f.round, f.question, f.answer, f.skipped ? "yes" : "no", f.askedAt, f.answeredAt ?? ""]));
  sheet("Change requests", [["No.", 8], ["For version", 12], ["Request", 60], ["Clarifying question (Claude)", 50], ["Answer", 50], ["Result", 12], ["New version", 12], ["At", 26]],
    (sb?.revisions ?? []).map((r) => [r.id, r.basedOn, r.text, r.question ?? "", r.reply ?? "", r.status, r.resultVersion ?? "", r.at]));
  sheet("Storyboards", [["Version", 9], ["Approved", 10], ["Made at", 26], ["Based on", 10], ["Panel", 8], ["Role", 26], ["Changed", 10], ["Title", 26], ["Caption", 50], ["Visual description", 70], ["Picture", 44]],
    (sb?.versions ?? []).flatMap((v) =>
      v.panels.map((p, i) => [
        v.id, v.id === sb?.approvedVersion ? "yes" : "no", v.createdAt, v.basedOn ?? "", i + 1, p.role, v.changed.includes(i + 1) ? "yes" : "", p.title, p.caption, p.visual, p.imageFile ? `storyboard/${p.imageFile}` : "",
      ]),
    ));
  folder.file("storyboard.xlsx", Buffer.from(await wb.xlsx.writeBuffer()));
}
