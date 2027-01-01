/** Builds project_N.zip: participants.xlsx, the object images, the studio and labelled pictures, one analysis and one features workbook per participant, phase_b.xlsx the storyboard and project.json. */
import ExcelJS from "exceljs";
import JSZip from "jszip";
import sharp from "sharp";
import { buildAnnotationSvg } from "./annotate";
import { loadSettings } from "../settings-store";
import { addProducts, addStoryboard } from "../phase-b/export";
import { readImage, readProject } from "./store";
import { ANALYSIS_KEYS, ANSWER_KEYS, FEATURE_CATEGORIES, LEGACY_QUESTIONS, LEGACY_STORY_QUESTION, PHASE_B_STEPS, STAGE_STEP, type Participant } from "./types";

async function toBuffer(wb: ExcelJS.Workbook) {
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function styleHeader(ws: ExcelJS.Worksheet) {
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
}

const exportImageName = (p: Participant) => p.object.imageFile || "";

export async function buildExport(n: number): Promise<{ fileName: string; data: Buffer }> {
  const [project, { phaseA, phaseB }] = await Promise.all([readProject(n), loadSettings()]);
  const zip = new JSZip();
  const folder = zip.folder(project.projectId)!;

  // participants.xlsx
  const pwb = new ExcelJS.Workbook();
  const ps = pwb.addWorksheet("Participants");
  ps.columns = [
    { header: "Participant ID", key: "id", width: 14 },
    { header: "First name", key: "first", width: 18 },
    { header: "Last name", key: "last", width: 20 },
    { header: "Full name (earlier projects)", key: "name", width: 28 },
    { header: "Cultural background", key: "identity", width: 40 },
    { header: "Shared theme", key: "theme", width: 26 },
    { header: "Consent given", key: "consent", width: 14 },
    { header: "Object name", key: "object", width: 24 },
    { header: "Image source", key: "source", width: 14 },
    { header: "Image file", key: "file", width: 28 },
    { header: "Image title", key: "ctitle", width: 28 },
    { header: "Image creator", key: "creator", width: 24 },
    { header: "Image licence", key: "license", width: 16 },
    { header: "Licence URL", key: "licenseUrl", width: 36 },
    { header: "Image source URL", key: "sourceUrl", width: 40 },
    { header: "Upload rights confirmed at", key: "rights", width: 24 },
    { header: "Current step", key: "step", width: 12 },
    { header: "Phase A completed", key: "done", width: 16 },
    { header: "Last updated", key: "updated", width: 22 },
  ];
  for (const p of project.participants) {
    const c = p.object.imageCredit;
    ps.addRow({
      id: `participant_${p.participantId}`,
      first: p.firstName ?? "",
      last: p.lastName ?? "",
      name: p.firstAndLastName ?? "",
      identity: p.culturalIdentity,
      theme: p.object.sharedTheme ?? "",
      consent: p.consentGiven ? "yes" : "no",
      object: p.object.name,
      source: p.object.imageSource,
      file: exportImageName(p),
      ctitle: c?.title ?? "",
      creator: c?.creator ?? "",
      license: c?.license ?? "",
      licenseUrl: c?.licenseUrl ?? "",
      sourceUrl: c?.sourceUrl ?? (p.object.galleryFile ? `gallery: ${p.object.galleryFile}` : ""),
      rights: p.object.uploadRightsConfirmedAt ?? "",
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
    const { answers, story, analysis } = p.object;
    const told = !!(story?.openings?.length || story?.draft || story?.text);
    const old = ANALYSIS_KEYS.filter((k) => analysis?.[k]?.trim());
    if (answers || (!told && !old.length)) {
      for (const k of ANSWER_KEYS) as.addRow({ step: k === "memory" ? "A11" : "A10", field: k, q: phaseA.answersQuestions[k], a: answers?.[k] ?? "" });
    }
    // Earlier projects: the short story and the question after it, or all six questions with their old step numbers.
    if (told) {
      if (story!.openings?.length) as.addRow({ step: "A10", field: "storyOpenings", q: "Opening words suggested by Claude", a: story!.openings.join(" / ") });
      if (story!.draft) as.addRow({ step: "A10", field: "storyDraft", q: "Story drafted by Claude (earlier version of this step)", a: story!.draft });
      as.addRow({ step: "A10", field: "story", q: LEGACY_STORY_QUESTION, a: story!.text });
    }
    for (const k of old) as.addRow({ step: told && k === "personalMeaning" ? "A11" : 10 + ANALYSIS_KEYS.indexOf(k), field: k, q: LEGACY_QUESTIONS[k], a: analysis![k] });
    as.getColumn("a").alignment = { wrapText: true, vertical: "top" };
    as.getColumn("q").alignment = { wrapText: true, vertical: "top" };
    styleHeader(as);
    folder.file(`object_analysis_${id}.xlsx`, await toBuffer(awb));

    // Step 12: studio picture, labels as SVG (refers to the picture next to it) and the two merged as PNG.
    const rendering = p.object.rendering;
    if (rendering) {
      try {
        const pic = await readImage(n, rendering.file);
        const png = rendering.file.endsWith(".png");
        const picName = `studio_picture_${id}.${png ? "png" : "jpg"}`;
        folder.file(picName, pic);
        const f = p.object.physicalFeatures;
        folder.file(`labelled_picture_${id}.svg`, buildAnnotationSvg(f, { href: picName, width: rendering.w, height: rendering.h, background: rendering.bg }));
        const inline = buildAnnotationSvg(f, { href: `data:image/${png ? "png" : "jpeg"};base64,${pic.toString("base64")}`, width: rendering.w, height: rendering.h, background: rendering.bg });
        folder.file(`labelled_picture_${id}.png`, await sharp(Buffer.from(inline)).png().toBuffer());
      } catch (e) {
        console.warn(`[phase-a] export: labelled picture for p${id} failed:`, e);
      }
    }

    // physical_features_<id>.xlsx (older projects: with the table thumbnails embedded)
    const fwb = new ExcelJS.Workbook();
    const fs_ = fwb.addWorksheet("Physical features");
    fs_.columns = [
      { header: "Category", key: "cat", width: 12 },
      { header: "Label", key: "label", width: 22 },
      { header: "Colour (hex)", key: "hex", width: 14 },
      { header: "Arrow point on studio picture (0–1000: x, y)", key: "point", width: 26 },
      { header: "Crop box, older projects (0–1000: x0, y0, x1, y1)", key: "box", width: 30 },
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
          point: f.point ? f.point.join(", ") : "",
          box: f.box ? f.box.join(", ") : "",
          thumb: thumb ? `thumbnails/${thumbName}` : "",
        });
        if (thumb) r.height = 48;
        if (f.hex) r.getCell("hex").fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${f.hex.slice(1).toUpperCase()}` } };
        if (thumb) {
          const imgId = fwb.addImage({ base64: thumb.toString("base64"), extension: "png" });
          fs_.addImage(imgId, { tl: { col: 6.1, row: row - 1 + 0.05 }, ext: { width: 60, height: 60 } });
        }
        row++;
      }
    }
    folder.file(`physical_features_${id}.xlsx`, await toBuffer(fwb));
  }

  // Phase B (shared screen): when each step started and ended.
  const bwb = new ExcelJS.Workbook();
  const bs = bwb.addWorksheet("Phase B");
  bs.columns = [
    { header: "Step", key: "step", width: 8 },
    { header: "Started", key: "start", width: 26 },
    { header: "Completed", key: "end", width: 26 },
    { header: "Duration (minutes)", key: "minutes", width: 18 },
  ];
  for (const step of PHASE_B_STEPS) {
    const st = project.phaseB?.steps[step];
    const minutes = st?.completedAt ? Math.round(((Date.parse(st.completedAt) - Date.parse(st.startedAt)) / 60000) * 10) / 10 : "";
    bs.addRow({ step, start: st?.startedAt ?? "", end: st?.completedAt ?? "", minutes });
  }
  styleHeader(bs);
  folder.file("phase_b.xlsx", await toBuffer(bwb));

  await addProducts(folder, n, project);
  await addStoryboard(folder, n, project, phaseB);

  folder.file("project.json", JSON.stringify(project, null, 2));

  const data = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  return { fileName: `${project.projectId}.zip`, data };
}
