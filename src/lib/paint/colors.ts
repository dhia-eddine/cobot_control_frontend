/** A glue as the charts and the paint panel need it. Colours are lower-case hex. */
export interface GlueColor {
  color: string;
  name: string;
}

/** Colours offered when creating a glue. The user can also pick any other. */
export const SUGGESTED_COLORS: GlueColor[] = [
  { color: "#f59e0b", name: "Amber" },
  { color: "#ea580c", name: "Orange" },
  { color: "#dc2626", name: "Red" },
  { color: "#db2777", name: "Pink" },
  { color: "#9333ea", name: "Purple" },
  { color: "#2563eb", name: "Blue" },
  { color: "#0891b2", name: "Cyan" },
  { color: "#0d9488", name: "Teal" },
  { color: "#16a34a", name: "Green" },
  { color: "#facc15", name: "Yellow" },
  { color: "#78350f", name: "Brown" },
  { color: "#f1f5f9", name: "White" },
  { color: "#18181b", name: "Black" },
];

const NAMES = new Map(SUGGESTED_COLORS.map((c) => [c.color, c.name]));

/** The user's name for a colour, or our own when the glues are not loaded. */
export function glueName(color: string | null | undefined, glues: GlueColor[] = []): string {
  if (!color) return "Colour not recorded";
  const c = color.toLowerCase();
  return glues.find((g) => g.color === c)?.name ?? NAMES.get(c) ?? c;
}

/** `glues`, plus any other colour that jobs were painted with. */
export function withUsedColors(glues: GlueColor[], jobs: { glueColor?: string | null }[]): GlueColor[] {
  const known = new Set(glues.map((g) => g.color));
  const extra = new Set(jobs.flatMap((j) => (j.glueColor && !known.has(j.glueColor.toLowerCase()) ? [j.glueColor.toLowerCase()] : [])));
  return [...glues, ...[...extra].map((color) => ({ color, name: glueName(color) }))];
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Too light to be seen on white without an edge. */
export function isPale(hex: string): boolean {
  const [r, g, b] = rgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 215;
}

/** Hard to tell apart in a chart ("redmean" distance; black to white is about 765). */
export function looksLike(a: string, b: string): boolean {
  const [x, y] = [rgb(a), rgb(b)];
  const m = (x[0] + y[0]) / 2;
  const [dr, dg, db] = x.map((v, i) => v - y[i]);
  return Math.sqrt((2 + m / 256) * dr * dr + 4 * dg * dg + (2 + (255 - m) / 256) * db * db) < 70;
}

const linear = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
/** Black or white, whichever is easier to read on this colour. */
export function inkOn(hex: string): string {
  const [r, g, b] = rgb(hex).map(linear);
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (light + 0.05) >= (light + 0.05) / 0.05 ? "#ffffff" : "#0b1214";
}
