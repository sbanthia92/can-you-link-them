/** The front page: one big card with today's match-up. A tap opens the pitch. */
import { getPlayer, type Game, type Pack } from "@cylt/engine";
import { useEffect, useState } from "react";
import { untilMidnight } from "./data";
import { Stars } from "./icons";
import { StoreLinks } from "./stores";
import { matchName, type Special, type SpecialSide } from "./special";
import { detailLine, starsShown } from "./view";

/** The top of the card, on the front page and over the pitch, with a countdown to midnight. */
export function ChallengeStrip({ over, now }: { over: boolean; now: () => Date }) {
  const [left, setLeft] = useState(() => untilMidnight(now()));
  useEffect(() => {
    const t = setInterval(() => setLeft(untilMidnight(now())), 1000);
    return () => clearInterval(t);
  }, [now]);
  return (
    <div className="strip">
      <span className="live">
        <span aria-hidden="true">● </span>Today&apos;s challenge
      </span>
      <span>
        {over ? "Next in" : "Ends in"} <b>{left}</b>
      </span>
    </div>
  );
}

export function Home(props: {
  pack: Pack;
  game: Game;
  /** Set on the day of a big game. */
  special?: Special | null;
  now: () => Date;
  /** First visit: say how to play in one line. */
  firstVisit: boolean;
  onPlay: () => void;
  /** Running inside a phone app, where store links make no sense. */
  app?: boolean;
}) {
  const { pack, game, special, now, firstVisit, onPlay, app = false } = props;
  const over = game.status !== "playing";
  const started = game.history.length > 0 || game.hint !== null || game.submissions.length > 0;
  const stars = starsShown(game);
  return (
    <div className="home">
      <section className="card" aria-label="Today's challenge">
        <ChallengeStrip over={over} now={now} />
        {special && (
          <div className="fixture">
            <span className="big-day">Big game day</span>
            <h2>{matchName(special)}</h2>
            <p>{special.competition}</p>
          </div>
        )}
        <div className={special ? "matchup special" : "matchup"}>
          <Side pack={pack} id={game.puzzle.start} label="Start" side={special?.start} />
          <div className="to" aria-hidden="true">
            TO
          </div>
          <Side pack={pack} id={game.puzzle.end} label="End" side={special?.end} />
        </div>
        {over && (
          <div className="home-result">
            {stars.won ? (
              <Stars count={stars.count} won label={`${stars.count} of 3 stars`} />
            ) : game.gaveUp ? (
              "Gave up"
            ) : (
              "Sent off."
            )}
          </div>
        )}
        <button className="btn primary" onClick={onPlay}>
          {over ? "See result" : started ? "Continue" : "Play"}
        </button>
      </section>
      {firstVisit && !over && (
        <p className="how">
          New here? Link them with <b>2 or 3 club teammates</b>.
        </p>
      )}
      {!app && <StoreLinks />}
    </div>
  );
}

function Side(props: { pack: Pack; id: string; label: string; side?: SpecialSide }) {
  const { pack, id, label, side } = props;
  const p = getPlayer(pack, id);
  return (
    <div style={side && { background: side.color, color: side.text }}>
      <div className="side-label">{side ? `${label} · ${side.club}` : label}</div>
      <div className="side-name">{p?.name ?? id}</div>
      <div className="side-detail">{p ? detailLine(p) : ""}</div>
    </div>
  );
}
