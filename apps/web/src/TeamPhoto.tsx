/**
 * How a game ends: the players line up for a team photo. A win gets its stars, a loss
 * tears the photo at the broken link, and giving up leaves gaps for the missing players.
 */
import { useEffect, useRef } from "react";
import { animator, easeInOut, linear, mix, springy } from "./motion";
import { buzz } from "./native";
import { Shirt, type ShirtSide } from "./Shirt";
import type { Spot } from "./view";

export type Ending = "win" | "lose" | "quit";

/** A place in the line-up; null is a player never picked. */
export type Member = { name: string; sides: ShirtSide[] } | null;

/** The words under the photo. */
export function caption(end: Ending, team: Member[]): string {
  if (end === "win") return "Linked";
  const missing = team.filter((m) => !m).length;
  if (end === "lose" || !missing) return "Not linked";
  return missing === 1 ? "One player short" : "Two players short";
}

/** The torn edge, top to bottom, in % of the photo, around `x`. */
const tear = (x: number) =>
  [0, 3, -3, 3, -3, 3, -3, 2, -1]
    .map((dx, i) => `${x + dx}% ${[0, 12, 25, 38, 52, 66, 80, 91, 100][i]}%`)
    .join(", ");

export function TeamPhoto(props: {
  team: Member[];
  spots: Spot[];
  end: Ending;
  stars: number;
  /** On a loss: the photo tears after this player. */
  broken: number;
  onDone: () => void;
}) {
  const { team, spots, end, stars, broken } = props;
  const root = useRef<HTMLDivElement>(null);
  const start = useRef(props);
  const n = team.length;
  /** Across the photo, in %. */
  const place = (k: number) => 50 + ((k - (n - 1) / 2) * 76) / (n - 1 || 1);

  useEffect(() => {
    const { tween, stop } = animator();
    const el = root.current!;
    const all = (q: string) => [...el.querySelectorAll<HTMLElement>(q)];
    const shirts = all(".line-up > .kit");
    const halves = all(".photo");
    const [flash, starIcons] = [all(".flash")[0]!, all(".photo-stars svg")];
    const [W, H] = [el.clientWidth, el.clientHeight];
    const from = (k: number) => ({
      x: (W * spots[k]!.x) / 100,
      y: 39 + ((H - 105) * spots[k]!.y) / 100,
    });
    const big = Math.min(1.75, (W / n / 54) * 1.25);
    const row = (k: number) => W / 2 + (k - (n - 1) / 2) * Math.min(90, (W - 54 * big) / (n - 1));
    const put = (k: number, x: number, y: number, s: number) =>
      (shirts[k]!.style.transform = `translate(${x}px, ${y}px) scale(${s})`);
    const here = team.flatMap((m, k) => (m ? [k] : []));
    here.forEach((k) => put(k, from(k).x, from(k).y, 1));

    const shoot = async () => {
      const y = H * 0.47;
      void tween(450, (t) => (el.style.backgroundColor = `rgb(6 12 31 / ${0.82 * t})`));
      await Promise.all(
        here.map((k) =>
          tween(
            620 + k * 90,
            (t) => put(k, mix(from(k).x, row(k), t), mix(from(k).y, y, t), mix(1, big, t)),
            easeInOut,
          ),
        ),
      );
      if (end === "win")
        await Promise.all(
          here.map((k) =>
            tween(
              420 + k * 110,
              (t) => {
                // A wave: each jumps a little after the one before.
                const own = Math.max(0, (t * (420 + k * 110) - k * 110) / 420);
                put(k, row(k), y - Math.sin(own * Math.PI) * 26, big);
              },
              linear,
            ),
          ),
        );
      await tween(300, () => {});
      await tween(70, (t) => (flash.style.opacity = String(0.75 * t)));
      shirts.forEach((s) => (s.style.opacity = "0"));
      halves.forEach((p) => (p.style.opacity = "1"));
      void tween(520, (t) => (flash.style.opacity = String(0.75 * (1 - t))));
      await tween(
        520,
        (t) =>
          halves.forEach(
            (p) => (p.style.transform = `rotate(${-3 * t}deg) scale(${mix(1.16, 1, t)})`),
          ),
        springy,
      );
      for (const s of starIcons) {
        buzz("tick");
        await tween(200, (t) => (s.style.transform = `scale(${t})`), springy);
      }
      if (end === "lose") {
        await tween(450, () => {});
        buzz("wrong");
        await tween(900, (t) => {
          halves[0]!.style.transform = `translate(${-20 * t}px, ${10 * t}px) rotate(${mix(-3, -11, t)}deg)`;
          halves[1]!.style.transform = `translate(${20 * t}px, ${22 * t}px) rotate(${mix(-3, 8, t)}deg)`;
        });
      } else if (end === "win") buzz("won");
      await tween(1300, () => {});
      await tween(350, (t) => (el.style.opacity = String(1 - t)));
      start.current.onDone();
    };
    void shoot();
    return stop;
    // The photo is set when it starts; later renders don't restart it.
  }, []);

  const cut = (place(broken) + place(broken + 1)) / 2;
  const photo = (clipPath?: string) => (
    <div className="photo" style={{ clipPath }} key={clipPath ?? "whole"}>
      <div className={end === "win" ? "photo-in" : "photo-in off"}>
        {team.map(
          (m, k) =>
            m && (
              <span className="kit" key={k} style={{ left: `${place(k)}%`, width: `${104 / n}%` }}>
                <Shirt name={m.name} sides={m.sides} />
              </span>
            ),
        )}
      </div>
      <p>
        {caption(end, team)}
        {end === "win" && (
          <span className="photo-stars">
            {Array.from({ length: stars }, (_, i) => (
              <svg viewBox="0 0 24 24" key={i}>
                <path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z" />
              </svg>
            ))}
          </span>
        )}
      </p>
    </div>
  );
  return (
    <div className="team-photo" ref={root} aria-hidden="true">
      <div className="line-up">
        {team.map((m, k) => (
          <span className="kit" key={k}>
            {m && <Shirt name={m.name} sides={m.sides} />}
          </span>
        ))}
      </div>
      {end === "lose"
        ? [
            photo(`polygon(0 0, ${tear(cut)}, 0 100%)`),
            photo(`polygon(100% 0, ${tear(cut)}, 100% 100%)`),
          ]
        : photo()}
      <div className="flash" />
    </div>
  );
}
