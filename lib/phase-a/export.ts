/** Builds project_N.zip: participants.xlsx, the object images, one analysis and one features workbook per participant, thumbnails and project.json. */
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { promises as fs } from "fs";
import path from "path";
import { loadSettings } from "../settings-store";
import { EXPORT_DIR, readImage, readProject } from "./store";
import { ANALYSIS_KEYS, FEATURE_CATEGORIES, STAGE_STEP, type Participant } from "./types";

async function toBuffer(wb: ExcelJS.Workbook) {
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function styleHeader(ws: ExcelJS.Worksheet) {
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
}

const exportImageName = (p: Participant) => p.object.imageFile || "";

export async function buildExport(n: number): Promise<{ fileName: string; data: Buffer; savedTo: string }> {
  const [project, { phaseA }] = await Promise.all([readProject(n), loadSettings()]);
  const zip = new JSZip();
  const folder = zip.folder(project.projectId)!;

  // participants.xlsx
  const pwb = new ExcelJS.Workbook();
  const ps = pwb.addWorksheet("Participants");
  ps.columns = [
    { header: "Participant ID", key: "id", width: 14 },
    { header: "First and last name", key: "name", width: 26 },
    { header: "Cultural identity", key: "identity", width: 40 },
    { header: "Consent given", key: "consent", width: 14 },
    { header: "Object name", key: "object", width: 24 },
    { header: "Image source", key: "source", width: 14 },
    { header: "Image file", key: "file", width: 28 },
    { header: "Image title", key: "ctitle", width: 28 },
    { header: "Image creator", key: "creator", width: 24 },
    { header: "Image licence", key: "license", width: 16 },
    { header: "Licence URL", key: "licenseUrl", width: 36 },
    { header: "Image source URL", key: "sourceUrl", width: 40 },
    { header: "Current step", key: "step", width: 12 },
    { header: "Phase A completed", key: "done", width: 16 },
    { header: "Last updated", key: "updated", width: 22 },
  ];
  for (const p of project.participants) {
    const c = p.object.imageCredit;
    ps.addRow({
      id: `participant_${p.participantId}`,
      name: p.firstAndLastName,
      identity: p.culturalIdentity,
      consent: p.consentGiven ? "yes" : "no",
      object: p.object.name,
      source: p.object.imageSource,
      file: exportImageName(p),
      ctitle: c?.title ?? "",
      creator: c?.creator ?? "",
      license: c?.license ?? "",
      licenseUrl: c?.licenseUrl ?? "",
      sourceUrl: c?.sourceUrl ?? (p.object.galleryFile ? `gallery: ${p.object.galleryFile}` : ""),
      step: STAGE_STEP[p.stage],
      done: p.phaseACompleted ? "yes" : "no",
      updated: p.updatedAt,
    });
  }
  styleHeader(ps);
  folder.file("participants.xlsx", await toBuffer(pwb));

  for (const p of project.participants) {
    const id = p.participantId;

    // Object image
    if (p.object.imageFile) {
      try {
        folder.file(exportImageName(p), await readImage(n, p.object.imageFile));
      } catch {}
    }

    // object_analysis_<id>.xlsx
    const awb = new ExcelJS.Workbook();
    const as = awb.addWorksheet("Object analysis");
    as.columns = [
      { header: "Step", key: "step", width: 8 },
      { header: "Field", key: "field", width: 18 },
      { header: "Question", key: "q", width: 50 },
      { header: "Answer", key: "a", width: 70 },
    ];
    ANALYSIS_KEYS.forEach((k, i) =>
      as.addRow({ step: 10 + i, field: k, q: phaseA.analysisQuestions[i], a: p.object.analysis[k] }),
    );
    as.getColumn("a").alignment = { wrapText: true, vertical: "top" };
    as.getColumn("q").alignment = { wrapText: true, vertical: "top" };
    styleHeader(as);
    folder.file(`object_analysis_${id}.xlsx`, await toBuffer(awb));

    // physical_features_<id>.xlsx (with the thumbnails embedded)
    const fwb = new ExcelJS.Workbook();
    const fs_ = fwb.addWorksheet("Physical features");
    fs_.columns = [
      { header: "Category", key: "cat", width: 12 },
      { header: "Label", key: "label", width: 22 },
      { header: "Colour (hex)", key: "hex", width: 14 },
      { header: "Crop box (0–1000: x0, y0, x1, y1)", key: "box", width: 30 },
      { header: "Thumbnail file", key: "thumb", width: 30 },
      { header: "Thumbnail", key: "img", width: 12 },
    ];
    styleHeader(fs_);
    let row = 2;
    for (const cat of FEATURE_CATEGORIES) {
      for (const [i, f] of p.object.physicalFeatures[cat].entries()) {
        const thumbName = `p${id}_feat_${cat}_${i + 1}.png`;
        let thumb: Buffer | null = null;
        try {
          thumb = await readImage(n, thumbName);
          folder.file(`thumbnails/${thumbName}`, thumb);
        } catch {}
        const r = fs_.addRow({
          cat,
          label: f.label,
          hex: f.hex ?? "",
          box: f.box ? f.box.join(", ") : "",
          thumb: thumb ? `thumbnails/${thumbName}` : "",
        });
        r.height = 48;
        if (f.hex) r.getCell("hex").fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${f.hex.slice(1).toUpperCase()}` } };
        if (thumb) {
          const imgId = fwb.addImage({ base64: thumb.toString("base64"), extension: "png" });
          fs_.addImage(imgId, { tl: { col: 5.1, row: row - 1 + 0.05 }, ext: { width: 60, height: 60 } });
        }
        row++;
      }
    }
    folder.file(`physical_features_${id}.xlsx`, await toBuffer(fwb));
  }

  folder.file("project.json", JSON.stringify(project, null, 2));

  const data = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  const fileName = `${project.projectId}.zip`;
  await fs.mkdir(EXPORT_DIR, { recursive: true });
  const savedTo = path.join(EXPORT_DIR, fileName);
  await fs.writeFile(savedTo, data);
  return { fileName, data, savedTo: path.relative(process.cwd(), savedTo) };
}
