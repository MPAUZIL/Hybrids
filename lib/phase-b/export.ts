/** Adds Phase B to the project export: hybrid_objects.xlsx and hybrid_objects/ (step B3), storyboard.xlsx and storyboard/ (step B4). */
import ExcelJS from "exceljs";
import type JSZip from "jszip";
import { readImage, safeFileName } from "../phase-a/store";
import type { Project } from "../phase-a/types";
import type { Settings } from "../settings-defaults";
import { TOPICS } from "./types";

type Column = [header: string, width: number];
const addSheet = (wb: ExcelJS.Workbook, name: string, cols: Column[], rows: (string | number)[][]) => {
  const ws = wb.addWorksheet(name);
  ws.columns = cols.map(([header, width]) => ({ header, width, style: { alignment: { wrapText: true, vertical: "top" as const } } }));
  ws.addRows(rows);
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
};

/** Everything the pair made in the mechanisms, and which object they chose. */
export async function addProducts(folder: JSZip, n: number, project: Project) {
  const { products = [], mechanismVisits: visits = [], hybrid } = project.phaseB ?? {};
  if (!products.length && !visits.length) return;
  const rows: { products: (string | number)[][]; versions: (string | number)[][] } = { products: [], versions: [] };
  for (const p of products) {
    const dir = `hybrid_objects/${p.id}_${safeFileName(p.name)}`;
    /** Copies one picture into the export under a readable name; returns that name. */
    const put = async (file: string | undefined, label: string) => {
      if (!file) return "";
      const name = `${dir}/${label.replace(/[^\w.\-]/g, "_")}${file.slice(file.lastIndexOf("."))}`;
      try {
        folder.file(name, await readImage(n, file));
        return name;
      } catch {
        return "";
      }
    };
    rows.products.push([p.id, hybrid?.sourceId === String(p.id) ? "yes" : "no", p.mechanism, p.name, p.namedBy, p.description, p.createdAt, await put(p.imageFile, "object"), JSON.stringify(p.analysis ?? "").slice(0, 32000)]);
    for (const v of p.versions)
      rows.versions.push([
        p.id, v.label, v.id === p.chosenVersion ? "yes" : "no", v.title, v.description,
        Object.entries(v.params).map(([k, x]) => `${k}: ${x}`).join("\n").slice(0, 32000), v.idea.slice(0, 32000),
        await put(v.file, v.label), await put(v.source, `${v.label}_made_from`), v.error ?? "",
      ]);
  }
  const wb = new ExcelJS.Workbook();
  addSheet(wb, "Objects", [["Object", 8], ["Final", 8], ["Mechanism", 20], ["Name", 28], ["Named by", 14], ["Description", 60], ["Approved at", 26], ["Picture", 44], ["Analysis of the two objects", 60]], rows.products);
  addSheet(wb, "Versions", [["Object", 8], ["Version", 18], ["Approved", 10], ["Title", 28], ["Description", 50], ["Settings", 60], ["Idea (Claude)", 60], ["Picture", 44], ["Made from", 44], ["Error", 30]], rows.versions);
  addSheet(wb, "Visits", [["Mechanism", 20], ["Opened", 26], ["Closed", 26], ["Object", 8]], visits.map((v) => [v.mechanism, v.openedAt, v.closedAt ?? "", v.productId ?? ""]));
  folder.file("hybrid_objects.xlsx", Buffer.from(await wb.xlsx.writeBuffer()));
}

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
  const sheet = (name: string, cols: Column[], rows: (string | number)[][]) => addSheet(wb, name, cols, rows);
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
