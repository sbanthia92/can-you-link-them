import { useState } from "react";
import { CONTACT_EMAIL, contactLink } from "./contact";
import { setReminder } from "./native";
import { releaseDay, RELEASES } from "./releases";
import type { Stats } from "./stats";

export function HowToPlay({ onStart }: { onStart: () => void }) {
  return (
    <div className="help">
      <p>
        Link the <b>start</b> player to the <b>end</b> player with <b>2 or 3 players</b> in between.
      </p>
      <p>
        Each player must be a <b>club teammate</b> of the one before: they played for the same club
        in the same season.
      </p>
      <p>
        <b>We count seasons from 2005-06 on</b>, in 10 European leagues: Premier League, La Liga,
        Serie A, Bundesliga, Ligue 1, and the top leagues of Portugal, the Netherlands, Turkey,
        Belgium and Scotland. Older spells and other leagues don&apos;t link. For 2005-06 to 2009-10
        we use the club squad lists on Wikipedia and FootballSquads.
      </p>
      <ul>
        <li>
          League, cup and European games count. Super cups and the Club World Cup count in the
          season they were played.
        </li>
        <li>National teams and friendlies don&apos;t count.</li>
        <li>Links are checked only when you submit.</li>
        <li>
          <b>🟨 Yellow card (your 1 lifeline):</b> one wrong submit is allowed. A second wrong
          submit is a <b>🟥 red card</b> and ends the game.
        </li>
        <li>
          <b>💡 1 hint:</b> it describes a player who fits the picks you&apos;ve made, and costs a
          star.
        </li>
        <li>⭐⭐⭐ for a clean win, minus 1 for the hint and 1 for the lifeline.</li>
        <li>
          <b>🎯 Shortest link:</b> win with the fewest players possible.
        </li>
        <li>🏳️ means you gave up. Your shared result uses these same symbols.</li>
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

export function StatsPanel({ stats, cloud = false }: { stats: Stats; cloud?: boolean }) {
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
        {cloud
          ? "☁️ Synced with iCloud. Your stats follow you to a new iPhone."
          : "Kept on this device only."}
      </p>
    </div>
  );
}

/** What the game is, who made the data, and how to get in touch. */
export function About({
  reportHref,
  reminder,
  playedToday = false,
  onNews,
}: {
  reportHref: string;
  /** In the app: the store, to show the daily reminder switch. */
  reminder?: Pick<Storage, "getItem" | "setItem">;
  /** Today's puzzle is done, so today's reminder is skipped. */
  playedToday?: boolean;
  /** Opens the release log. */
  onNews: () => void;
}) {
  return (
    <div className="help">
      <p>
        Five-a-Side Link is a free daily football puzzle. Link two players through their club
        teammates. There&apos;s a new puzzle every day at midnight.
      </p>
      <p>
        Player and squad data come from{" "}
        <a href="https://www.api-football.com/" target="_blank" rel="noreferrer">
          API-Football
        </a>
        ,{" "}
        <a href="https://www.wikidata.org/" target="_blank" rel="noreferrer">
          Wikidata
        </a>{" "}
        and{" "}
        <a href="https://en.wikipedia.org/" target="_blank" rel="noreferrer">
          Wikipedia
        </a>{" "}
        (
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">
          CC BY-SA
        </a>
        ), and are refreshed every week. Some 2005-06 to 2009-10 squads: source of material is{" "}
        <a href="http://www.footballsquads.com" target="_blank" rel="noreferrer">
          www.footballsquads.com
        </a>
        . Material: © FootballSquads.com, 1999 - , All Rights Reserved. We&apos;re not affiliated
        with any club, league or player.
      </p>
      <p>Spotted a wrong link or a missing player? Tell us and we&apos;ll fix it.</p>
      {reminder && <ReminderSwitch store={reminder} playedToday={playedToday} />}
      <a className="btn primary" href={reportHref}>
        Report a problem
      </a>
      <p className="small center">
        Anything else: <a href={contactLink()}>{CONTACT_EMAIL}</a>
        <br />
        <button className="foot-btn" onClick={onNews}>
          Release log
        </button>
        {" · "}
        <a href="./privacy.html">Privacy</a>
      </p>
    </div>
  );
}

/** What each version brought, newest first. */
export function WhatsNew() {
  return (
    <>
      {RELEASES.map(({ version, date, notes }) => (
        <section className="release" key={version}>
          <h2>
            Version {version}
            {date && <span className="small">{releaseDay(date)}</span>}
          </h2>
          <ul>
            {notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

const REMINDER = "fsl:reminder";

/** App only: an opt-in daily reminder at 9 AM. */
export function ReminderSwitch({
  store,
  playedToday = false,
  schedule = setReminder,
}: {
  store: Pick<Storage, "getItem" | "setItem">;
  playedToday?: boolean;
  schedule?: (on: boolean, playedToday: boolean) => Promise<boolean>;
}) {
  const [on, setOn] = useState(() => store.getItem(REMINDER) === "1");
  const [note, setNote] = useState("");
  const toggle = async () => {
    const want = !on;
    const now = await schedule(want, playedToday).catch(() => false);
    setOn(now);
    store.setItem(REMINDER, now ? "1" : "0");
    setNote(
      want && !now ? "Allow notifications for 5-a-Side Link in Settings to get the reminder." : "",
    );
  };
  return (
    <div className="reminder">
      <div className="reminder-row">
        <span id="reminder-label">Daily reminder</span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="reminder-label"
          className={on ? "switch on" : "switch"}
          onClick={() => void toggle()}
        />
      </div>
      <p className={note ? "status warn" : on ? "status on" : "status off"} aria-live="polite">
        {note || (on ? "✓ Reminder set for 9 AM" : "Reminders off")}
      </p>
      <p className="small">
        One nudge a day, and only if you haven't played yet. No spam, promise.
      </p>
    </div>
  );
}
