/** Step B3 on the server: the menu of mechanisms, the bank of products and the choice of the final object. */
import sharp from "sharp";
import { askClaude } from "../claude";
import { METHODS } from "../mechanisms/list";
import { projectObjects } from "../mechanisms/objects";
import { readUpload, recordVersions } from "../mechanisms/record";
import { imageKey, imageUrl, readProject, updateProject } from "../phase-a/store";
import type { Project } from "../phase-a/types";
import { fill, type Settings } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { storage } from "../storage";
import type { B3View, Product } from "./types";

export class MechanismError extends Error {}

const now = () => new Date().toISOString();
const line = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const idOf = (href: string) => href.slice(href.lastIndexOf("/") + 1);

/** Where each mechanism's texts are in the settings. */
const TEXTS = {
  clash: "clash",
  "self-organization": "selfOrganization",
  split: "split",
  "symbolic-transfer": "symbolicTransfer",
  negotiation: "negotiation",
  "plus-and-minus": "plusMinus",
  "side-by-side": "sideBySide",
  grid: "grid",
} as const;
type MechanismId = keyof typeof TEXTS;
const known = (v: unknown): v is MechanismId => typeof v === "string" && Object.hasOwn(TEXTS, v);
const textsOf = (settings: Settings, id: string) => (known(id) ? settings[TEXTS[id]] : { name: id, principle: "" });

export function b3View(n: number, project: Project, settings: Settings): B3View {
  return {
    methods: METHODS.map((m) => {
      const { name, principle } = textsOf(settings, idOf(m.href));
      return { id: idOf(m.href), name, principle };
    }),
    products: (project.phaseB?.products ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      method: textsOf(settings, p.mechanism).name,
      url: imageUrl(n, p.imageFile, Date.parse(p.createdAt)),
    })),
  };
}

function assertOnB3(pr: Project) {
  const b = pr.phaseB;
  if (!pr.participants.every((p) => p.phaseACompleted) || !b?.steps.B1?.completedAt || !b.steps.B2?.completedAt) throw new MechanismError("This step hasn't started yet.");
  if (b.steps.B3?.completedAt || b.hybrid) throw new MechanismError("The final object was already chosen.");
  return b;
}

/** Claude names the object and says in one sentence what it is, from its picture. Never stops the pair: empty when it fails. */
async function describe(n: number, method: string, picture: Buffer, cfg: Settings["naming"]): Promise<{ name: string; description: string }> {
  try {
    const [project, jpg] = await Promise.all([
      readProject(n),
      sharp(picture).flatten({ background: "#ffffff" }).resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer(),
    ]);
    const [a, b] = project.participants.map((p) => p.object.name);
    const out = await askClaude<{ name: string; description: string }>({
      model: cfg.model,
      effort: cfg.effort,
      system: cfg.system,
      schema: { type: "object", additionalProperties: false, required: ["name", "description"], properties: { name: { type: "string" }, description: { type: "string" } } },
      content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: jpg.toString("base64") } },
        { type: "text", text: fill(cfg.userTemplate, { nameA: a, nameB: b, method }) },
      ],
    });
    return { name: line(out.name, 80), description: line(out.description, 500) };
  } catch (e) {
    console.warn(`[phase-b] no name and description for a product of project ${n}:`, e instanceof Error ? e.message : e);
    return { name: "", description: "" };
  }
}

/** The pair approved the object on the screen: it goes into the bank with everything made in the same work. */
async function addProduct(n: number, body: Record<string, unknown>) {
  const { mechanism } = body;
  if (!known(mechanism)) throw new MechanismError("Unknown method.");
  const request = String(body.request || "");
  if (!/^[\w-]{8,64}$/.test(request)) throw new MechanismError("Missing request.");
  const b = assertOnB3(await readProject(n));
  if (b.products?.some((p) => p.request === request)) return;

  const { chosen, upload, record, moves } = recordVersions(body.versions, body.chosenId, `product_${request.slice(0, 8)}_`);
  const settings = await loadSettings();
  const given = line(body.name, 80);
  // Method 7 comes with a title and an explanation by Claude; the others get theirs now, from the picture.
  const has = mechanism === "side-by-side" && chosen.title && chosen.description;
  const words = has ? { name: line(chosen.title, 80), description: line(chosen.description, 500) } : await describe(n, textsOf(settings, mechanism).name, await readUpload(upload), settings.naming);

  await updateProject(n, async (pr) => {
    const phase = assertOnB3(pr);
    const products = (phase.products ??= []);
    if (products.some((p) => p.request === request)) return;
    await Promise.all(
      moves.map(async (m) => {
        if (!(await storage.renameFile(m.from, imageKey(n, m.file)))) throw new Error("The pictures didn't arrive. Try again.");
      }),
    );
    const id = (products.at(-1)?.id ?? 0) + 1;
    const at = now();
    const product: Product = {
      id,
      mechanism,
      name: given || words.name || `Object ${id}`,
      namedBy: given ? "participants" : words.name ? "Claude" : "",
      description: words.description,
      imageFile: record.find((v) => v.id === chosen.id)!.file,
      createdAt: at,
      analysis: body.analysis ?? null,
      chosenVersion: chosen.id,
      versions: record,
      request,
    };
    products.push(product);
    const visit = phase.mechanismVisits?.at(-1);
    if (visit && visit.mechanism === mechanism && !visit.closedAt) Object.assign(visit, { closedAt: at, productId: id });
  });
}

/** The pair chose one product: it goes on to step B4, and B3 is over. */
const choose = (n: number, id: unknown) =>
  updateProject(n, (pr) => {
    const phase = assertOnB3(pr);
    const p = phase.products?.find((x) => x.id === id);
    if (!p) throw new MechanismError("Choose one of your objects first.");
    const at = now();
    phase.hybrid = { name: p.name, imageFile: p.imageFile, description: p.description, mechanism: p.mechanism, sourceId: String(p.id), setAt: at };
    phase.steps.B3 = { startedAt: phase.steps.B3?.startedAt ?? at, completedAt: at };
    phase.steps.B4 = { startedAt: at };
  });

/**
 * One action of step B3:
 * objects → the pair's two objects, ready to work with; open / leave { mechanism } → entering a mechanism, and
 * going back to the menu without an object; product → an approved object; choose { id } → the final object.
 */
export async function act(n: number, body: Record<string, unknown>) {
  const { action, mechanism } = body;
  if (action === "objects") {
    assertOnB3(await readProject(n));
    return projectObjects(n);
  }
  if (action === "product") await addProduct(n, body);
  else if (action === "choose") await choose(n, body.id);
  else if (action === "open" || action === "leave") {
    if (!known(mechanism)) throw new MechanismError("Unknown method.");
    await updateProject(n, (pr) => {
      const visits = (assertOnB3(pr).mechanismVisits ??= []);
      const last = visits.at(-1);
      if (action === "open") visits.push({ mechanism, openedAt: now() });
      else if (last && last.mechanism === mechanism && !last.closedAt) last.closedAt = now();
    });
  } else throw new MechanismError("Unknown action.");
  return null;
}
