/** The chain drawn on a pitch: start at the top, end at the bottom, passes in between. */
import { getPlayer, type Pack } from "@cylt/engine";
import { useRef, useState } from "react";
import { Icon } from "./icons";
import { kitOf, PLAIN, type Kit } from "./kits";
import { numberOf, type ShirtNumbers } from "./numbers";
import { RefCheck } from "./RefCheck";
import { Shirt, type ShirtSide } from "./Shirt";
import { TeamPhoto, type Ending } from "./TeamPhoto";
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

export interface Scene {
  at: "check" | "photo";
  /** The links of the chain on show, the broken ones too. */
  links: LinkView[];
  end: Ending | null;
  stars: number;
  onDone: () => void;
}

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
  /** Set while an answer plays out: the referee's check, then the team photo. */
  scene?: Scene | null;
  onOpen: (slot: number) => void;
}) {
  const { pack, chain, nextSlot, over, special, numbers, scene, onOpen } = props;
  const world = useRef<HTMLDivElement>(null);
  const check = scene?.at === "check";
  const [given, setGiven] = useState(0);
  // During the check, a link lights up only once the referee gives it.
  const links: LinkView[] = check
    ? scene.links.map((l, k) => (k < given ? l : { state: "none", text: "" }))
    : (scene?.links ?? props.links);
  const spots = pitchSpots(chain.length);
  const last = chain.length - 1;
  const names = chain.map((c) => (c.id ? (getPlayer(pack, c.id)?.name ?? c.id) : null));
  // Clubs sit on the lines, so the pitch needs more height once there are any.
  const pass = scene ? 0 : passHeight(links, names);
  const wears = (k: number, side?: { color: string; text: string }): ShirtSide[] => {
    const clubs = clubsWorn(links, k);
    // While checking, a player wears the club of the pair being looked at.
    const shown = check ? clubs.slice(-1) : clubs;
    if (shown.length)
      return shown.map(({ club, season }) => ({
        kit: kitOf(club),
        no: numberOf(numbers, chain[k]!.id!, club, season),
      }));
    const kit: Kit = side ? { ...PLAIN, main: side.color, text: side.text } : PLAIN;
    return [{ kit }];
  };
  return (
    <div className="pitch" style={pass ? { minHeight: 105 + links.length * pass } : undefined}>
      <div className="world" ref={world}>
        {check && <div className="wash" aria-hidden="true" />}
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
                    // A new key when a link is given, so both shirts turn round into its club.
                    <span
                      className={
                        check && given && k >= given - 1 && k <= given ? "kit turn" : "kit"
                      }
                      key={
                        check && k <= given ? `${links[k - 1]?.state}/${links[k]?.state}` : "kit"
                      }
                    >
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
                  {into?.text && !scene && (
                    <PassText view={into} at={passSpot(spots[k - 1]!, spots[k]!, names[k - 1]!)} />
                  )}
                  {item.slot === null || over || scene ? (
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
      {check && (
        <RefCheck
          links={scene.links}
          spots={spots}
          world={world}
          onGiven={setGiven}
          onDone={scene.onDone}
        />
      )}
      {scene?.at === "photo" && scene.end && (
        <TeamPhoto
          team={chain.map((_, k) => (names[k] ? { name: names[k], sides: wears(k) } : null))}
          spots={spots}
          end={scene.end}
          stars={scene.stars}
          broken={scene.links.findIndex((l) => l.state === "bad")}
          onDone={scene.onDone}
        />
      )}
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
