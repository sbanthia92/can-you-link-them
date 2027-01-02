/**
 * What plays between an answer and its result: the check, then a goal, a card, or a
 * shot over the bar after giving up. It plays in full with Reduce Motion on, because
 * the player asks for it with a tap and can skip it.
 */
import { getPlayer, type LinkResult, type Pack } from "@cylt/engine";
import { useEffect, useRef } from "react";
import { buzz } from "../native";
import { planCheck } from "./careers";
import { drawCheck, type Check } from "./check";
import {
  CARD_AT,
  CARD_LENGTH,
  drawCard,
  drawMiss,
  drawWin,
  GOAL_AT,
  MISS_LENGTH,
  WIN_LENGTH,
} from "./endings";
import { clamp, NAVY, ramp, type Stage } from "./stage";

export type Ending = "win" | "yellow" | "red" | "quit";
type Buzz = Parameters<typeof buzz>[0];

/** The poster of a win stays this long before the goal slides up over it. */
const POSTER = 1.5;
const SLIDE = 0.45;

export interface Show {
  /** In seconds. */
  length: number;
  cues: { at: number; kind: Buzz }[];
  draw: (s: Stage, t: number) => void;
}

/** The whole show: how long it is, when the phone buzzes, and every frame. */
export function planShow(pack: Pack, asked: LinkResult[], ending: Ending, stars: number): Show {
  if (ending === "quit")
    return {
      length: 0.3 + MISS_LENGTH,
      cues: [],
      draw: (s, t) => {
        drawMiss(s, t - 0.3);
        s.c.globalAlpha = 1 - ramp(t, 0, 0.35);
        s.c.fillStyle = NAVY;
        s.c.fillRect(0, 0, s.w, s.h);
        s.c.globalAlpha = 1;
      },
    };
  const { steps, end } = planCheck(pack, asked);
  const won = ending === "win";
  const check: Check = {
    steps,
    end,
    won,
    seasons: [pack.squads?.[0]?.season ?? 0, pack.squads?.[pack.squads.length - 1]?.season ?? 0],
    nameOf: (id) => getPlayer(pack, id)?.name ?? id,
  };
  const cues: Show["cues"] = steps
    .filter((p) => p.link)
    .map((p) => ({ at: p.at + p.match, kind: "tick" }));
  if (!won)
    return {
      length: end + CARD_LENGTH,
      cues: [...cues, { at: end + CARD_AT, kind: "wrong" }],
      draw: (s, t) => {
        // The referee is see-through for a moment, so the check stays under it.
        if (t < end + 0.3) drawCheck(s, Math.min(t, end), check);
        drawCard(s, t - end, ending);
      },
    };
  const from = end + POSTER;
  const kick = from + SLIDE * 0.8;
  return {
    length: kick + WIN_LENGTH,
    cues: [...cues, { at: kick + GOAL_AT, kind: "won" }],
    draw: (s, t) => {
      if (t < from + SLIDE) drawCheck(s, t, check);
      if (t < from) return;
      s.c.save();
      s.c.beginPath();
      s.c.rect(0, 0, s.w, s.h);
      s.c.clip();
      s.c.translate(0, s.h * (1 - ramp(t - from, 0, SLIDE)));
      drawWin(s, t - kick, stars);
      s.c.restore();
    },
  };
}

export function ShowCanvas(props: {
  pack: Pack;
  links: LinkResult[];
  ending: Ending;
  stars: number;
  onDone: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const start = useRef(props);
  const done = useRef(props.onDone);
  useEffect(() => void (done.current = props.onDone));

  useEffect(() => {
    const { pack, links, ending, stars } = start.current;
    const el = canvas.current!;
    const c = el.getContext("2d");
    const show = planShow(pack, links, ending, stars);
    const stage: Stage | null = c && { c, w: 0, h: 0, fits: new Map() };
    let t = 0;
    let last: number | undefined;
    let cue = 0;
    let frame = 0;
    const draw = () => {
      if (!stage) return;
      const [w, h] = [el.clientWidth || 360, el.clientHeight || 480];
      if (w !== stage.w || h !== stage.h) {
        const scale = clamp(window.devicePixelRatio || 1, 1, 3);
        el.width = w * scale;
        el.height = h * scale;
        stage.c.setTransform(scale, 0, 0, scale, 0, 0);
        Object.assign(stage, { w, h, fits: new Map() });
      }
      show.draw(stage, t);
    };
    const step = (now: number) => {
      // A phone call or another app pauses it, rather than jumping ahead.
      t += Math.min(0.1, (now - (last ?? now)) / 1000);
      last = now;
      draw();
      while (cue < show.cues.length && show.cues[cue]!.at <= t) buzz(show.cues[cue++]!.kind);
      if (t >= show.length) return done.current();
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    // The words are measured again once the font is there.
    void document.fonts?.ready.then(() => stage?.fits.clear());
    return () => cancelAnimationFrame(frame);
    // The show is set when it starts; later renders don't restart it.
  }, []);

  return <canvas className="show" ref={canvas} aria-hidden="true" />;
}
