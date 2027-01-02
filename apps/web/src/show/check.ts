/**
 * The check: two careers run past each other like film, and the window in the middle
 * closes on exactly the time the two shared. Every frame depends only on the time.
 */
import { seasonLabel } from "@cylt/engine";
import { kitOf } from "../kits";
import { HOLD, type Run, type Span, type Step } from "./careers";
import {
  box,
  clamp,
  fit,
  gentle,
  GREY,
  INK,
  mix,
  NAVY,
  note,
  ORANGE,
  out,
  ramp,
  say,
  SOFT,
  type Stage,
} from "./stage";

export interface Check {
  steps: Step[];
  end: number;
  /** Ends on a poster of the whole link. */
  won: boolean;
  /** First and last season of the data. */
  seasons: Span;
  nameOf: (id: string) => string;
}
type LinkShown = Step["link"];

const HEAD = 70;
const GAP = 58;
const LEFT = 10;
const DIM = "#8492b0";

/** Row height: as tall as it can be while all the shared time still fits. */
export function rowHeight(h: number, windows: Span[]): number {
  const span = windows[windows.length - 1]![1] - windows[0]![0];
  const shortest = Math.min(...windows.map(([a, b]) => b - a));
  return Math.min(shortest < 1 ? 96 : 74, (h - HEAD - 56) / span);
}

/** "Kevin De Bruyne" in two: a small first name, and the surname kept on one line. */
function splitName(name: string): [string, string] {
  const words = name.split(" ");
  const before = words[words.length - 2];
  const from = words.length > 2 && before === before!.toLowerCase() ? -2 : -1;
  return [words.slice(0, from).join(" "), words.slice(from).join("\u00a0")];
}

function playerName(s: Stage, name: string, x: number, y: number, w: number): void {
  const [first, last] = splitName(name);
  const { size } = fit(s, last, w, 40, 25);
  if (first)
    say(s, first, { x, y: y - size * 0.78, w, h: 20, max: 16 }, SOFT, {
      weight: 600,
    });
  say(s, last, { x, y: y + 4, w, h: 40, max: 25 }, INK);
}

/** A block in the club's colour, or grey for no link. */
function block(
  s: Stage,
  link: LinkShown,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const { c } = s;
  c.fillStyle = link ? kitOf(link.club).main : GREY;
  box(c, x, y, w, Math.max(2, h), r);
  c.fill();
  c.strokeStyle = "#ffffff22";
  c.lineWidth = 1;
  c.stroke();
}

/** The club and seasons, big. `small` is 1 for the big one and 0 for the poster's. */
function bandText(
  s: Stage,
  link: LinkShown,
  y: number,
  h: number,
  rise: number,
  big: number,
): void {
  const ink = link ? kitOf(link.club).text : INK;
  const lines = link ? link.seasons.split(", ").length : 1;
  const small = Math.min(mix(13, 19, big), (h * 0.45) / (lines * 1.25));
  const room = {
    x: s.w / 2,
    y: y - lines * small * 0.62,
    w: s.w - 44,
    h: h - lines * small * 1.25 - mix(14, 40, big),
    max: mix(34, 72, big),
  };
  const text = link ? link.club : "No link";
  const f = fit(s, text, room.w, room.h, room.max);
  say(s, text, room, ink, { rise });
  note(
    s,
    link ? link.seasons : "no shared club and season",
    s.w / 2,
    room.y + (f.lines.length * f.size) / 2 + small * 0.8,
    ink,
    link ? small : 15,
    ramp(rise, 0.45, 0.75),
  );
}

export function drawCheck(s: Stage, t: number, check: Check): void {
  const { c, w: W, h: H } = s;
  const { steps, end, won, nameOf } = check;
  const k = Math.max(0, steps.filter((p) => t >= p.at).length - 1);
  const p = steps[k]!;
  const prev = steps[k - 1];
  const { link } = p;
  const u = t - p.at;
  const mid = HEAD + (H - HEAD) / 2;
  const col = (W - 2 * LEFT - GAP) / 2;
  const right = LEFT + col + GAP;
  const bandH = (H - HEAD) * 0.56;

  const closed = u >= p.match;
  const filled = u - p.match - HOLD;
  const poster = won ? ramp(t, end - 0.1, end + 0.9) : 0;
  const intro = k ? 1 : ramp(t, 0, 0.55, out);
  const slide = ramp(u, 0.05, 0.65);
  const moving = prev !== undefined && u < 0.7;
  const move = ramp(u, 0, 0.7);
  const row = prev
    ? mix(rowHeight(H, prev.windows), rowHeight(H, p.windows), move)
    : rowHeight(H, p.windows);
  const pos = moving
    ? mix(prev.scrollTo, p.scrollFrom + 0.5, move)
    : mix(p.scrollFrom + 0.5, p.scrollTo, ramp(u, 0.7, p.match, gentle));
  const Y = (season: number) => mid + (season - pos) * row;

  const grow = ramp(filled, 0, 0.5);
  const leaving = prev ? 1 - ramp(u, 0, 0.4) : 0;
  const covered = Math.max(grow, leaving);
  // The window looks at one season, then closes on just the shared time.
  const close = ramp(u, p.match - 0.3, p.match + 0.1, out);
  const windows = p.windows.map(([a, b], i) => ({
    top: i ? Y(a) : mix(mid - row / 2, Y(a), close),
    bottom: i ? Y(b) : mix(mid + row / 2, Y(b), close),
    alpha: i ? close : 1,
  }));

  c.fillStyle = NAVY;
  c.fillRect(0, 0, W, H);

  const reel = (career: Run[], x: number) => {
    if (x > W || x < -col) return;
    c.save();
    c.globalAlpha = mix(1, 0.22, covered) * (1 - ramp(poster, 0, 0.4)) * intro;
    for (const { club, span } of career) {
      const [top, bottom] = [Y(span[0]), Y(span[1])];
      if (bottom < HEAD - 20 || top > H + 20) continue;
      block(s, { club, seasons: "" }, x, top + 1.5, col, bottom - top - 3, 8);
      if (Math.min(bottom, H) - Math.max(top, HEAD) < 16) continue;
      const ink = kitOf(club).text;
      const label = (y: number, h: number, alpha = 1) => {
        if (h > 10) say(s, club, { x: x + col / 2, y, w: col - 18, h, max: 21 }, ink, { alpha });
      };
      const h = Math.min(bottom - top - 8, 46);
      const lowest = top + h / 2 + 4;
      const y = clamp(mid, lowest, Math.max(lowest, bottom - h / 2 - 4));
      // At the match the club's name moves into the window, and into each later one.
      const own = p.windows.flatMap(([a, b], i) =>
        club === link?.club && b > span[0] && a < span[1] ? [windows[i]!] : [],
      );
      const near = moving ? 0 : close;
      if (!own.length) label(y, h);
      own.forEach((win, i) => {
        const inside = Math.min(46, win.bottom - win.top - 10);
        const centre = (win.top + win.bottom) / 2;
        if (i) label(centre, inside, near);
        else label(mix(y, centre, near), mix(h, Math.min(h, inside), near));
      });
    }
    c.restore();
  };
  if (moving) {
    reel(prev.careers[0], mix(LEFT, -col - 20, slide));
    reel(p.careers[0], mix(right, LEFT, slide));
    reel(p.careers[1], mix(W + 20, right, slide));
  } else {
    reel(p.careers[0], LEFT - (1 - intro) * 40);
    reel(p.careers[1], right + (1 - intro) * 40);
  }

  // The seasons between the two.
  if (poster < 0.5)
    for (let season = check.seasons[0]; season <= check.seasons[1]; season++) {
      const own = p.windows.find(([a, b]) => b > season && a < season + 1);
      const inside = own && (Y(Math.max(season, own[0])) + Y(Math.min(season + 1, own[1]))) / 2;
      const y =
        inside !== undefined && link && !moving
          ? mix(Y(season + 0.5), inside, close)
          : Y(season + 0.5);
      if (y < HEAD + 6 || y > H - 4) continue;
      const on = closed ? Number(!!own) : clamp(1 - Math.abs(season + 0.5 - pos) * 1.4);
      const alpha = (1 - covered) * intro * (prev ? ramp(u, 0.5, 0.75) : 1) * mix(0.7, 1, on);
      note(s, seasonLabel(season), W / 2, y, on > 0.4 ? INK : DIM, mix(13, 15, on), alpha);
    }

  if (poster <= 0 && u > 0.55 && grow < 1)
    for (const { top, bottom, alpha } of windows) {
      c.globalAlpha = ramp(u, 0.55, 0.75) * alpha * (1 - grow);
      c.strokeStyle = link || !closed ? ORANGE : DIM;
      c.lineWidth =
        3 +
        1.5 * ramp(u, p.match - 0.1, p.match + 0.1) * (1 - ramp(u, p.match + 0.1, p.match + 0.35));
      box(c, 4, top - 1, W - 8, Math.max(2, bottom - top + 2), 10);
      c.stroke();
      c.globalAlpha = 1;
    }

  if (leaving > 0 && prev) {
    c.save();
    c.globalAlpha = leaving;
    block(s, prev.link, 0, mid - bandH / 2, W, bandH, 0);
    bandText(s, prev.link, mid, bandH, 99, 1);
    c.restore();
  }
  if (filled >= 0 && poster <= 0) {
    c.save();
    if (link)
      // Every shared stretch fills, and they grow into one band.
      for (const { top, bottom } of windows) {
        const y = mix(top, mid - bandH / 2, grow);
        c.globalAlpha = ramp(filled, 0, 0.18, out);
        block(
          s,
          link,
          mix(4, 0, grow),
          y,
          mix(W - 8, W, grow),
          mix(bottom, mid + bandH / 2, grow) - y,
          mix(10, 0, grow),
        );
      }
    else {
      c.translate(Math.sin(filled * 40) * 8 * clamp(1 - filled / 0.6), 0);
      c.globalAlpha = grow;
      block(s, null, 0, mid - bandH / 2, W, bandH, 0);
    }
    c.globalAlpha = 1;
    bandText(s, link, mid, bandH, filled - 0.25, 1);
    c.restore();
  }

  if (poster > 0) {
    const n = steps.length;
    const strip = n > 3 ? 30 : 34;
    const h = (H - (n + 1) * strip - 8) / n;
    steps.forEach((step, j) => {
      const last = j === n - 1;
      const delay = 0.1 + (n - 2 - j) * 0.12;
      const q = last ? poster : ramp(t, end + delay, end + delay + 0.8);
      const y = 4 + strip + j * (h + strip);
      const top = last ? mix(mid - bandH / 2, y, q) : y - (1 - q) * H;
      const height = last ? mix(bandH, h, q) : h;
      c.fillStyle = kitOf(step.link!.club).main;
      c.fillRect(0, top, W, height);
      bandText(s, step.link, top + height / 2, height, 99, last ? 1 - q : 0);
    });
    [steps[0]!.from, ...steps.map((step) => step.to)].forEach((id, j) => {
      const at = { x: W / 2, y: 4 + strip / 2 + j * (h + strip), w: W - 40, h: strip, max: 20 };
      say(s, nameOf(id), at, INK, { alpha: ramp(t, end + 0.6 + j * 0.08, end + 1 + j * 0.08) });
    });
  }

  if (poster < 1) {
    c.save();
    c.globalAlpha = 1 - ramp(poster, 0, 0.35);
    c.fillStyle = NAVY;
    c.fillRect(0, 0, W, HEAD - 6);
    c.globalAlpha *= intro;
    const head = (id: string, x: number) =>
      playerName(s, nameOf(id), x + col / 2, HEAD / 2 + 6, col + 10);
    if (moving) {
      head(prev.from, mix(LEFT, -col - 20, slide));
      head(p.from, mix(right, LEFT, slide));
      head(p.to, mix(W + 20, right, slide));
    } else {
      head(p.from, LEFT);
      head(p.to, right);
    }
    c.restore();
  }
}
