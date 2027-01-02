/** Small frame-by-frame animation helpers for the referee's check and the team photo. */

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const linear = (t: number) => t;
export const easeOut = (t: number) => 1 - (1 - t) ** 3;
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
/** Overshoots a little, then settles. */
export const springy = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

export type Tween = (
  ms: number,
  draw: (t: number) => void,
  ease?: (t: number) => number,
) => Promise<void>;

/**
 * Draws t from 0 to 1 over `ms`. After `stop`, nothing more is drawn and waiting
 * tweens never finish, so a skipped animation can't carry on behind the result.
 */
export function animator(pace = 1): { tween: Tween; stop: () => void } {
  let stopped = false;
  return {
    stop: () => void (stopped = true),
    tween: (ms, draw, ease = easeOut) =>
      new Promise((done) => {
        let t0: number | undefined;
        const step = (now: number) => {
          if (stopped) return;
          t0 ??= now;
          const t = Math.min(1, (now - t0) / (ms * pace));
          draw(ease(t));
          if (t < 1) requestAnimationFrame(step);
          else done();
        };
        requestAnimationFrame(step);
      }),
  };
}
