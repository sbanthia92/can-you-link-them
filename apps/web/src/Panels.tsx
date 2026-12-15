import { CONTACT_EMAIL, contactLink } from "./contact";
import type { Stats } from "./stats";

export function HowToPlay({ onStart }: { onStart: () => void }) {
  return (
    <div className="help">
      <p>
        Link the <b>start</b> player to the <b>end</b> player with <b>2 or 3 players</b> in between.
      </p>
      <p>
        Each player must be a <b>club teammate</b> of the one before: they appeared for the same
        club in the same season.
      </p>
      <ul>
        <li>Top 5 leagues (England, Spain, Italy, Germany, France), from 2010-11 on.</li>
        <li>National teams don&apos;t count.</li>
        <li>Links are checked only when you submit.</li>
        <li>
          <b>1 lifeline:</b> one wrong submit is allowed. The broken links show in orange.
        </li>
        <li>
          <b>1 hint:</b> it costs a star.
        </li>
        <li>3 stars for a clean win, minus 1 for the hint and 1 for the lifeline.</li>
        <li>
          <b>⚡ Shortest link:</b> win with the fewest players possible.
        </li>
        <li>A new pair every day at midnight.</li>
      </ul>
      <button className="btn primary" onClick={onStart}>
        Play
      </button>
    </div>
  );
}

export function StatsRow({ stats }: { stats: Stats }) {
  const cells: [string, string | number][] = [
    ["Played", stats.played],
    ["Win %", stats.winRate],
    ["Streak", stats.current],
    ["Best", stats.best],
  ];
  return (
    <div className="stats-row">
      {cells.map(([label, value]) => (
        <div key={label}>
          <div className="stat-num">{value}</div>
          <div className="small">{label}</div>
        </div>
      ))}
    </div>
  );
}

export function StatsPanel({ stats }: { stats: Stats }) {
  const rows: [string, number][] = [
    ["★★★", stats.dist[3]],
    ["★★", stats.dist[2]],
    ["★", stats.dist[1]],
    ["Lost", stats.dist.lost],
  ];
  const max = Math.max(1, ...rows.map(([, n]) => n));
  return (
    <div>
      <StatsRow stats={stats} />
      <h3 className="small" style={{ margin: "18px 0 8px" }}>
        RESULTS
      </h3>
      <div className="bars">
        {rows.map(([label, n]) => (
          <div className="bar-row" key={label}>
            <span className={`bar-label${label === "Lost" ? "" : " stars"}`}>{label}</span>
            <span className="bar-track">
              <span
                className={`bar${label === "Lost" ? " lost" : ""}`}
                style={{ width: `${Math.max(8, (n / max) * 100)}%` }}
              >
                {n}
              </span>
            </span>
          </div>
        ))}
      </div>
      <p className="small" style={{ marginTop: 14 }}>
        Kept on this device only.
      </p>
    </div>
  );
}

/** What the game is, who made the data, and how to get in touch. */
export function About({ reportHref }: { reportHref: string }) {
  return (
    <div className="help">
      <p>
        Five-a-Side Link is a free daily football puzzle. Link two players through their club
        teammates. There&apos;s a new puzzle every day at midnight.
      </p>
      <p>
        Player and squad data come from API-Football and Wikidata, and are refreshed every week.
        We&apos;re not affiliated with any club, league or player.
      </p>
      <p>Spotted a wrong link or a missing player? Tell us and we&apos;ll fix it.</p>
      <a className="btn primary" href={reportHref}>
        Report a problem
      </a>
      <p className="small center">
        Anything else: <a href={contactLink()}>{CONTACT_EMAIL}</a>
        <br />
        <a href="./privacy.html">Privacy</a>
      </p>
    </div>
  );
}
