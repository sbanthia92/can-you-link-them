/** Drawing helpers for the show: easing, and words that fit the room they get. */

export interface Stage {
  c: CanvasRenderingContext2D;
  /** Size in CSS px. */
  w: number;
  h: number;
  /** Text sizes already worked out at this size. */
  fits: Map<string, Fit>;
}
interface Fit {
  size: number;
  lines: string[];
}

export const INK = "#f2f4f8";
export const SOFT = "#dbe2ef";
export const NAVY = "#0b1530";
export const ORANGE = "#ff8a3d";
export const GREY = "#39445f";

export const clamp = (t: number, a = 0, b = 1) => Math.max(a, Math.min(b, t));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
type Ease = (t: number) => number;
export const inOut: Ease = (t) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);
export const gentle: Ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
export const out: Ease = (t) => 1 - (1 - t) ** 4;
export const into: Ease = (t) => t ** 3;
/** Overshoots a little, then settles. */
export const pop: Ease = (t) => {
  const x = clamp(t) - 1;
  return 1 + 2.9 * x ** 3 + 1.9 * x * x;
};
/** 0 before `a`, 1 after `b`, eased in between. */
export const ramp = (t: number, a: number, b: number, ease = inOut) =>
  ease(clamp((t - a) / (b - a)));

const setFont = (c: Stage["c"], size: number, weight: number) =>
  (c.font = `${weight} ${size}px "Space Grotesk", system-ui, sans-serif`);

/** The biggest size at which the words fit, over as many lines as that needs. */
export function fit(s: Stage, text: string, w: number, h: number, max: number, weight = 700): Fit {
  const [room, height] = [Math.max(w, 20), Math.max(h, 14)];
  const key = [text, Math.round(room), Math.round(height), Math.round(max), weight].join("|");
  const known = s.fits.get(key);
  if (known) return known;
  const words = text.split(" ");
  let best: Fit = { size: 0, lines: [text] };
  setFont(s.c, 100, weight);
  for (let breaks = 0; breaks < 1 << (words.length - 1); breaks++) {
    const lines = [words[0]!];
    words.slice(1).forEach((word, i) => {
      if ((breaks >> i) & 1) lines.push(word);
      else lines[lines.length - 1] += ` ${word}`;
    });
    const widest = Math.max(...lines.map((l) => s.c.measureText(l).width));
    const size = Math.min(max, (100 * room) / widest, height / lines.length);
    if (size > best.size + 0.5) best = { size, lines };
  }
  s.fits.set(key, best);
  return best;
}

/** Writes centred words in a box. With `rise` (seconds), each line comes up from below. */
export function say(
  s: Stage,
  text: string,
  box: { x: number; y: number; w: number; h: number; max: number },
  color: string,
  { weight = 700, alpha = 1, rise }: { weight?: number; alpha?: number; rise?: number } = {},
): void {
  const { c } = s;
  const { size, lines } = fit(s, text, box.w, box.h, box.max, weight);
  c.save();
  setFont(c, size, weight);
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  c.fillStyle = color;
  c.globalAlpha *= alpha;
  lines.forEach((line, i) => {
    const top = box.y - (lines.length * size) / 2 + i * size;
    if (rise === undefined) return c.fillText(line, box.x, top + size * 0.83);
    const r = ramp(rise - i * 0.12, 0, 0.6, out);
    if (r <= 0) return;
    c.save();
    c.beginPath();
    c.rect(0, top - size * 0.12, s.w, size * 1.22);
    c.clip();
    c.fillText(line, box.x, top + size * 0.83 + size * 1.25 * (1 - r));
    c.restore();
  });
  c.restore();
}

/** Seasons or a small note; a comma starts a new line. */
export function note(
  s: Stage,
  text: string,
  x: number,
  y: number,
  color: string,
  size: number,
  alpha = 1,
): void {
  const { c } = s;
  c.save();
  setFont(c, size, 600);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = color;
  c.globalAlpha *= alpha;
  text.split(", ").forEach((line, i) => c.fillText(line, x, y + i * size * 1.25));
  c.restore();
}

export function disc(c: Stage["c"], x: number, y: number, r: number): void {
  c.beginPath();
  c.arc(x, y, Math.max(0, r), 0, 7);
}
export function box(
  c: Stage["c"],
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | number[],
): void {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
