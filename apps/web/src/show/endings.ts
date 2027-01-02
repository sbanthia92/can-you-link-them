/**
 * What comes after the check, before the result: the ball in the net for a win, the
 * referee pulling out a card for a broken link, and a shot over the bar for giving up.
 * Every frame depends only on the time.
 */
import {
  box,
  clamp,
  disc,
  INK,
  into,
  mix,
  NAVY,
  ORANGE,
  out,
  pop,
  ramp,
  say,
  SOFT,
  type Stage,
} from "./stage";

interface Point {
  x: number;
  y: number;
}
type Ctx = Stage["c"];

/** Seconds from the kick to the net, and until the last star has settled. */
const FLIGHT = 0.72;
export const WIN_LENGTH = 3.9;
export const CARD_LENGTH = 3.2;
export const MISS_LENGTH = 3.2;
/** When the ball is in the net. */
export const GOAL_AT = FLIGHT;
/** When the card is up. */
export const CARD_AT = 1.7;

/** Goes through the points, and closes the shape. */
function shape(c: Ctx, points: Point[]): void {
  c.beginPath();
  for (const { x, y } of points) c.lineTo(x, y);
  c.closePath();
}
const around = (n: number, r: (i: number) => number, from: number, at: Point = { x: 0, y: 0 }) =>
  Array.from({ length: n }, (_, i) => {
    const a = from + (i * 2 * Math.PI) / n;
    return { x: at.x + Math.cos(a) * r(i), y: at.y + Math.sin(a) * r(i) };
  });

function ball(c: Ctx, at: Point, r: number, turn: number, alpha = 1): void {
  c.save();
  c.globalAlpha *= alpha;
  c.translate(at.x, at.y);
  c.rotate(turn);
  disc(c, 0, 0, r);
  c.fillStyle = "#f6f7fb";
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = c.strokeStyle = "#101a38";
  c.lineWidth = r * 0.06;
  const patch = (from: number, p?: Point) => {
    shape(
      c,
      around(5, () => r * 0.34, from, p),
    );
    c.fill();
  };
  patch(-Math.PI / 2);
  const on = (a: number, d: number): Point => ({ x: Math.cos(a) * r * d, y: Math.sin(a) * r * d });
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + i * Math.PI * 0.4;
    const next = a + Math.PI * 0.2;
    const seam = (...points: Point[]) => {
      c.beginPath();
      for (const p of points) c.lineTo(p.x, p.y);
      c.stroke();
    };
    seam(on(a, 0.34), on(a, 0.66), on(next, 0.78));
    seam(on(a, 0.66), on(a - Math.PI * 0.2, 0.78));
    patch(next + Math.PI, on(next, 1.04));
  }
  c.restore();
  c.rotate(-turn);
  const shade = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  shade.addColorStop(0, "#ffffff00");
  shade.addColorStop(0.7, "#0b153014");
  shade.addColorStop(1, "#0b153066");
  c.fillStyle = shade;
  disc(c, 0, 0, r);
  c.fill();
  c.restore();
}

/** The ball with a short trail behind it, `u` seconds after the kick. */
function flying(c: Ctx, u: number, where: (u: number) => Point & { r: number }): void {
  for (let i = 4; i >= 0; i--) {
    const v = u - i * 0.022;
    if (v < 0) continue;
    const b = where(v);
    ball(c, b, b.r, v * 9, i ? 0.1 : 1);
  }
}

const goalBox = ({ w, h }: Stage) => ({
  left: w * 0.08,
  right: w * 0.92,
  top: h * 0.17,
  bottom: h * 0.76,
  post: Math.max(9, w * 0.028),
});

function ground(s: Stage): void {
  const { c, w, h } = s;
  const { bottom } = goalBox(s);
  c.fillStyle = "#0d1a3c";
  c.fillRect(0, 0, w, bottom);
  c.fillStyle = "#14402f";
  c.fillRect(0, bottom, w, h - bottom);
  c.fillStyle = "#ffffff26";
  c.fillRect(0, bottom - 1, w, 2.5);
}

/** The goal. `hit` is where and how long ago (in seconds) the ball met the net. */
function goal(s: Stage, hit: (Point & { ago: number }) | null, net = "#dfe6f5", alpha = 0.34) {
  const { c, w, h } = s;
  const g = goalBox(s);
  const [nx, ny] = [13, 10];
  const back = { x: g.left + w * 0.07, y: g.top + h * 0.05 };
  const size = { w: g.right - g.left - w * 0.14, h: g.bottom - h * 0.045 - back.y };
  /** A knot of the net: pulled towards the ball, then a wave runs out from it. */
  const knot = (i: number, j: number): Point => {
    const x = back.x + (size.w * i) / nx;
    const y = back.y + (size.h * j) / ny;
    if (!hit || hit.ago <= 0) return { x, y };
    const [dx, dy, t] = [hit.x - x, hit.y - y, hit.ago];
    const d = Math.hypot(dx, dy);
    const reach = w * 0.2;
    const pull =
      0.62 *
      Math.exp(-2.3 * t) *
      Math.cos(t * 11) *
      ramp(t, 0, 0.09, out) *
      Math.exp((-d * d) / (2 * reach * reach));
    const wave =
      Math.sin((d / w) * 16 - t * 15) *
      Math.exp(-2.6 * t) *
      w *
      0.018 *
      clamp((t * w * 2.4) / Math.max(d, 1) - 1);
    return {
      x: x + dx * pull + (d ? dx / d : 0) * wave,
      y: y + dy * pull + (d ? dy / d : 0) * wave,
    };
  };
  c.save();
  c.strokeStyle = net;
  c.globalAlpha *= alpha;
  c.lineWidth = 1.3;
  c.beginPath();
  const thread = (points: Point[]) =>
    points.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  const upTo = (n: number) => Array.from({ length: n + 1 }, (_, i) => i);
  for (const j of upTo(ny)) {
    const y = g.top + ((g.bottom - g.top) * j) / ny;
    const row = upTo(nx).map((i) => knot(i, j));
    thread([{ x: g.left, y }, ...row, { x: g.right, y }]);
  }
  for (const i of upTo(nx)) {
    const x = g.left + ((g.right - g.left) * i) / nx;
    thread([{ x, y: g.top }, ...upTo(ny).map((j) => knot(i, j))]);
  }
  c.stroke();
  c.restore();
  c.save();
  c.lineCap = c.lineJoin = "round";
  c.strokeStyle = INK;
  c.lineWidth = g.post;
  c.beginPath();
  c.moveTo(g.left, g.bottom);
  c.lineTo(g.left, g.top);
  c.lineTo(g.right, g.top);
  c.lineTo(g.right, g.bottom);
  c.stroke();
  c.restore();
}

/** A win: in the net, then the stars that were won. `u` counts from the kick. */
export function drawWin(s: Stage, u: number, stars: number): void {
  const { c, w, h } = s;
  const target = { x: w * 0.7, y: h * 0.34, r: w * 0.066 };
  const v = u - FLIGHT;
  const hit = { x: target.x, y: target.y, ago: v };
  ground(s);
  c.save();
  if (v > 0) c.translate(0, Math.sin(v * 50) * 5 * Math.exp(-7 * v));
  goal(s, hit);
  if (v < 0)
    flying(c, u, (at) => {
      const e = 1 - (1 - at / FLIGHT) ** 1.7;
      const bend = { x: w * 0.2, y: h * 0.3 };
      const curve = (a: number, b: number, to: number) =>
        (1 - e) ** 2 * a + 2 * e * (1 - e) * b + e * e * to;
      return {
        x: curve(w * 0.46, bend.x, target.x),
        y: curve(h * 1.12, bend.y, target.y),
        r: 1 / mix(1 / (w * 0.34), 1 / target.r, e),
      };
    });
  else {
    // Held by the net for a moment, then it drops and bounces.
    const floor = goalBox(s).bottom - target.r * 0.9;
    const bounce = v - 0.6;
    const y =
      bounce > 0
        ? floor - Math.abs(Math.sin(bounce * 8)) * h * 0.05 * Math.exp(-4 * bounce)
        : mix(target.y, floor, clamp((v - 0.1) / 0.5) ** 2);
    const x = target.x + Math.sin(Math.min(v, 0.1) * 15) * 4;
    ball(c, { x, y }, target.r * (1 - 0.1 * ramp(v, 0, 0.1)), u * 6);
  }
  c.restore();

  const flood = ramp(v, 0.55, 1.15);
  if (flood <= 0) return;
  c.save();
  disc(c, target.x, target.y, flood * Math.hypot(w, h) * 1.02);
  c.clip();
  c.fillStyle = ORANGE;
  c.fillRect(0, 0, w, h);
  goal(s, hit, NAVY, 0.13);
  say(s, "Linked", { x: w / 2, y: h * 0.4, w: w * 0.68, h: h * 0.3, max: 120 }, NAVY, {
    rise: v - 0.85,
  });
  const size = Math.min(w * 0.1, h * 0.065);
  for (let i = 0; i < 3; i++) {
    const q = (v - 1.25 - i * 0.2) / 0.34;
    if (q <= 0) continue;
    const r = size * Math.max(0, pop(q));
    c.save();
    // A star that was lost on the way stays pale.
    c.globalAlpha = i < stars ? 1 : 0.2;
    c.translate(w / 2 + (i - 1) * size * 2.5, h * 0.64 - (i === 1 ? size * 0.25 : 0));
    c.rotate((1 - clamp(q)) * -1.2);
    shape(
      c,
      around(10, (k) => (k % 2 ? r * 0.5 : r * 1.06), -Math.PI / 2),
    );
    c.fillStyle = NAVY;
    c.fill();
    c.restore();
  }
  c.restore();
}

/** Giving up: the ball goes over the bar, still rising as it leaves the picture. */
export function drawMiss(s: Stage, u: number): void {
  const { c, w, h } = s;
  ground(s);
  goal(s, null);
  if (u > 0 && u < 0.95)
    flying(c, u, (at) => {
      const e = 1 - (1 - at / 0.95) ** 1.5;
      return {
        x: mix(w * 0.46, w * 0.8, e ** 1.25),
        y: mix(h * 1.12, -h * 0.09, e),
        r: 1 / mix(1 / (w * 0.34), 1 / (w * 0.05), e),
      };
    });
  const k = u - 1;
  const dark = ramp(k, 0, 0.5);
  if (dark <= 0) return;
  c.save();
  c.globalAlpha = dark * 0.72;
  c.fillStyle = NAVY;
  c.fillRect(0, 0, w, h);
  c.restore();
  say(s, "No\u00a0goal", { x: w / 2, y: h * 0.42, w: w * 0.72, h: h * 0.3, max: 100 }, INK, {
    rise: k - 0.1,
  });
  say(s, "You gave up", { x: w / 2, y: h * 0.53, w: w - 60, h: 30, max: 21 }, SOFT, {
    weight: 600,
    alpha: ramp(k, 0.6, 0.9),
  });
}

const SKIN = "#c08a63";
const SHADE = "#a87350";
const SHIRT = "#14161d";
const CARD = { yellow: "#ffcf33", red: "#ff4d4f" };
/** The chest pocket, from the middle of the shirt. */
const POCKET = { x: 34, y: 176, w: 100, h: 122 };

/** The referee from the neck down, so it is nobody in particular. */
function torso(c: Ctx, bottom: number): void {
  c.fillStyle = SHADE;
  c.fillRect(-36, -400, 72, 480);
  c.fillStyle = "#0003";
  c.fillRect(-36, 20, 72, 26);
  c.fillStyle = SHIRT;
  c.beginPath();
  c.moveTo(-52, 52);
  c.bezierCurveTo(-110, 72, -160, 78, -178, 120);
  c.bezierCurveTo(-196, 190, -206, 260, -214, 330);
  c.lineTo(-146, 350);
  c.lineTo(-138, bottom);
  c.lineTo(138, bottom);
  c.lineTo(146, 350);
  c.lineTo(214, 330);
  c.bezierCurveTo(206, 260, 196, 190, 178, 120);
  c.bezierCurveTo(160, 78, 110, 72, 52, 52);
  c.quadraticCurveTo(0, 112, -52, 52);
  c.fill();
  const line = (color: string, width: number, draw: () => void) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    draw();
    c.stroke();
  };
  c.lineJoin = "round";
  line("#ffffff1c", 2, () => {
    c.moveTo(-140, 200);
    c.lineTo(-146, 350);
    c.moveTo(140, 200);
    c.lineTo(146, 350);
    c.moveTo(0, 92);
    c.lineTo(0, bottom);
  });
  line(INK, 11, () => {
    c.moveTo(-54, 50);
    c.quadraticCurveTo(0, 116, 54, 50);
  });
  // The whistle on its cord.
  line(ORANGE, 3, () => {
    c.moveTo(-40, 62);
    c.lineTo(-22, 196);
    c.lineTo(38, 64);
  });
  c.save();
  c.translate(-22, 204);
  c.rotate(0.25);
  c.fillStyle = "#dfe5f0";
  box(c, -8, -8, 34, 13, 4);
  c.fill();
  disc(c, -4, 6, 13);
  c.fill();
  c.fillStyle = SHIRT;
  disc(c, -4, 6, 5);
  c.fill();
  c.restore();
  const { x, y, w, h } = POCKET;
  c.fillStyle = "#05060a";
  c.fillRect(x + 3, y - 5, w - 6, 9);
  c.fillStyle = "#232734";
  box(c, x, y, w, h, [3, 3, 16, 16]);
  c.fill();
  c.strokeStyle = "#ffffff30";
  c.lineWidth = 2;
  c.stroke();
  c.fillStyle = "#303546";
  c.fillRect(x, y, w, 16);
}

function arm(c: Ctx): void {
  c.fillStyle = SKIN;
  shape(c, [
    { x: -19, y: 0 },
    { x: 19, y: 0 },
    { x: 29, y: 150 },
    { x: -29, y: 150 },
  ]);
  c.fill();
  c.fillStyle = INK;
  box(c, -35, 132, 70, 16, 5);
  c.fill();
  c.fillStyle = SHIRT;
  shape(c, [
    { x: -33, y: 146 },
    { x: 33, y: 146 },
    { x: 50, y: 520 },
    { x: -50, y: 520 },
  ]);
  c.fill();
}

/** The fist with its fingers behind the card and its thumb in front. */
function hand(c: Ctx, card: string | null): void {
  c.fillStyle = SKIN;
  box(c, -27, -44, 54, 56, 20);
  c.fill();
  c.fillStyle = SHADE;
  [-62, -46, -30].forEach((y, i) => {
    box(c, 8, y - 8, 42 - i * 3, 15, 7.5);
    c.fill();
  });
  if (card) {
    c.fillStyle = "#0004";
    box(c, -37, -146, 84, 118, 8);
    c.fill();
    c.fillStyle = card;
    box(c, -40, -150, 84, 118, 8);
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = "#ffffff30";
    shape(c, [
      { x: -40, y: -150 },
      { x: 18, y: -150 },
      { x: -20, y: -32 },
      { x: -40, y: -32 },
    ]);
    c.fill();
    c.restore();
  }
  c.fillStyle = SKIN;
  box(c, -27, -26, 54, 38, 17);
  c.fill();
  c.translate(-20, -14);
  c.rotate(0.32);
  box(c, -9, -50, 19, 62, 9.5);
  c.fill();
  c.fillStyle = "#e0b394";
  box(c, -4, -46, 10, 12, 5);
  c.fill();
}

/** A broken link: a hand goes into the chest pocket, pulls out the card and holds it up. */
export function drawCard(s: Stage, t: number, card: "yellow" | "red"): void {
  const { c, w, h } = s;
  const shown = ramp(t, 0, 0.3);
  if (shown <= 0) return;
  const unit = Math.min(w / 360, h / 500);
  const red = card === "red";
  c.save();
  c.globalAlpha = shown;
  c.fillStyle = "#22336a";
  c.fillRect(0, 0, w, h);
  c.globalAlpha = ramp(t, 1.45, 1.95);
  c.fillStyle = red ? "#5a1426" : "#14224a";
  c.fillRect(0, 0, w, h);
  c.restore();

  // The body sinks out of the picture as the card comes up.
  const top =
    h * 0.02 +
    (1 - ramp(t, 0, 0.45)) * h * 0.1 +
    ramp(t, 1.4, 1.95, into) * h * 0.12 +
    Math.sin(t * 2) * 1.5;
  c.save();
  c.globalAlpha = shown * (1 - ramp(t, 1.42, 1.8));
  c.translate(w / 2, top);
  c.scale(unit, unit);
  torso(c, h / unit + 40);
  c.restore();

  const pocket = { x: w / 2 + 84 * unit, y: top + (POCKET.y - 14) * unit };
  const reach = ramp(t, 0.3, 0.72);
  const dip = ramp(t, 0.7, 0.92);
  const pull = ramp(t, 1, 1.34);
  const swing = ramp(t, 1.32, 1.85);
  const raise = ramp(t, 1.32, 1.9, pop);
  const at = {
    x: mix(mix(w * 0.05, pocket.x, reach), w * 0.5, raise),
    y: mix(
      mix(h * 1.15, pocket.y - 46 * unit, reach) + (60 * dip - 150 * pull) * unit,
      h * 0.7,
      raise,
    ),
  };
  const size = mix(unit, Math.min(w / 360, h / 530) * 1.62, raise);
  if (t > 0.28) {
    c.save();
    c.translate(at.x, at.y);
    c.scale(size, size);
    c.rotate(mix(mix(0.15, 1.25, reach), -0.1, swing));
    arm(c);
    c.restore();
    c.save();
    if (t < 1.34) {
      // What is in the pocket is hidden by it.
      c.beginPath();
      c.rect(-50, -h, w + 100, pocket.y + 14 * unit + h);
      c.clip();
    }
    c.translate(at.x, at.y);
    c.scale(size, size);
    c.rotate(mix(mix(0.5, 3, reach) - 0.25 * pull, -0.06, swing));
    hand(c, t > 0.92 ? CARD[card] : null);
    c.restore();
  }
  const title = { x: w / 2, y: h * 0.1, w: w - 40, h: h * 0.12, max: 60 };
  say(s, red ? "Red card" : "Yellow card", title, INK, { rise: t - 1.7 });
  say(
    s,
    red ? "That was your last try" : "You have one more try",
    { x: w / 2, y: h * 0.18, w: w - 60, h: 28, max: 19 },
    SOFT,
    { weight: 600, alpha: ramp(t, 2.1, 2.4) },
  );
}
