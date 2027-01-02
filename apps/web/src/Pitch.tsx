/** The chain drawn on a pitch: start at the top, end at the bottom, passes in between. */
import { getPlayer, type Pack } from "@cylt/engine";
import { Icon } from "./icons";
import { kitOf, PLAIN, type Kit } from "./kits";
import { numberOf, type ShirtNumbers } from "./numbers";
import { Shirt, type ShirtSide } from "./Shirt";
import type { Special } from "./special";
import {
  clubsWorn,
  passHeight,
  passSpot,
  pitchSpots,
  seasonLines,
  type ChainItem,
  type LinkView,
} from "./view";

export function Pitch(props: {
  pack: Pack;
  chain: ChainItem[];
  links: LinkView[];
  /** The empty slot to fill next, or -1. */
  nextSlot: number;
  over: boolean;
  /** Set on the day of a big game: the start and end wear their club's colour. */
  special?: Special | null;
  numbers?: ShirtNumbers | null;
  onOpen: (slot: number) => void;
}) {
  const { pack, chain, links, nextSlot, over, special, numbers, onOpen } = props;
  const spots = pitchSpots(chain.length);
  const last = chain.length - 1;
  const names = chain.map((c) => (c.id ? (getPlayer(pack, c.id)?.name ?? c.id) : null));
  // Clubs sit on the lines, so the pitch needs more height once there are any.
  const pass = passHeight(links, names);
  const wears = (k: number, side?: { color: string; text: string }): ShirtSide[] => {
    const clubs = clubsWorn(links, k);
    if (clubs.length)
      return clubs.map(({ club, season }) => ({
        kit: kitOf(club),
        no: numberOf(numbers, chain[k]!.id!, club, season),
      }));
    const kit: Kit = side ? { ...PLAIN, main: side.color, text: side.text } : PLAIN;
    return [{ kit }];
  };
  return (
    <div className="pitch" style={pass ? { minHeight: 105 + links.length * pass } : undefined}>
      <div className="pitch-lines" aria-hidden="true">
        <i className="half" />
        <i className="circle" />
        <i className="area top-area" />
        <i className="area bottom-area" />
      </div>
      <div className="spots">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {links.map((l, k) => (
            <line
              key={k}
              className={`pass-line ${l.state}`}
              x1={spots[k]!.x}
              y1={spots[k]!.y}
              x2={spots[k + 1]!.x}
              y2={spots[k + 1]!.y}
            />
          ))}
        </svg>
        <ol>
          {chain.map((item, k) => {
            const { x, y } = spots[k]!;
            const name = names[k] ?? null;
            const side = k === 0 ? special?.start : k === last ? special?.end : undefined;
            const into = k > 0 ? links[k - 1]! : null;
            const sides = name ? wears(k, side) : [];
            const sub = over
              ? ""
              : k === 0
                ? links[0]?.text
                  ? "" // the club takes its place
                  : (side?.club ?? "Start")
                : k === last
                  ? (side?.club ?? "End")
                  : name
                    ? ""
                    : `Player ${item.slot! + 1}`;
            const body = (
              <>
                {name ? (
                  <span className="kit">
                    <Shirt name={name} sides={sides} />
                  </span>
                ) : (
                  <span
                    className={item.slot === nextSlot ? "token empty next" : "token empty"}
                    aria-hidden="true"
                  >
                    <Icon name="plus" size={20} />
                  </span>
                )}
                <span className="tag">
                  <span className="tag-name">{name ?? "Search a player"}</span>
                  {sub && <span className="tag-sub">{sub}</span>}
                </span>
              </>
            );
            return (
              <li key={k}>
                {into?.text && (
                  <PassText view={into} at={passSpot(spots[k - 1]!, spots[k]!, names[k - 1]!)} />
                )}
                {item.slot === null || over ? (
                  <div className="spot" style={{ left: `${x}%`, top: `${y}%` }}>
                    {body}
                  </div>
                ) : (
                  <button
                    className="spot"
                    style={{ left: `${x}%`, top: `${y}%` }}
                    onClick={() => onOpen(item.slot!)}
                    aria-label={
                      name
                        ? `Player ${item.slot + 1}: ${name}. Change`
                        : `Player ${item.slot + 1}: search a player`
                    }
                  >
                    {body}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

/** Club and seasons of a pass, in a box on its line. */
function PassText({ view, at }: { view: LinkView; at: { left: string; top: string } }) {
  const [club, seasons] = view.text.split(" · ");
  return (
    <div className={`pass ${view.state}`} style={at}>
      <b>{club}</b>
      {seasons && (
        <>
          <span className="sr-only"> · </span>
          {seasonLines(seasons).map((line, k) => (
            <span className="pass-seasons" key={line}>
              {k > 0 && <span className="sr-only">, </span>}
              {line}
            </span>
          ))}
        </>
      )}
    </div>
  );
}
