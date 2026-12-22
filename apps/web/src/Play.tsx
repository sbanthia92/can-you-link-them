import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  applyMove,
  checkLink,
  seasonsLabel,
  getHint,
  getPlayer,
  giveUp,
  MIN_MIDDLE_PLAYERS,
  newGame,
  score,
  search,
  shareText,
  undo,
  type Game,
  type Pack,
  type Puzzle,
  type Submission,
} from "@cylt/engine";
import { dayLink } from "./admin";
import { reportLink } from "./contact";
import { buzz, setReminder, updateWidget } from "./native";
import { untilMidnight } from "./data";
import { Icon, Logo, Stars } from "./icons";
import { About, HowToPlay, StatsPanel, StatsRow } from "./Panels";
import { copyText, redditUrl, shareResult, whatsappUrl, xUrl } from "./share";
import { Sheet } from "./Sheet";
import { computeStats, loadResults, recordResult } from "./stats";
import { countPlay } from "./count";
import { loadGame, saveGame } from "./storage";
import { widgetData } from "./widget";
import { detailLine, hintText, linkViews, shownChain, starsShown, type LinkView } from "./view";
import { brokenPlayers, cardState } from "./cards";

interface Props {
  pack: Pack;
  puzzle: Puzzle;
  preview?: boolean;
  store?: Pick<Storage, "getItem" | "setItem">;
  now?: () => Date;
  shareUrl?: string;
  /** Admin mode: replay and jump between days (see admin.ts). */
  admin?: boolean;
  /** Running inside the iPhone app: haptics and the daily reminder. */
  app?: boolean;
  /** Data pack version, for problem reports. */
  dataVersion?: number;
  /** Every puzzle date, for the admin day links. */
  dates?: string[];
  /** Warm-up round: never saved or counted; called to go on to today's puzzle. */
  warmup?: () => void;
}

const HELP_SEEN = "fsl:help-seen";
const safeGet = (store: Pick<Storage, "getItem">, key: string) => {
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
};
const safeSet = (store: Pick<Storage, "setItem">, key: string, value: string) => {
  try {
    store.setItem(key, value);
  } catch {
    // storage blocked: how to play will show again next time
  }
};

const dayName = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });

export function Play({
  pack,
  puzzle,
  preview,
  store,
  now = () => new Date(),
  shareUrl,
  admin,
  app = false,
  dataVersion,
  dates = [],
  warmup,
}: Props) {
  const [game, setGame] = useState<Game>(
    () => (store && !warmup && loadGame(store, puzzle)) || newGame(puzzle),
  );
  const [active, setActive] = useState<number | null>(null);
  const [addThird, setAddThird] = useState(false);
  const [confirmGiveUp, setConfirmGiveUp] = useState(false);
  const [toast, setToast] = useState("");
  // A short note such as "Copied to clipboard", hidden again after 2 seconds.
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2000);
    return () => clearTimeout(t);
  }, [toast]);
  const [notice, setNotice] = useState("");
  /** The yellow or red card pop-up after a wrong submit. */
  const [card, setCard] = useState<"yellow" | "red" | null>(null);
  // How to play opens by itself on the first visit only.
  const [panel, setPanel] = useState<"help" | "stats" | "about" | null>(() =>
    store && !safeGet(store, HELP_SEEN) ? "help" : null,
  );
  const [results, setResults] = useState(() => (store ? loadResults(store) : {}));
  const stats = computeStats(results, preview ? undefined : puzzle.number);
  const hintRef = useRef<HTMLDivElement>(null);
  const hadHint = useRef(game.hint !== null);

  useEffect(() => {
    if (!store || warmup) return;
    saveGame(store, game);
    if (game.status === "playing") return;
    setResults(recordResult(store, game));
    if (!admin && !preview) void countPlay(store, game, app);
  }, [game, store, admin, preview, app, warmup]);

  // App: keep the Home Screen widget up to date (streak, this week, and
  // today's result written as in the share text).
  const shareLine = game.status === "playing" ? null : (shareText(game).split("\n")[1] ?? null);
  useEffect(() => {
    if (app && !warmup && !admin && !preview)
      void updateWidget(widgetData(results, puzzle, shareLine));
  }, [app, warmup, admin, preview, results, puzzle, shareLine]);

  const closePanel = () => {
    if (panel === "help" && store) safeSet(store, HELP_SEEN, "1");
    setPanel(null);
  };

  // Show the hint when it is given: its card is at the top, often out of view.
  useEffect(() => {
    if (game.hint && !hadHint.current)
      hintRef.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    hadHint.current = game.hint !== null;
  }, [game.hint]);

  // A tap on a used hint explains why, for a few seconds.
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 2500);
    return () => clearTimeout(t);
  }, [notice]);

  const play = (next: Game) => {
    setGame(next);
    setActive(null);
  };
  const over = game.status !== "playing";
  // App: keep the next two weeks of reminders queued, and drop today's once played.
  useEffect(() => {
    if (app && !warmup && store?.getItem("fsl:reminder") === "1")
      void setReminder(true, over).catch(() => {});
  }, [app, store, over, warmup]);
  // Player 3 is optional: hidden until asked for (or already filled).
  const third = addThird || active === 2 || game.slots[2] !== null;
  const chain = shownChain(game, third);
  const links = linkViews(pack, game, third);
  const s = score(game);
  const picked = game.slots.filter((x) => x !== null).length;
  const reportHref = reportLink({
    puzzle: puzzle.date,
    chain: [puzzle.start, ...game.slots.filter((x): x is string => x !== null), puzzle.end].map(
      (id) => getPlayer(pack, id)?.name ?? id,
    ),
    device: typeof navigator === "undefined" ? "unknown" : navigator.userAgent,
    dataVersion,
  });
  const filled = picked >= MIN_MIDDLE_PLAYERS;
  // The box to fill next gets the orange border, until there are enough players or one is open.
  const nextSlot = filled || active !== null ? -1 : game.slots.indexOf(null);
  const lastSub = game.submissions[game.submissions.length - 1];
  const name = (id: string) => getPlayer(pack, id)?.name ?? id;

  const submit = () => {
    let next = applyMove(pack, game, { type: "submit" });
    if (next.submissions.length === game.submissions.length) return play(next);
    buzz(next.status === "won" ? "won" : "wrong");
    if (next.status === "playing") {
      // Yellow card: keep the players joined to the start or end by proven
      // links, clear the rest for the second try.
      const sub = next.submissions[next.submissions.length - 1]!;
      for (const id of brokenPlayers(sub)) {
        const slot = next.slots.indexOf(id);
        if (slot >= 0) next = applyMove(pack, next, { type: "clear", slot });
      }
      setCard("yellow");
    } else if (next.status === "lost") setCard("red");
    play(next);
  };

  if (panel === "about")
    return (
      <AboutPage onBack={closePanel}>
        <About
          reportHref={reportHref}
          reminder={app && store ? store : undefined}
          playedToday={over}
        />
      </AboutPage>
    );

  const hintLines = game.hint
    ? hintText(
        game.hint,
        getPlayer(pack, puzzle.start)?.name ?? "the start player",
        getPlayer(pack, puzzle.end)?.name ?? "the end player",
      )
    : null;
  const hintButton = (
    <button
      className={`btn tool${game.hint ? " used" : ""}`}
      aria-disabled={!!game.hint}
      aria-label={game.hint ? "Hint used" : "Get hint"}
      title={game.hint ? "Hint used: one per puzzle" : "Get a hint (costs a star)"}
      onClick={() =>
        game.hint ? setNotice("Hint used: one per puzzle") : play(getHint(pack, game))
      }
    >
      <Icon name="bulb" size={18} />
      {game.hint ? (
        "Used"
      ) : (
        <span className="stack">
          Hint
          <span className="left">1 left</span>
        </span>
      )}
    </button>
  );

  return (
    <div className="app">
      <header className="top">
        <div className="brand-wrap">
          <span className="logo" aria-hidden="true">
            <Logo size={32} />
          </span>
          <div>
            <h1 className="brand">Five-a-Side Link</h1>
            <div className="small">
              {warmup ? "Practice round" : dayName(puzzle.date)}
              {preview ? " · preview" : ""}
            </div>
          </div>
        </div>
        <div className="top-actions">
          {!warmup && store && stats.current > 0 && (
            <button
              className="streak-badge"
              aria-label={`${stats.current} day streak. Open stats`}
              onClick={() => setPanel("stats")}
            >
              <Icon name="flame" size={15} />
              <b>{stats.current}</b>
            </button>
          )}
          <button className="icon-btn" aria-label="How to play" onClick={() => setPanel("help")}>
            <Icon name="help" size={21} />
          </button>
          <button className="icon-btn" aria-label="Stats" onClick={() => setPanel("stats")}>
            <Icon name="chart" size={21} />
          </button>
        </div>
      </header>

      <main className="play">
        {panel === "help" && (
          <Sheet title="How to play" onClose={closePanel}>
            <HowToPlay onStart={closePanel} />
          </Sheet>
        )}
        {panel === "stats" && (
          <Sheet title="Stats" onClose={closePanel}>
            <StatsPanel stats={stats} cloud={app} />
          </Sheet>
        )}

        {admin && (
          <AdminBar
            puzzle={puzzle}
            dates={dates}
            onReplay={() => {
              setGame(newGame(puzzle));
              setActive(null);
              setAddThird(false);
              setConfirmGiveUp(false);
            }}
          />
        )}

        <Scoreboard pack={pack} game={game} warmup={!!warmup} now={now} />

        {over ? (
          <Result game={game} warmup={!!warmup} />
        ) : (
          <>
            {warmup && (
              <div className="note warm" role="note">
                <div className="note-title">Warm-up</div>A practice round to learn the game. It
                doesn&apos;t count toward your stats.
                <button className="link-btn" onClick={warmup}>
                  Skip to today&apos;s puzzle
                </button>
              </div>
            )}
            {hintLines && (
              <div className="note hint" role="note" ref={hintRef}>
                <div className="note-title">
                  <Icon name="bulb" size={15} />
                  Hint: one possible path
                </div>
                {hintLines.map((line) => (
                  <p key={line}>{line}</p>
                ))}
                <p className="hint-foot">Any proven link works, not only this one.</p>
              </div>
            )}
            {game.lifelineUsed ? (
              <div className="note booked">
                <span className="mini-card yellow" aria-hidden="true" />
                <div>
                  <div className="note-title">Yellow card</div>
                  We kept the players who link. Last try: another wrong chain is a red card.
                </div>
              </div>
            ) : (
              <div className="intro">
                <p>
                  Link them with <b>2 or 3 club teammates</b>.{" "}
                  <button className="text-btn" onClick={() => setPanel("help")}>
                    Full rules
                  </button>
                </p>
              </div>
            )}
          </>
        )}

        <ol className="chain">
          {chain.map((item, k) => {
            const link = k < chain.length - 1 ? links[k]! : null;
            const searching = item.slot !== null && active === item.slot && !over;
            const empty = item.slot !== null && !item.id;
            const next = empty && item.slot === nextSlot;
            return (
              <li key={k} className="step">
                <div className="rail" aria-hidden="true">
                  <span
                    className={`dot${searching ? " active" : empty ? ` empty${next ? " next" : ""}` : ""}`}
                  />
                  {link && <span className={`seg ${link.state}`} />}
                </div>
                <div className="step-body">
                  {item.slot === null ? (
                    <PlayerCard
                      pack={pack}
                      id={item.id!}
                      label={k === 0 ? "Start" : k === chain.length - 1 ? "End" : undefined}
                      over={over}
                    />
                  ) : searching ? (
                    <SearchBox
                      pack={pack}
                      slot={item.slot}
                      onPick={(player) =>
                        play(applyMove(pack, game, { type: "set", slot: item.slot!, player }))
                      }
                      onClose={() => {
                        setActive(null);
                        if (item.slot === 2) setAddThird(false);
                      }}
                    />
                  ) : (
                    <Slot
                      pack={pack}
                      id={item.id}
                      n={item.slot + 1}
                      next={next}
                      optional={item.slot + 1 > MIN_MIDDLE_PLAYERS}
                      over={over}
                      onOpen={() => setActive(item.slot)}
                      onClear={() =>
                        play(applyMove(pack, game, { type: "clear", slot: item.slot! }))
                      }
                    />
                  )}
                  {link && <LinkLine view={link} />}
                  {!over && !third && item.slot === 1 && (
                    <button
                      className="add-third"
                      onClick={() => {
                        setAddThird(true);
                        setActive(2);
                      }}
                    >
                      <Icon name="plus" size={14} />
                      Add a 3rd player <span className="small">(optional)</span>
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        {game.error === "already-used" && (
          <p className="intro small" role="alert">
            That player is already in your chain.
          </p>
        )}

        <div className={over ? "bottom done" : "bottom"}>
          {over && warmup ? (
            <button className="btn primary" onClick={warmup}>
              Play today&apos;s puzzle
            </button>
          ) : over ? (
            <>
              {store && <StatsRow stats={stats} />}
              <ShareBox game={game} shareUrl={shareUrl} setToast={setToast} />
            </>
          ) : (
            <>
              <button className="btn primary" disabled={!filled} onClick={submit}>
                Check my link
              </button>
              <div className="tools">
                {hintButton}
                <button
                  className="btn tool"
                  disabled={game.history.length === 0}
                  onClick={() => play(undo(game))}
                >
                  <Icon name="undo" size={18} />
                  Undo
                </button>
                <button className="btn tool" onClick={() => setConfirmGiveUp(true)}>
                  <Icon name="flag" size={18} />
                  Give up
                </button>
              </div>
              {confirmGiveUp && (
                <div className="confirm" role="alertdialog" aria-label="Give up?">
                  <p style={{ margin: "0 0 10px" }}>
                    Give up and see an answer? This counts as a loss.
                  </p>
                  <div className="row">
                    <button className="btn" onClick={() => setConfirmGiveUp(false)}>
                      Keep playing
                    </button>
                    <button
                      className="btn"
                      onClick={() => (play(giveUp(pack, game)), setConfirmGiveUp(false))}
                    >
                      Give up
                    </button>
                  </div>
                </div>
              )}
              {notice && (
                <div className="small center" role="status">
                  {notice}
                </div>
              )}
            </>
          )}
          <div className="sr-only" aria-live="polite">
            {s.result === "won" ? "Solved." : ""}
          </div>
        </div>
      </main>
      <Footer reportHref={reportHref} onAbout={() => setPanel("about")} />
      {card && lastSub && (
        <CardPopup
          kind={card}
          pack={pack}
          sub={lastSub}
          reveal={game.reveal}
          name={name}
          onClose={() => setCard(null)}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

/**
 * The live scoreboard: start to end, with a countdown to the next match-up at midnight.
 * The stars, hint and cards show once the hint is used, a card is given or the game ends.
 */
function Scoreboard(props: { pack: Pack; game: Game; warmup: boolean; now: () => Date }) {
  const { pack, game, warmup, now } = props;
  const over = game.status !== "playing";
  const [left, setLeft] = useState(untilMidnight(now()));
  useEffect(() => {
    if (warmup) return;
    const t = setInterval(() => setLeft(untilMidnight(now())), 1000);
    return () => clearInterval(t);
  }, [now, warmup]);
  const stars = starsShown(game);
  const cards = cardState(game);
  // Nothing to report at the start: the row comes in with the hint, a card or the result.
  const showStats = over || game.hint !== null || cards !== "none";
  const p = (id: string) => getPlayer(pack, id);
  const start = p(game.puzzle.start);
  const end = p(game.puzzle.end);
  const status = warmup
    ? "Practice"
    : !over
      ? "Live"
      : game.status === "won"
        ? "Full time"
        : "Full time · Lost";
  return (
    <section className="board" aria-label="Scoreboard">
      <div className="board-strip">
        <span className={over ? "" : "live"}>
          {!over && <span aria-hidden="true">● </span>}
          {status}
        </span>
        {!warmup && (
          <span>
            New match-up in <b>{left}</b>
          </span>
        )}
      </div>
      <div className="board-teams">
        <div>
          <div className="board-label">Start</div>
          <div className="board-name">{start?.name ?? game.puzzle.start}</div>
          <div className="small">{start ? detailLine(start) : ""}</div>
        </div>
        <div className="board-to" aria-hidden="true">
          TO
        </div>
        <div className="right">
          <div className="board-label">End</div>
          <div className="board-name">{end?.name ?? game.puzzle.end}</div>
          <div className="small">{end ? detailLine(end) : ""}</div>
        </div>
      </div>
      {showStats && (
        <div className="board-stats">
          <div>
            <div className="board-label">Stars</div>
            <Stars
              count={stars.count}
              won={stars.won}
              label={
                over
                  ? `${stars.count} of 3 stars`
                  : `${stars.count} star${stars.count === 1 ? "" : "s"} left`
              }
            />
          </div>
          <div>
            <div className="board-label">Hint</div>
            <div className={`board-val${game.hint ? " hint" : ""}`}>
              {game.hint && <Icon name="bulb" size={13} />}
              {game.hint ? "Used" : over ? "Unused" : "1 left"}
            </div>
          </div>
          <div>
            <div className="board-label">Cards</div>
            <div
              className="board-val"
              role="img"
              aria-label={cards === "off" ? "Sent off" : cards === "booked" ? "Booked" : "No cards"}
            >
              {cards !== "none" && <span className="mini-card yellow" />}
              {cards === "off" && <span className="mini-card red" />}
              {cards === "off" ? "Off" : cards === "booked" ? "1 yellow" : "None"}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/** Data credits, and that the game has no link to any club or league. */
/** About as its own page, like Privacy, with a way back to the game. */
export function AboutPage({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  useEffect(() => {
    window.scrollTo?.(0, 0);
  }, []);
  return (
    <div className="app page">
      <button className="back" onClick={onBack}>
        <Icon name="back" size={16} />
        Back to the game
      </button>
      <h1 className="page-title">About</h1>
      {children}
    </div>
  );
}

export function Footer({ reportHref, onAbout }: { reportHref: string; onAbout: () => void }) {
  return (
    <footer className="foot">
      <p className="foot-links">
        <a href={reportHref}>Report a problem</a>
        <button className="foot-btn" onClick={onAbout}>
          About and contact
        </button>
        <a href="./privacy.html">Privacy</a>
      </p>
      <p>
        Player and squad data from{" "}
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
        ).
      </p>
      <p>
        Some 2005-06 to 2009-10 squads: source of material is{" "}
        <a href="http://www.footballsquads.com" target="_blank" rel="noreferrer">
          www.footballsquads.com
        </a>
        . Material: © FootballSquads.com, 1999 - , All Rights Reserved.
      </p>
      <p>Not affiliated with any club, league or player.</p>
    </footer>
  );
}

function PlayerCard(props: { pack: Pack; id: string; label?: string; over: boolean }) {
  const { pack, id, label, over } = props;
  const p = getPlayer(pack, id);
  // Start and end: their details are on the scoreboard, so the chain just says which they are.
  return (
    <div className="player">
      <div className="name">{p?.name ?? id}</div>
      <div className="small">{label && !over ? label : p ? detailLine(p) : ""}</div>
    </div>
  );
}

function Slot(props: {
  pack: Pack;
  id: string | null;
  n: number;
  next: boolean;
  optional: boolean;
  over: boolean;
  onOpen: () => void;
  onClear: () => void;
}) {
  const { pack, id, n, next, optional, over, onOpen, onClear } = props;
  if (!id)
    return (
      <button
        className={`player empty${next ? " next" : ""}`}
        onClick={onOpen}
        disabled={over}
        aria-label={`Player ${n}: search a player`}
      >
        <Icon name="search" size={18} />
        Search a player
        <span className="slot-label">
          Player {n}
          {optional && " · optional"}
        </span>
      </button>
    );
  const p = getPlayer(pack, id);
  if (over)
    return (
      <div className="player">
        <div className="name">{p?.name}</div>
        <div className="small">{p ? detailLine(p) : ""}</div>
      </div>
    );
  return (
    <div className="player-row">
      <button className="player" onClick={onOpen} aria-label={`Player ${n}: ${p?.name}. Change`}>
        <span className="name">{p?.name}</span>
        <span className="small">{p ? detailLine(p) : ""}</span>
      </button>
      <button className="icon-btn" onClick={onClear} aria-label={`Clear player ${n}`}>
        <Icon name="cross" />
      </button>
    </div>
  );
}

function LinkLine({ view }: { view: LinkView }) {
  if (!view.text) return null;
  return (
    <div className={`link ${view.state}`}>
      {view.state === "bad" && <Icon name="cross" size={12} />}
      {view.text}
    </div>
  );
}

function SearchBox(props: {
  pack: Pack;
  slot: number;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const { pack, slot, onPick, onClose } = props;
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const results = useMemo(() => search(pack, q), [pack, q]);
  const id = `q${slot}`;
  return (
    <div className="search">
      <label htmlFor={id}>Player {slot + 1}</label>
      <div className="search-row">
        <Icon name="search" />
        <input
          id={id}
          autoFocus
          autoComplete="off"
          placeholder="Type a name"
          value={q}
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls={`${id}-list`}
          onChange={(e) => {
            setQ(e.target.value);
            setSel(0);
          }}
          onKeyDown={(e) => {
            const n = Math.max(1, results.length);
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setSel((sel + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
            }
            if (e.key === "Enter" && results[sel]) onPick(results[sel].id);
            if (e.key === "Escape") onClose();
          }}
        />
        <button className="icon-btn" onClick={onClose} aria-label="Close search">
          <Icon name="cross" />
        </button>
      </div>
      <ul className="results" id={`${id}-list`} role="listbox">
        {results.map((p, i) => (
          <li key={p.id} role="none">
            <button
              role="option"
              aria-selected={i === sel}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(p.id)}
            >
              <div className="name">{p.name}</div>
              <div className="small">{detailLine(p)}</div>
            </button>
          </li>
        ))}
      </ul>
      {q.trim().length >= 2 && (
        <div className="small" style={{ padding: "8px 14px", borderTop: "1px solid var(--line)" }}>
          {results.length ? "Every player is listed, not only correct ones." : "No player found."}
        </div>
      )}
    </div>
  );
}

function AdminBar(props: { puzzle: Puzzle; dates: string[]; onReplay: () => void }) {
  const { puzzle, dates, onReplay } = props;
  const i = dates.indexOf(puzzle.date);
  const prev = i > 0 ? dates[i - 1] : undefined;
  const next = i >= 0 && i < dates.length - 1 ? dates[i + 1] : undefined;
  const q = location.search;
  return (
    <div className="admin" role="region" aria-label="Admin">
      <span className="admin-label">Admin</span>
      <button className="btn" onClick={onReplay}>
        Play again
      </button>
      {prev ? (
        <a className="btn" href={dayLink(prev, q)}>
          Prev day
        </a>
      ) : null}
      {next ? (
        <a className="btn" href={dayLink(next, q)}>
          Next day
        </a>
      ) : null}
    </div>
  );
}

function Result({ game, warmup }: { game: Game; warmup: boolean }) {
  const s = score(game);
  const won = s.result === "won";
  const used = (game.submissions[game.submissions.length - 1]?.chain.length ?? 2) - 2;
  return (
    <div className="result">
      <p className="big">
        {warmup && won
          ? "Nice, you've got it"
          : won
            ? "You linked them."
            : game.gaveUp
              ? "Gave up"
              : "Sent off."}
      </p>
      <div className="small">
        {won
          ? [
              `Solved on try ${s.tries} with ${used} players`,
              s.lifelineUsed && "lifeline used",
              s.hintUsed && "hint used",
              !s.shortest && game.fewest && `shortest is ${game.fewest}`,
            ]
              .filter(Boolean)
              .join(" · ")
          : "Here is a shortest answer:"}
      </div>
      {s.shortest && (
        <div className="badge">
          <Icon name="target" size={14} />
          Shortest link: {used} players
        </div>
      )}
    </div>
  );
}

function ShareBox(props: { game: Game; shareUrl?: string; setToast: (t: string) => void }) {
  const { game, shareUrl, setToast } = props;
  const text = shareText(game, shareUrl);
  const said = (r: string) =>
    setToast(
      r === "copied" ? "✓ Copied to clipboard" : r === "failed" ? "Couldn't copy. Try Share." : "",
    );
  return (
    <>
      <pre className="share" aria-label="Share preview">
        {shareText(game)}
      </pre>
      <button className="btn primary" onClick={async () => said(await shareResult(text))}>
        <Icon name="share" size={18} />
        Share result
      </button>
      <div className="row">
        <button className="btn" onClick={async () => said(await copyText(text))}>
          <Icon name="copy" />
          Copy
        </button>
        <a className="btn" href={whatsappUrl(text)} target="_blank" rel="noreferrer">
          WhatsApp
        </a>
        <a className="btn" href={xUrl(text)} target="_blank" rel="noreferrer">
          X
        </a>
        <a
          className="btn"
          href={redditUrl(shareText(game), shareUrl ?? "")}
          target="_blank"
          rel="noreferrer"
        >
          Reddit
        </a>
      </div>
    </>
  );
}

/** The pop-up after a wrong submit: a yellow card (one more try) or a red card (game over). */
function CardPopup(props: {
  kind: "yellow" | "red";
  pack: Pack;
  sub: Submission;
  reveal: string[] | null;
  name: (id: string) => string;
  onClose: () => void;
}) {
  const { kind, pack, sub, reveal, name, onClose } = props;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  const good = sub.links.filter((l) => l.link);
  const bad = sub.links.filter((l) => !l.link);
  const pair = (l: { from: string; to: string }) => `${name(l.from)} and ${name(l.to)}`;
  return (
    <div className="overlay center">
      <div
        className="card-pop"
        role="alertdialog"
        aria-modal="true"
        aria-label={kind === "yellow" ? "Yellow card" : "Red card"}
        tabIndex={-1}
        ref={ref}
      >
        <div className={`ref-card ${kind}`} aria-hidden="true" />
        <h2>{kind === "yellow" ? "Yellow card!" : "Red card!"}</h2>
        {kind === "yellow" ? (
          <>
            <p>That chain doesn&apos;t work. You have one more chance.</p>
            {good.map((l) => (
              <div className="card-good" key={l.from + l.to}>
                ✓ {pair(l)} played together at{" "}
                <b>
                  {l.link!.club}, {seasonsLabel(l.link!.seasons ?? [l.link!.season])}
                </b>
                . Kept for you.
              </div>
            ))}
            <p className="card-bad">
              ✕ {bad.map(pair).join("; ")} never played together from 2005-06 on.
            </p>
            <p className="card-note">
              We only count seasons from 2005-06 on, so older spells don&apos;t link.
            </p>
          </>
        ) : (
          <>
            <p>
              {bad.length ? `${pair(bad[0]!)} never played together from 2005-06 on. ` : ""}One way
              to link them:
            </p>
            {reveal && (
              <div className="card-answer">
                {reveal.map((id, k) => {
                  const l = k < reveal.length - 1 ? checkLink(pack, id, reveal[k + 1]!) : null;
                  return (
                    <div key={id}>
                      <b>{name(id)}</b>
                      {l && (
                        <div className="ln">
                          {l.club} · {seasonsLabel(l.seasons ?? [l.season])}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
        <button className="btn primary" onClick={onClose}>
          {kind === "yellow" ? "Try again" : "See result"}
        </button>
      </div>
    </div>
  );
}
