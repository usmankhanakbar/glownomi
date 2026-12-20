import { PERIODS, type RoutineExport } from "@/data/routines";

// Draws an exported routine image in the browser. It only ever receives the export model, so it can't show notes,
// schedules, check-ins or anything else from the routine.

export type Layout = "list" | "cover";

const WIDTH = 1080;
const PAD = 90;
const COVER_MIN_HEIGHT = 1350; // 4:5, a common portrait image size

type TextOp = { text: string; font: string; color: string; x: number; y: number };
type Theme = { ink: string; muted: string; cream: string; sage: string; rose: string; serif: string; sans: string };

// Splits text into at most `maxLines` lines no wider than `maxWidth`. A word too long for a line is broken, and text
// that doesn't fit ends with "…".
export function wrapText(text: string, maxWidth: number, measure: (text: string) => number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word;
    if (measure(joined) <= maxWidth) {
      line = joined;
      continue;
    }
    if (line) lines.push(line);
    line = word;
    while (measure(line) > maxWidth && line.length > 1) {
      let cut = line.length - 1;
      while (cut > 1 && measure(line.slice(0, cut)) > maxWidth) cut--;
      lines.push(line.slice(0, cut));
      line = line.slice(cut);
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  let last = lines[maxLines - 1];
  while (last.length > 1 && measure(`${last}…`) > maxWidth) last = last.slice(0, -1);
  return [...lines.slice(0, maxLines - 1), `${last.trimEnd()}…`];
}

function readTheme(): Theme {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    ink: token("--gn-ink", "#29493d"),
    muted: token("--color-text-muted", "#5c6b62"),
    cream: token("--gn-cream", "#fbf8f3"),
    sage: token("--gn-sage", "#e7eee5"),
    rose: token("--gn-rose", "#b77e78"),
    serif: token("--font-serif", "Georgia, serif"),
    sans: token("--font-sans", "Arial, sans-serif"),
  };
}

// Places every line of text from top to bottom and works out how tall the image must be.
function plan(ctx: CanvasRenderingContext2D, theme: Theme, model: RoutineExport, cover: boolean) {
  const ops: TextOp[] = [];
  const x = cover ? WIDTH / 2 : PAD;
  let y = cover ? 190 : 120;
  const add = (text: string, size: number, weight: number, family: string, color: string, maxLines: number, after: number) => {
    const font = `${weight} ${size}px ${family}`;
    ctx.font = font;
    for (const line of wrapText(text, WIDTH - PAD * 2, (t) => ctx.measureText(t).width, maxLines)) {
      ops.push({ text: line, font, color, x, y });
      y += Math.round(size * 1.3);
    }
    y += after;
  };
  add("MY ROUTINE", 26, 600, theme.sans, theme.muted, 1, 16);
  add(model.title, cover ? 84 : 64, 700, theme.serif, theme.ink, cover ? 4 : 3, 30);
  const headerBottom = y + 20;
  y += cover ? 90 : 70;
  for (const group of model.groups) {
    add(PERIODS.find((p) => p.id === group.period)?.label ?? group.period, 36, 700, theme.sans, theme.ink, 1, 14);
    group.products.forEach((name, i) => add(cover ? name : `${i + 1}. ${name}`, 32, 400, theme.sans, theme.ink, 2, 12));
    y += 36;
  }
  const height = Math.max(cover ? COVER_MIN_HEIGHT : 0, y + 130);
  ops.push({ text: "Made with GlowNomi · fictional example products", font: `400 24px ${theme.sans}`, color: theme.muted, x, y: height - 90 });
  return { ops, height, headerBottom };
}

// Returns false when the browser can't draw the image, so the caller can say so instead of failing silently.
export function drawRoutineImage(canvas: HTMLCanvasElement, model: RoutineExport, layout: Layout): boolean {
  try {
    const ctx = canvas.getContext("2d");
    return ctx !== null && paint(canvas, ctx, model, layout === "cover");
  } catch {
    return false; // for example, a browser without a canvas feature used here, such as roundRect
  }
}

function paint(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, model: RoutineExport, cover: boolean): boolean {
  const theme = readTheme();
  const { ops, height, headerBottom } = plan(ctx, theme, model, cover);
  canvas.width = WIDTH; // resizing clears the canvas and resets the drawing state
  canvas.height = height;
  ctx.fillStyle = cover ? theme.sage : theme.cream;
  ctx.fillRect(0, 0, WIDTH, height);
  ctx.fillStyle = cover ? theme.cream : theme.sage;
  ctx.beginPath();
  if (cover) ctx.roundRect(44, 44, WIDTH - 88, height - 88, 40);
  else ctx.rect(0, 0, WIDTH, headerBottom);
  ctx.fill();
  ctx.fillStyle = theme.rose;
  ctx.fillRect(cover ? WIDTH / 2 - 60 : PAD, headerBottom + 10, 120, 6);
  ctx.textBaseline = "top";
  ctx.textAlign = cover ? "center" : "left";
  for (const op of ops) {
    ctx.font = op.font;
    ctx.fillStyle = op.color;
    ctx.fillText(op.text, op.x, op.y);
  }
  return true;
}

// Saves the canvas as a PNG file. Resolves false if the browser can't encode the image.
export function downloadCanvas(canvas: HTMLCanvasElement, filename: string): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => {
        if (!blob) return resolve(false);
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10_000); // after the browser has started the download
        resolve(true);
      }, "image/png");
    } catch {
      resolve(false); // the browser refused to export this canvas
    }
  });
}
