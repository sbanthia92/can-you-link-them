/** The chain drawn on a pitch: start at the top, end at the bottom, passes in between. */
import { getPlayer, type Pack } from "@cylt/engine";
import { Icon } from "./icons";
import { initials, pitchSpots, type ChainItem, type LinkView } from "./view";

export function Pitch(props: {
  pack: Pack;
  chain: ChainItem[];
  links: LinkView[];
  /** The empty slot to fill next, or -1. */
  nextSlot: number;
  over: boolean;
  onOpen: (slot: number) => void;
}) {
  const { pack, chain, links, nextSlot, over, onOpen } = props;
  const spots = pitchSpots(chain.length);
  const last = chain.length - 1;
  return (
    <div className="pitch">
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
            const end = k === 0 || k === last;
            const name = item.id ? (getPlayer(pack, item.id)?.name ?? item.id) : null;
            const into = k > 0 ? links[k - 1]! : null;
            const look = name
              ? over && !end
                ? "token proven"
                : "token"
              : item.slot === nextSlot
                ? "token empty next"
                : "token empty";
            const sub = over
              ? ""
              : k === 0
                ? "Start"
                : k === last
                  ? "End"
                  : name
                    ? ""
                    : `Player ${item.slot! + 1}`;
            const body = (
              <>
                <span className={look} aria-hidden="true">
                  {name ? initials(name) : <Icon name="plus" size={20} />}
                </span>
                <span className="tag">
                  <span className="tag-name">{name ?? "Search a player"}</span>
                  {sub && <span className="tag-sub">{sub}</span>}
                </span>
              </>
            );
            return (
              <li key={k}>
                {into?.text && <PassText view={into} y={y} left={spots[k]!.textLeft} />}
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

/** Club and seasons of a pass, in the free space beside the player it reaches. */
function PassText({ view, y, left }: { view: LinkView; y: number; left: boolean }) {
  const [club, seasons] = view.text.split(" · ");
  return (
    <div className={`pass ${view.state} ${left ? "at-left" : "at-right"}`} style={{ top: `${y}%` }}>
      <b>{club}</b>
      {seasons && (
        <>
          <span className="sr-only"> · </span>
          <span className="pass-seasons">{seasons}</span>
        </>
      )}
    </div>
  );
}
