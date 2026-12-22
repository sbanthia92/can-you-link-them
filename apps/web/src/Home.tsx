/** The front page: one big card with today's match-up. A tap opens the pitch. */
import { getPlayer, type Game, type Pack } from "@cylt/engine";
import { useEffect, useState } from "react";
import { untilMidnight } from "./data";
import { Stars } from "./icons";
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
  now: () => Date;
  /** First visit: say how to play in one line. */
  firstVisit: boolean;
  onPlay: () => void;
}) {
  const { pack, game, now, firstVisit, onPlay } = props;
  const over = game.status !== "playing";
  const started = game.history.length > 0 || game.hint !== null || game.submissions.length > 0;
  const stars = starsShown(game);
  return (
    <div className="home">
      <section className="card" aria-label="Today's challenge">
        <ChallengeStrip over={over} now={now} />
        <div className="matchup">
          <Side pack={pack} id={game.puzzle.start} label="Start" />
          <div className="to" aria-hidden="true">
            TO
          </div>
          <Side pack={pack} id={game.puzzle.end} label="End" />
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
    </div>
  );
}

function Side({ pack, id, label }: { pack: Pack; id: string; label: string }) {
  const p = getPlayer(pack, id);
  return (
    <div>
      <div className="side-label">{label}</div>
      <div className="side-name">{p?.name ?? id}</div>
      <div className="side-detail">{p ? detailLine(p) : ""}</div>
    </div>
  );
}
