/**
 * The Self-Organization space: components as physical bodies inside a box (matter-js).
 * They start floating like particles, then gravity takes over and they pile up. Each chance
 * event (shake, tilt, spin, float) moves the framework so they rearrange themselves; after it
 * they gather towards the middle of the box's floor, into one arrangement.
 * Browser only.
 */
import Matter from "matter-js";
import { ENERGY, GRAVITY } from "@/lib/mechanisms/self-organization";

const { Engine, Bodies, Body, Composite, Vertices, Sleeping } = Matter;

// matter-js 0.20 accepts updateVelocity (so a moving framework pushes the pieces); its types lag behind.
const translate = Body.translate as unknown as (b: Matter.Body, t: Matter.Vector, updateVelocity: boolean) => void;
const rotate = Body.rotate as unknown as (b: Matter.Body, r: number, p: Matter.Vector, updateVelocity: boolean) => void;

export type ChanceKind = "Shake" | "Tilt" | "Spin" | "Float";

/** A component picture with its outline (convex hull, 0–1 of the picture's size). */
export interface Sprite {
  key: string;
  img: HTMLImageElement;
  hull: { x: number; y: number }[];
  aspect: number;
}

export interface PieceSpec {
  sprite: Sprite;
  /** Longest side relative to the whole object. */
  size: number;
  count: number;
}

interface Piece {
  body: Matter.Body;
  sprite: Sprite;
  w: number;
  h: number;
  /** Where the body's centre sits inside the picture. */
  cx: number;
  cy: number;
}

interface Task {
  start: number;
  dur: number;
  step: (p: number, dp: number) => void;
  done?: () => void;
  last: number;
}

/** Loads a component picture and traces its outline from the transparency. */
export async function loadSprite(key: string, url: string): Promise<Sprite> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const aspect = img.naturalWidth / img.naturalHeight;
  const cw = aspect >= 1 ? 64 : Math.max(8, Math.round(64 * aspect));
  const ch = aspect >= 1 ? Math.max(8, Math.round(64 / aspect)) : 64;
  const c = document.createElement("canvas");
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0, cw, ch);
  const { data } = ctx.getImageData(0, 0, cw, ch);
  const pts: { x: number; y: number }[] = [];
  for (let y = 0; y < ch; y++) {
    let l = -1, r = -1;
    for (let x = 0; x < cw; x++) {
      if (data[(y * cw + x) * 4 + 3] > 100) {
        if (l < 0) l = x;
        r = x;
      }
    }
    if (l >= 0) pts.push({ x: l / cw, y: (y + 0.5) / ch }, { x: (r + 1) / cw, y: (y + 0.5) / ch });
  }
  let hull = convexHull(pts);
  if (hull.length > 16) hull = hull.filter((_, i) => i % Math.ceil(hull.length / 16) === 0);
  if (hull.length < 3) hull = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
  return { key, img, hull, aspect };
}

function convexHull(points: { x: number; y: number }[]) {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cross = (o: typeof p[0], a: typeof p[0], b: typeof p[0]) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: typeof p = [], upper: typeof p = [];
  for (const pt of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], pt) <= 0) lower.pop();
    lower.push(pt);
  }
  for (const pt of p.reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], pt) <= 0) upper.pop();
    upper.push(pt);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

export class Space {
  private engine = Engine.create({ enableSleeping: true });
  private frame: Matter.Body | null = null;
  private bounds: Matter.Body[] = [];
  private pieces: Piece[] = [];
  private tasks: Task[] = [];
  private raf = 0;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private energyLevel = 2;
  /** 0 while floating, ramps to 1. */
  private gravityMix = 0;
  private floatUntil = 0;
  /** After a move: the parts are drawn together towards the middle until then. */
  private gatherFrom = 0;
  private gatherUntil = 0;
  private specs: PieceSpec[] = [];

  constructor(private canvas: HTMLCanvasElement) {
    this.engine.gravity.scale = 0.001;
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    Composite.clear(this.engine.world, false);
    Engine.clear(this.engine);
  }

  resize(w: number, h: number) {
    if (w < 10 || h < 10 || (w === this.w && h === this.h)) return;
    this.w = w;
    this.h = h;
    this.dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.build();
  }

  setEnergy(level: number) {
    this.energyLevel = level;
  }

  /**
   * Which components, and how many of each. The first time everything is dropped in; after
   * that only the difference is added (from above) or taken out, so the pile stays.
   */
  setPieces(specs: PieceSpec[]) {
    const first = this.specs.length === 0;
    this.specs = specs;
    if (!this.w) return;
    if (first) return this.build();
    const keep: Piece[] = [];
    const added: Piece[] = [];
    for (const spec of specs) {
      const have = this.pieces.filter((p) => p.sprite.key === spec.sprite.key);
      keep.push(...have.slice(0, spec.count));
      for (let n = have.length; n < spec.count; n++) added.push(this.makePiece(spec, true));
    }
    const gone = this.pieces.filter((p) => !keep.includes(p));
    Composite.remove(this.engine.world, gone.map((p) => p.body));
    Composite.add(this.engine.world, added.map((p) => p.body));
    this.pieces = [...keep, ...added];
    this.wake();
  }

  /** Rebuilds the framework and drops every piece in again, floating. */
  build() {
    if (!this.w) return;
    Composite.clear(this.engine.world, false);
    this.tasks = [];
    this.makeBounds();
    this.makeFrame();
    this.makePieces();
    this.float(2200);
    this.gather(2200);
  }

  /** A chance event, moving the framework; then the parts gather. */
  chance(kind: ChanceKind) {
    const e = ENERGY[this.energyLevel] ?? 1;
    this.returnEscaped();
    this.wake();
    if (kind === "Float") {
      this.float(1400 * e);
      return this.gather(1400 * e);
    }
    if (!this.frame) return;
    const frame = this.frame;
    const centre = { x: this.w / 2, y: this.h / 2 };
    if (kind === "Shake") {
      const amp = (8 + 14 * e) * (this.h / 600);
      const ax = Math.random() * 2 - 1, ay = -0.6 - Math.random() * 0.4;
      let prev = { x: 0, y: 0 };
      this.task(700, (p) => {
        const s = Math.sin(p * Math.PI * 6) * (1 - p) * amp;
        const next = { x: ax * s, y: ay * s };
        translate(frame, { x: next.x - prev.x, y: next.y - prev.y }, true);
        prev = next;
      });
      return this.gather(700);
    }
    const turn =
      kind === "Tilt"
        ? (Math.random() < 0.5 ? -1 : 1) * (0.15 + Math.random() * 0.35) * e
        : (Math.random() < 0.5 ? -1 : 1) * (Math.PI * (0.6 + Math.random() * 1.1));
    const dur = kind === "Tilt" ? 700 : 1500;
    this.task(dur, (_p, dp) => rotate(frame, turn * dp, centre, true));
    this.gather(dur);
  }

  /** The space as a picture, for captures. */
  snapshot(): string {
    return this.canvas.toDataURL("image/png");
  }

  /** Only the parts inside the box, as they lie, cropped on a plain background: what Gemini gets. */
  arrangement(): string {
    const inside = this.pieces.filter((p) => this.inside(p));
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const { body: b } of inside) {
      minX = Math.min(minX, b.bounds.min.x);
      minY = Math.min(minY, b.bounds.min.y);
      maxX = Math.max(maxX, b.bounds.max.x);
      maxY = Math.max(maxY, b.bounds.max.y);
    }
    if (!isFinite(minX)) return this.snapshot();
    const side = Math.max(maxX - minX, maxY - minY) * 1.12;
    const out = 1024, k = out / side;
    const c = document.createElement("canvas");
    c.width = c.height = out;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, out, out);
    ctx.setTransform(k, 0, 0, k, (side - (maxX - minX)) / 2 * k - minX * k, (side - (maxY - minY)) / 2 * k - minY * k);
    for (const p of inside) this.drawPiece(ctx, p);
    return c.toDataURL("image/jpeg", 0.9);
  }

  private wake() {
    for (const p of this.pieces) Sleeping.set(p.body, false);
  }

  /** Whether a part is inside the framework (which may have turned or moved). */
  private inside(p: Piece) {
    const f = this.frame;
    if (!f) return true;
    const half = Math.min(this.w, this.h) * 0.34;
    const dx = p.body.position.x - f.position.x, dy = p.body.position.y - f.position.y;
    const c = Math.cos(-f.angle), s = Math.sin(-f.angle);
    return Math.abs(dx * c - dy * s) < half && Math.abs(dx * s + dy * c) < half;
  }

  /** A part that slipped out of the box during a move falls back in from the middle. */
  private returnEscaped() {
    if (!this.frame) return;
    const S = Math.min(this.w, this.h);
    for (const p of this.pieces) {
      if (this.inside(p)) continue;
      Body.setPosition(p.body, { x: this.frame.position.x + (Math.random() - 0.5) * S * 0.2, y: this.frame.position.y + (Math.random() - 0.5) * S * 0.2 });
      Body.setVelocity(p.body, { x: 0, y: 0 });
    }
  }

  private float(ms: number) {
    this.floatUntil = performance.now() + ms;
    const e = ENERGY[this.energyLevel] ?? 1;
    for (const p of this.pieces) {
      Sleeping.set(p.body, false);
      Body.setVelocity(p.body, { x: (Math.random() - 0.5) * 6 * e, y: (Math.random() - 0.5) * 6 * e });
      Body.setAngularVelocity(p.body, (Math.random() - 0.5) * 0.1 * e);
    }
  }

  /** Once the move is over, the parts are drawn together for a while. */
  private gather(afterMs: number) {
    const now = performance.now();
    this.gatherFrom = now + afterMs;
    this.gatherUntil = now + afterMs + 3000;
  }

  private task(dur: number, step: Task["step"], done?: () => void) {
    this.tasks.push({ start: performance.now(), dur, step, done, last: 0 });
  }

  private makeBounds() {
    const t = 200, { w, h } = this;
    const o = { isStatic: true, label: "bound" };
    this.bounds = [
      Bodies.rectangle(w / 2, -t / 2, w + 2 * t, t, o),
      Bodies.rectangle(w / 2, h + t / 2, w + 2 * t, t, o),
      Bodies.rectangle(-t / 2, h / 2, t, h + 2 * t, o),
      Bodies.rectangle(w + t / 2, h / 2, t, h + 2 * t, o),
    ];
    Composite.add(this.engine.world, this.bounds);
  }

  private makeFrame() {
    const { w, h } = this;
    const S = Math.min(w, h), cx = w / 2, cy = h / 2, th = Math.max(8, S * 0.018);
    const parts: Matter.Body[] = [];
    const half = S * 0.34;
    const seg = (x1: number, y1: number, x2: number, y2: number) => {
      const len = Math.hypot(x2 - x1, y2 - y1);
      parts.push(Bodies.rectangle((x1 + x2) / 2, (y1 + y2) / 2, len + th, th, { angle: Math.atan2(y2 - y1, x2 - x1) }));
    };
    // Closed on all four sides, and small enough that its corners stay on screen while it spins.
    seg(cx - half, cy + half, cx + half, cy + half);
    seg(cx - half, cy - half, cx + half, cy - half);
    seg(cx - half, cy - half, cx - half, cy + half);
    seg(cx + half, cy - half, cx + half, cy + half);
    this.frame = Body.create({ parts, isStatic: true, label: "frame", friction: 0.5 });
    Composite.add(this.engine.world, this.frame);
  }

  private makePieces() {
    this.pieces = this.specs.flatMap((spec) => Array.from({ length: spec.count }, () => this.makePiece(spec, false)));
    Composite.add(this.engine.world, this.pieces.map((p) => p.body));
  }

  /** One copy of a component; added later, it falls in from the top of the box. */
  private makePiece(spec: PieceSpec, fromAbove: boolean): Piece {
    const { w, h } = this;
    const S = Math.min(w, h);
    const L = Math.max(22, spec.size * S * 0.36);
    const a = spec.sprite.aspect;
    const pw = a >= 1 ? L : L * a, ph = a >= 1 ? L / a : L;
    const verts = spec.sprite.hull.map((p) => ({ x: p.x * pw, y: p.y * ph }));
    const centre = Vertices.centre(verts);
    // Always inside the box, whichever way it has turned (its inner circle is 0.34 of S).
    const ang = Math.random() * Math.PI * 2, rad = Math.random() * S * 0.2;
    const x = fromAbove ? w / 2 + (Math.random() - 0.5) * S * 0.3 : w / 2 + Math.cos(ang) * rad;
    const y = fromAbove ? h / 2 - S * 0.2 : h / 2 + Math.sin(ang) * rad - S * 0.05;
    const opts = { restitution: 0.15, friction: 0.6, frictionAir: 0.02, density: 0.002, angle: Math.random() * Math.PI * 2 };
    let body: Matter.Body;
    try {
      body = Bodies.fromVertices(x, y, [verts], opts);
      if (!body || !body.vertices?.length) throw new Error("no body");
    } catch {
      body = Bodies.rectangle(x, y, pw, ph, opts);
    }
    return { body, sprite: spec.sprite, w: pw, h: ph, cx: centre.x, cy: centre.y };
  }

  private loop(now: number) {
    this.raf = requestAnimationFrame(this.loop);
    // Framework animations.
    this.tasks = this.tasks.filter((t) => {
      const p = Math.min(1, (now - t.start) / t.dur);
      const eased = 0.5 - Math.cos(p * Math.PI) / 2;
      t.step(eased, eased - t.last);
      t.last = eased;
      if (p >= 1) t.done?.();
      return p < 1;
    });
    // Floating like particles, then gravity takes over.
    const floating = now < this.floatUntil;
    this.gravityMix = floating ? Math.max(0, this.gravityMix - 0.08) : Math.min(1, this.gravityMix + 0.015);
    this.engine.gravity.y = GRAVITY * this.gravityMix;
    if (floating) {
      const e = ENERGY[this.energyLevel] ?? 1;
      for (const p of this.pieces) {
        const m = p.body.mass * 0.00004 * e;
        Body.applyForce(p.body, p.body.position, { x: (Math.random() - 0.5) * m, y: (Math.random() - 0.5) * m });
      }
    }
    // Gathering: drawn sideways towards the middle (gravity does the rest), fading out.
    if (now > this.gatherFrom && now < this.gatherUntil) {
      const k = 1.4e-6 * (600 / Math.min(this.w, this.h)) * Math.min(1, (this.gatherUntil - now) / 1000);
      const cx = this.w / 2;
      for (const p of this.pieces) {
        const b = p.body;
        if (b.isSleeping || !this.inside(p)) continue;
        Body.applyForce(b, b.position, { x: -(b.position.x - cx) * k * b.mass, y: 0 });
      }
    }
    Engine.update(this.engine, 1000 / 60);
    this.draw();
  }

  private drawPiece(ctx: CanvasRenderingContext2D, p: Piece) {
    ctx.save();
    ctx.translate(p.body.position.x, p.body.position.y);
    ctx.rotate(p.body.angle);
    ctx.drawImage(p.sprite.img, -p.cx, -p.cy, p.w, p.h);
    ctx.restore();
  }

  private draw() {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = "#e9ece9";
    ctx.fillRect(0, 0, this.w, this.h);
    // Framework.
    if (this.frame) {
      ctx.fillStyle = "#1d2a22";
      for (const part of this.frame.parts.slice(1)) {
        ctx.beginPath();
        part.vertices.forEach((v, i) => (i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y)));
        ctx.closePath();
        ctx.fill();
      }
    }
    // Components.
    for (const p of this.pieces) this.drawPiece(ctx, p);
  }
}
