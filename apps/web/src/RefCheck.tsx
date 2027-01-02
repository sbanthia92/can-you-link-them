/**
 * The referee's check after "Check my link": the camera goes from pair to pair, two
 * lines close in on them, and a good link puts both players in the club they shared.
 * It stops at the first broken link. It plays in full with Reduce Motion on, because the
 * player asks for it with a tap and can skip it.
 */
import { useEffect, useRef, type RefObject } from "react";
import { kitOf } from "./kits";
import { animator, easeInOut, linear, mix, springy } from "./motion";
import { buzz } from "./native";
import { seasonLines, type LinkView, type Spot } from "./view";

/** Everything runs this much longer than the numbers below. */
const PACE = 1.3;
const ZOOM = 1.25;

/** The links the referee gets to: all of them, or up to and including the first broken one. */
export function judged(links: LinkView[]): LinkView[] {
  const bad = links.findIndex((l) => l.state === "bad");
  return bad < 0 ? links : links.slice(0, bad + 1);
}

export function RefCheck(props: {
  links: LinkView[];
  spots: Spot[];
  /** The pitch and everybody on it, which the camera moves. */
  world: RefObject<HTMLDivElement | null>;
  /** Called with how many links have been given so far. */
  onGiven: (n: number) => void;
  onDone: () => void;
}) {
  const { links, spots, world } = props;
  const top = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const stamp = useRef<HTMLDivElement>(null);
  // The check is set when it starts; later renders don't restart it.
  const start = useRef(props);

  useEffect(() => {
    const { onGiven } = start.current;
    const field = world.current!;
    const w = field.querySelector<HTMLElement>(".wash")!;
    const [a, b, v] = [top.current!, bottom.current!, stamp.current!];
    const W = field.clientWidth;
    const H = field.clientHeight;
    // The same box as .spots: 39px from the top, 66px from the bottom.
    const at = spots.map((s) => ({ x: (W * s.x) / 100, y: 39 + ((H - 105) * s.y) / 100 }));
    const { tween, stop } = animator(PACE);
    let cam = { s: 1, x: W / 2, y: H / 2 };
    const wait = (ms: number) => tween(ms, () => {});
    const look = (s: number, x: number, y: number) => {
      cam = { s, x, y };
      field.style.transform = `translate(${W / 2 - x * s}px, ${H / 2 - y * s}px) scale(${s})`;
    };
    const onScreen = (y: number) => (y - cam.y) * cam.s + H / 2;
    const spread = (t: number) => {
      w.style.opacity = String(Math.min(1, t * 4));
      w.style.transform = `translate(-50%, -50%) scale(${t})`;
    };

    const check = async () => {
      onGiven(0);
      const list = judged(links);
      for (const [k, link] of list.entries()) {
        const final = k === links.length - 1;
        const good = link.state !== "bad";
        const from = { ...cam };
        const mid = { x: (at[k]!.x + at[k + 1]!.x) / 2, y: (at[k]!.y + at[k + 1]!.y) / 2 };
        await tween(
          k ? 300 : 400,
          (t) => {
            look(mix(from.s, ZOOM, t), mix(from.x, mid.x, t), mix(from.y, mid.y, t));
            if (k) {
              v.style.opacity = String(1 - t);
              w.style.opacity = String(1 - t);
            }
          },
          easeInOut,
        );
        // Two lines come in from the edges and lock on to the players...
        const y1 = onScreen(at[k]!.y);
        const y2 = onScreen(at[k + 1]!.y);
        a.style.opacity = b.style.opacity = "1";
        a.style.transform = "";
        await tween(
          final ? 480 : 300,
          (t) => {
            a.style.top = `${mix(0, y1, t)}px`;
            b.style.top = `${mix(H, y2, t)}px`;
          },
          easeInOut,
        );
        // ...then close in on each other while the referee decides.
        const y = (y1 + y2) / 2;
        await tween(
          final ? 520 : 240,
          (t) => {
            const shake = final ? Math.sin(t * 30) * 6 * (1 - t) : 0;
            a.style.top = `${mix(y1, y, t) + shake}px`;
            b.style.top = `${mix(y2, y, t) - shake}px`;
          },
          easeInOut,
        );
        buzz("tick");
        const [club = "", seasons = ""] = good ? link.text.split(" · ") : ["No link"];
        v.replaceChildren(club);
        for (const line of good ? seasonLines(seasons) : []) {
          const small = document.createElement("small");
          small.textContent = line;
          v.append(small);
        }
        v.className = good ? "verdict" : "verdict no";
        v.style.top = `${y}px`;
        w.style.left = `${mid.x}px`;
        w.style.top = `${mid.y}px`;
        w.style.background = good ? kitOf(club).deep : "#2b3348";
        b.style.opacity = "0";
        if (good) onGiven(k + 1);
        await tween(
          420,
          (t) => {
            spread(t);
            a.style.opacity = String(1 - t);
            if (good) a.style.transform = `scaleY(${1 + t * 22})`;
            v.style.opacity = String(Math.min(1, t * 2));
            v.style.transform = `translate(-50%, -50%) rotate(${good ? -4 : 4}deg) scale(${mix(1.9, 1, springy(t))})`;
          },
          linear,
        );
        await wait(good && !final ? 560 : 800);
      }
      const from = { ...cam };
      await tween(
        560,
        (t) => {
          look(mix(from.s, 1, t), mix(from.x, W / 2, t), mix(from.y, H / 2, t));
          v.style.opacity = String(Math.max(0, 1 - t * 3));
          w.style.opacity = String(1 - t);
        },
        easeInOut,
      );
      await wait(200);
      start.current.onDone();
    };
    void check();
    return () => {
      stop();
      field.style.transform = "";
    };
  }, []);

  return (
    <div className="ref-check" aria-hidden="true">
      <div className="corners" />
      <div className="scan" ref={top} />
      <div className="scan second" ref={bottom} />
      <div className="verdict" ref={stamp} />
    </div>
  );
}
