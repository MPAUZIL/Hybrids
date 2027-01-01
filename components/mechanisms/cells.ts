/**
 * Method 8 (Grid) in the browser: the cells of the grid (strips or squares), and drawing both
 * objects through them. Face 0 of a cell is the object in front, face 1 the hidden one.
 * Places are shares of the square (0–1).
 */
import { SQUARES, cellCount } from "@/lib/mechanisms/grid";
import { PAGE, PAPER } from "./pages";

type Point = [number, number];

export interface Cell {
  points: Point[];
  centre: Point;
  /** Direction of the line the cell turns around. */
  axis: number;
}

export interface GridState {
  type: number;
  density: number;
  /** One per cell: 0 = the object in front, 1 = the hidden one. */
  faces: number[];
}

const box = (x: number, y: number, w: number, h: number, axis: number): Cell => ({
  points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]],
  centre: [x + w / 2, y + h / 2],
  axis,
});

/** The strip between the lines x + y = a and x + y = b, inside the square. */
function diagonal(a: number, b: number): Cell {
  const low = (s: number): Point => (s <= 1 ? [0, s] : [s - 1, 1]);
  const high = (s: number): Point => (s <= 1 ? [s, 0] : [1, s - 1]);
  const middle = a < 1 && b > 1;
  return {
    points: [low(a), high(a), ...(middle ? [[1, 0] as Point] : []), high(b), low(b), ...(middle ? [[0, 1] as Point] : [])],
    centre: [(a + b) / 4, (a + b) / 4],
    axis: -Math.PI / 4,
  };
}

/** The cells, left to right, top to bottom (diagonal: from the top left corner to the bottom right). */
export function cellsOf(type: number, n: number): Cell[] {
  return Array.from({ length: cellCount(type, n) }, (_, i) => {
    if (type === 0) return box(i / n, 0, 1 / n, 1, Math.PI / 2);
    if (type === 1) return box(0, i / n, 1, 1 / n, 0);
    if (type === 2) return diagonal((2 * i) / n, (2 * (i + 1)) / n);
    return box((i % n) / n, Math.floor(i / n) / n, 1 / n, 1 / n, Math.PI / 2);
  });
}

/** The cell at a place, or -1 outside the square. */
export function cellAt(type: number, n: number, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= 1 || y >= 1) return -1;
  const col = Math.floor(x * n), row = Math.floor(y * n);
  if (type === 0) return col;
  if (type === 1) return row;
  if (type === 2) return Math.min(n - 1, Math.floor(((x + y) / 2) * n));
  return row * n + col;
}

/** Another grid over the same picture: each new cell shows what was at its centre. */
export function regrid(g: GridState, type: number, density: number): GridState {
  return { type, density, faces: cellsOf(type, density).map(({ centre: [x, y] }) => g.faces[cellAt(g.type, g.density, x, y)] ?? 0) };
}

/** Which faces show, as text: one character per cell, squares in rows. */
export function facesText(g: GridState): string {
  const s = g.faces.join("");
  return g.type === SQUARES ? s.match(new RegExp(`.{${g.density}}`, "g"))!.join(" ") : s;
}

/** The pages ready to draw many times a second, in colour or in black and white. */
export function tone(pages: HTMLCanvasElement[], blackAndWhite: boolean): HTMLCanvasElement[] {
  return pages.map((page) => {
    const out = document.createElement("canvas");
    out.width = page.width;
    out.height = page.height;
    const x = out.getContext("2d")!;
    if (!blackAndWhite) {
      x.drawImage(page, 0, 0);
      return out;
    }
    const img = page.getContext("2d")!.getImageData(0, 0, page.width, page.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    x.putImageData(img, 0, 0);
    return out;
  });
}

const trace = (x: CanvasRenderingContext2D, cell: Cell) => {
  cell.points.forEach(([px, py], i) => (i ? x.lineTo(px * PAGE, py * PAGE) : x.moveTo(px * PAGE, py * PAGE)));
  x.closePath();
};

/**
 * Draws the square. turned: how far each cell has turned, 0 (front) → 1 (hidden object); in between
 * it is seen from the side. lines: whether the grid is drawn. hover: a cell to outline.
 */
export function drawGrid(x: CanvasRenderingContext2D, pages: HTMLCanvasElement[], cells: Cell[], turned: number[], lines: boolean, hover = -1) {
  const page = (face: number) => {
    x.fillStyle = PAPER;
    x.fillRect(0, 0, PAGE, PAGE);
    x.drawImage(pages[face], 0, 0);
  };
  page(0);
  x.save();
  x.beginPath();
  cells.forEach((c, i) => turned[i] >= 1 && trace(x, c));
  x.clip();
  page(1);
  x.restore();

  cells.forEach((c, i) => {
    const t = turned[i];
    if (t <= 0 || t >= 1) return;
    x.fillStyle = "#c9d0cb";
    x.beginPath();
    trace(x, c);
    x.fill();
    const [cx, cy] = [c.centre[0] * PAGE, c.centre[1] * PAGE];
    x.save();
    x.translate(cx, cy);
    x.rotate(c.axis);
    x.scale(1, Math.max(0.01, Math.abs(Math.cos(t * Math.PI))));
    x.rotate(-c.axis);
    x.translate(-cx, -cy);
    x.beginPath();
    trace(x, c);
    x.clip();
    page(t < 0.5 ? 0 : 1);
    x.restore();
  });

  if (lines) {
    x.strokeStyle = "rgba(29,42,34,.38)";
    x.lineWidth = 1.5;
    x.beginPath();
    cells.forEach((c) => trace(x, c));
    x.stroke();
  }
  if (cells[hover]) {
    x.strokeStyle = "#0d9488";
    x.lineWidth = 5;
    x.beginPath();
    trace(x, cells[hover]);
    x.stroke();
  }
}

/** The square as a picture. */
export function gridPicture(pages: HTMLCanvasElement[], g: GridState, lines: boolean): string {
  const c = document.createElement("canvas");
  c.width = c.height = PAGE;
  drawGrid(c.getContext("2d")!, pages, cellsOf(g.type, g.density), g.faces, lines);
  return c.toDataURL("image/png");
}
