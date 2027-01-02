import { useEffect, useRef, useState, type ReactNode } from "react";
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
  shareText,
  type Game,
  type Pack,
  type Puzzle,
  type Submission,
} from "@cylt/engine";
import { dayLink } from "./admin";
import { reportLink } from "./contact";
import { buzz, setReminder, updateWidget } from "./native";
import { ChallengeStrip, Home } from "./Home";
import { Icon, Logo, Stars } from "./icons";
import type { ShirtNumbers } from "./numbers";
import { Pitch, type Scene } from "./Pitch";
import { About, HowToPlay, StatsPanel, StatsRow, WhatsNew } from "./Panels";
import { unseenNews } from "./releases";
import { copyText, redditUrl, shareResult, whatsappUrl, xUrl } from "./share";
import { Search } from "./Search";
import { Sheet } from "./Sheet";
import { specialOf, withSpecial, type Special } from "./special";
import { computeStats, loadResults, recordResult } from "./stats";
import { countPlay } from "./count";
import { loadGame, saveGame } from "./storage";
import { widgetData } from "./widget";
import { answerViews, hintView, linkViews, shorterAnswer, shownChain, starsShown } from "./view";
import { brokenPlayers } from "./cards";

interface Props {
  pack: Pack;
  numbers?: ShirtNumbers | null;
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
  /** False in tests: no referee's check or team photo, straight to the result. */
  animate?: boolean;
}

const HELP_SEEN = "fsl:help-seen";
/** The last version whose pop-up this player saw. */
const NEWS_SEEN = "fsl:news-seen";
/** The last big-game day whose pop-up this player saw. */
const BIG_GAME_SEEN = "fsl:big-game-seen";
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
  numbers,
  puzzle,
  preview,
  store,
  now = () => new Date(),
  shareUrl,
  admin,
  app = false,
  dataVersion,
  dates = [],
  animate = true,
}: Props) {
  const [game, setGame] = useState<Game>(
    () => (store && loadGame(store, puzzle)) || newGame(puzzle),
  );
  // The app opens on the front page; a tap on the card opens the pitch.
  const [view, setView] = useState<"home" | "game">("home");
  const [firstVisit, setFirstVisit] = useState(() => !!store && !safeGet(store, HELP_SEEN));
  const special = specialOf(puzzle);
  // On the day of a big game, a pop-up says so the first time the game opens.
  const [bigGame, setBigGame] = useState(
    () =>
      !!store &&
      !!special &&
      game.status === "playing" &&
      safeGet(store, BIG_GAME_SEEN) !== puzzle.date,
  );
  const closeBigGame = () => {
    if (store) safeSet(store, BIG_GAME_SEEN, puzzle.date);
    setBigGame(false);
  };
  // Big news shows once, on the front page. A new player has nothing to catch up on.
  // For testing, `?news=on` shows it every time.
  const [news, setNews] = useState(() =>
    new URLSearchParams(location.search).get("news") === "on"
      ? unseenNews(null)
      : store && !firstVisit && !bigGame // one pop-up a visit: news waits for the next
        ? unseenNews(safeGet(store, NEWS_SEEN))
        : null,
  );
  useEffect(() => {
    const latest = unseenNews(null);
    if (store && firstVisit && latest) safeSet(store, NEWS_SEEN, latest.version);
  }, [store, firstVisit]);
  const closeNews = () => {
    if (store && news) safeSet(store, NEWS_SEEN, news.version);
    setNews(null);
  };
  const [showHint, setShowHint] = useState(false);
  const [confirmHint, setConfirmHint] = useState(false);
  const [showShorter, setShowShorter] = useState(false);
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
  /** The yellow or red card pop-up after a wrong submit. */
  const [card, setCard] = useState<"yellow" | "red" | null>(null);
  const [panel, setPanel] = useState<"help" | "stats" | "about" | "news" | null>(null);
  /** The release log goes back to where it was opened: About, or the front page. */
  const [newsFrom, setNewsFrom] = useState<"about" | null>(null);
  const [results, setResults] = useState(() => (store ? loadResults(store) : {}));
  const stats = computeStats(results, preview ? undefined : puzzle.number);
  useEffect(() => {
    if (!store) return;
    saveGame(store, game);
    if (game.status === "playing") return;
    setResults(recordResult(store, game));
    if (!admin && !preview) void countPlay(store, game, app);
  }, [game, store, admin, preview, app]);

  // App: keep the Home Screen widget up to date (streak, this week, and
  // today's result written as in the share text).
  const shareLine = game.status === "playing" ? null : (shareText(game).split("\n")[1] ?? null);
  useEffect(() => {
    if (app && !admin && !preview) void updateWidget(widgetData(results, puzzle, shareLine));
  }, [app, admin, preview, results, puzzle, shareLine]);

  const closePanel = () => setPanel(null);

  // The browser's back button (or swipe) goes from the pitch to the front page.
  useEffect(() => {
    const back = () => {
      setView("home");
      setPlaying(null);
      setActive(null);
      setShowHint(false);
      setConfirmHint(false);
      setConfirmGiveUp(false);
      setShowShorter(false);
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  useEffect(() => {
    window.scrollTo?.(0, 0);
  }, [view]);
  const openGame = () => {
    setPanel(null);
    if (view === "game") return;
    if (store) safeSet(store, HELP_SEEN, "1");
    setFirstVisit(false);
    window.history.pushState({ fsl: "game" }, "");
    setView("game");
  };

  const play = (next: Game) => {
    setGame(next);
    setActive(null);
  };
  /**
   * An answer playing out. The game itself is already saved, so closing the app halfway
   * is no free look; the screen shows the game as it was until this ends.
   */
  const [playing, setPlaying] = useState<
    (Omit<Scene, "onDone"> & { before: Game; card: "yellow" | "red" | null }) | null
  >(null);
  const endScene = () => {
    if (playing?.card) setCard(playing.card);
    setPlaying(null);
  };
  const scene: Scene | null = playing && {
    ...playing,
    onDone: () =>
      playing.at === "check" && playing.end ? setPlaying({ ...playing, at: "photo" }) : endScene(),
  };
  const finished = game.status !== "playing";
  const over = finished && !playing;
  const shown = playing?.before ?? game;
  // App: keep the next two weeks of reminders queued, and drop today's once played.
  useEffect(() => {
    if (app && store?.getItem("fsl:reminder") === "1")
      void setReminder(true, finished).catch(() => {});
  }, [app, store, finished]);
  // Player 3 is optional: hidden until asked for (or already filled).
  const third = addThird || shown.slots[2] !== null;
  const chain = shownChain(
    shown,
    // No empty 3rd place while an answer plays out.
    playing ? shown.slots[2] !== null : third,
  );
  const links = linkViews(pack, shown, third);
  const shorter = shorterAnswer(pack, game);
  const shorterTitle = shorter ? `A ${shorter.length - 2}-player link` : "";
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
  // The place to fill next is orange: the first empty one, not counting the optional 3rd.
  // After a hint, it is the place the hint is about.
  const hint = hintView(pack, game);
  const nextSlot = hint?.next ?? game.slots.slice(0, MIN_MIDDLE_PLAYERS).indexOf(null);
  const lastSub = game.submissions[game.submissions.length - 1];
  const name = (id: string) => getPlayer(pack, id)?.name ?? id;

  /** When the check started: a quick double tap on the button must not skip it. */
  const began = useRef(0);
  const skip = () => {
    if (Date.now() - began.current > 900) endScene();
  };

  const takeHint = () => {
    const next = getHint(pack, game);
    play(next);
    // Open the 3rd place if the hint needs it.
    if (next.hint && (next.hint.slot === 2 || next.hint.keep[2])) setAddThird(true);
    setConfirmHint(false);
    setShowHint(true);
  };

  /** Plays out a submit or a give-up from the game as it was before it. */
  const show = (next: Game, card: "yellow" | "red" | null) => {
    if (!animate) return setCard(card);
    began.current = Date.now();
    const before = game;
    const end =
      next.status === "won" ? "win" : next.gaveUp ? "quit" : next.status === "lost" ? "lose" : null;
    // The links of what was submitted; for a give-up, those already proven.
    const asked = next.gaveUp ? before : { ...before, submissions: next.submissions };
    setPlaying({
      before,
      card,
      end,
      at: next.gaveUp ? "photo" : "check",
      links: linkViews(pack, asked, before.slots[2] !== null),
      stars: starsShown(next).count,
    });
    window.scrollTo?.({ top: 0, behavior: "smooth" });
  };

  const submit = () => {
    let next = applyMove(pack, game, { type: "submit" });
    if (next.submissions.length === game.submissions.length) return play(next);
    if (!animate) buzz(next.status === "won" ? "won" : "wrong");
    const card = next.status === "playing" ? "yellow" : next.status === "lost" ? "red" : null;
    if (next.status === "playing") {
      // Yellow card: keep the players joined to the start or end by proven
      // links, clear the rest for the second try.
      const sub = next.submissions[next.submissions.length - 1]!;
      for (const id of brokenPlayers(sub)) {
        const slot = next.slots.indexOf(id);
        if (slot >= 0) next = applyMove(pack, next, { type: "clear", slot });
      }
    }
    play(next);
    show(next, card);
  };

  if (panel === "about")
    return (
      <InfoPage title="About" onBack={closePanel}>
        <About
          reportHref={reportHref}
          reminder={app && store ? store : undefined}
          playedToday={over}
          app={app}
          onNews={() => {
            setNewsFrom("about");
            setPanel("news");
          }}
        />
      </InfoPage>
    );
  if (panel === "news")
    return (
      <InfoPage key="news" title="Release log" onBack={() => setPanel(newsFrom)}>
        <WhatsNew />
      </InfoPage>
    );

  const sheets = (
    <>
      {panel === "help" && (
        <Sheet title="How to play" onClose={closePanel}>
          <HowToPlay onStart={openGame} />
        </Sheet>
      )}
      {panel === "stats" && (
        <Sheet title="Stats" onClose={closePanel}>
          <StatsPanel stats={stats} cloud={app} />
        </Sheet>
      )}
    </>
  );
  const adminBar = admin && (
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
  );
  const helpButton = (
    <button className="icon-btn" aria-label="How to play" onClick={() => setPanel("help")}>
      <Icon name="help" size={21} />
    </button>
  );

  if (view === "home")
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
                {dayName(puzzle.date)}
                {preview ? " · preview" : ""}
              </div>
            </div>
          </div>
          <div className="top-actions">
            {store && stats.current > 0 && (
              <button
                className="streak-badge"
                aria-label={`${stats.current} day streak. Open stats`}
                onClick={() => setPanel("stats")}
              >
                <Icon name="flame" size={15} />
                <b>{stats.current}</b>
              </button>
            )}
            {helpButton}
            <button className="icon-btn" aria-label="Stats" onClick={() => setPanel("stats")}>
              <Icon name="chart" size={21} />
            </button>
          </div>
        </header>
        <main className="play">
          {adminBar}
          <Home
            pack={pack}
            game={game}
            special={special}
            now={now}
            firstVisit={firstVisit}
            onPlay={openGame}
            app={app}
          />
        </main>
        <Footer reportHref={reportHref} onAbout={() => setPanel("about")} />
        {sheets}
        {bigGame && special && (
          <Popup label="Big game day" onClose={closeBigGame}>
            <div className="big-clubs" aria-hidden="true">
              {[special.start, special.end].map((side) => (
                <span key={side.club} style={{ background: side.color, color: side.text }}>
                  {side.club}
                </span>
              ))}
            </div>
            <h2>It&apos;s a big game day!</h2>
            <p>
              {special.start.club} play {special.end.club} today, so here&apos;s a special edition:
              link a current player from each club.
            </p>
            <button
              className="btn primary"
              onClick={() => {
                closeBigGame();
                openGame();
              }}
            >
              Let&apos;s play
            </button>
          </Popup>
        )}
        {news?.popup && (
          <Popup label="What's new" onClose={closeNews}>
            <h2>{news.popup.title}</h2>
            <p>{news.popup.text}</p>
            <button className="btn primary" onClick={closeNews}>
              Got it
            </button>
            <p className="small all-news">
              <button
                className="foot-btn"
                onClick={() => {
                  closeNews();
                  setNewsFrom(null);
                  setPanel("news");
                }}
              >
                See all changes
              </button>
            </p>
          </Popup>
        )}
      </div>
    );

  return (
    <div className="app">
      <header className="top game-top">
        <button className="icon-btn" aria-label="Back" onClick={() => window.history.back()}>
          <Icon name="back" size={24} />
        </button>
        <h1 className="brand">Five-a-Side Link</h1>
        {helpButton}
      </header>
      <main className="play">
        {adminBar}
        <section
          className={`card${!over && shown.lifelineUsed ? " booked-card" : ""}`}
          aria-label="Pitch"
        >
          <ChallengeStrip over={over} now={now} />
          <Pitch
            pack={pack}
            chain={chain}
            links={links}
            nextSlot={nextSlot}
            over={over}
            special={special}
            numbers={numbers}
            scene={scene}
            onOpen={setActive}
          />
        </section>

        <div className="side">
          {!over && (
            // Shown on an open iPhone Duo, where this half has room.
            <p className="side-note" aria-hidden="true">
              Link <b>{name(puzzle.start)}</b> to <b>{name(puzzle.end)}</b> with 2 or 3 club
              teammates.
            </p>
          )}
          {scene ? null : over ? (
            <Result
              game={game}
              fewer={shorter && shorter.length - 2}
              onFewer={() => setShowShorter(true)}
            />
          ) : (
            <button
              className="add-third"
              onClick={() => {
                if (third && game.slots[2] !== null)
                  play(applyMove(pack, game, { type: "clear", slot: 2 }));
                setAddThird(!third);
              }}
            >
              <Icon name={third ? "minus" : "plus"} size={14} />
              {third ? "Remove 3rd player" : "Add a 3rd player (optional)"}
            </button>
          )}
          {!over && !scene && game.lifelineUsed && (
            <p className="booked">
              <span className="mini-card yellow" aria-hidden="true" />
              Booked: last try before a red card.
            </p>
          )}
          {game.error === "already-used" && (
            <p className="alert small" role="alert">
              That player is already in your chain.
            </p>
          )}
          <div className={over ? "bottom done" : "bottom"}>
            {scene ? (
              <button className="btn" onClick={skip}>
                Skip
              </button>
            ) : over ? (
              <>
                {store && <StatsRow stats={stats} />}
                <ShareBox game={game} special={special} shareUrl={shareUrl} setToast={setToast} />
              </>
            ) : (
              <>
                <button className="btn primary" disabled={!filled} onClick={submit}>
                  Check my link
                </button>
                <div className="tools">
                  <button
                    className="btn tool"
                    aria-label={game.hint ? "See hint again" : "Get hint"}
                    title={game.hint ? "See your hint again" : "Get a hint (costs a star)"}
                    onClick={() => (game.hint ? setShowHint(true) : setConfirmHint(true))}
                  >
                    <Icon name="bulb" size={18} />
                    <span className="stack">
                      Hint
                      <span className="left">{game.hint ? "Used · see again" : "1 left"}</span>
                    </span>
                  </button>
                  <button className="btn tool" onClick={() => setConfirmGiveUp(true)}>
                    <Icon name="flag" size={18} />
                    Give up
                  </button>
                </div>
              </>
            )}
            <div className="sr-only" aria-live="polite">
              {over && game.status === "won" ? "Solved." : ""}
            </div>
          </div>
        </div>
      </main>
      {sheets}
      {active !== null && !over && (
        <Search
          pack={pack}
          slot={active}
          current={game.slots[active] ? name(game.slots[active]) : null}
          onPick={(player) => play(applyMove(pack, game, { type: "set", slot: active, player }))}
          onRemove={() => play(applyMove(pack, game, { type: "clear", slot: active }))}
          onClose={() => setActive(null)}
        />
      )}
      {showShorter && shorter && (
        <Sheet title={shorterTitle} onClose={() => setShowShorter(false)}>
          <Pitch
            pack={pack}
            {...answerViews(pack, shorter)}
            nextSlot={-1}
            over
            special={special}
            numbers={numbers}
            onOpen={() => {}}
          />
        </Sheet>
      )}
      {confirmHint && !over && (
        <Popup label="Use your hint?" onClose={() => setConfirmHint(false)}>
          <h2>Use your hint?</h2>
          <p>You&apos;ll lose 1 star from your final rating.</p>
          <div className="row">
            <button className="btn" onClick={() => setConfirmHint(false)}>
              Keep playing
            </button>
            <button className="btn primary" onClick={takeHint}>
              Use hint
            </button>
          </div>
        </Popup>
      )}
      {showHint && !over && (hint || game.error === "already-linked") && (
        <Popup label="Hint" onClose={() => setShowHint(false)}>
          <div className="hint-icon" aria-hidden="true">
            <Icon name="bulb" size={28} />
          </div>
          {hint ? (
            <>
              <h2>{hint.title}</h2>
              <p>
                {hint.text.split(/(\d{4}-\d{2})/).map((part, k) =>
                  // Odd parts are seasons: keep "2022-23" on one line.
                  k % 2 ? (
                    <span key={k} className="season">
                      {part}
                    </span>
                  ) : (
                    part
                  ),
                )}
              </p>
              {hint.notes.map((note) => (
                <p key={note} className="hint-note">
                  {note}
                </p>
              ))}
              <p className="card-note">This is just one option. Other players can work too.</p>
            </>
          ) : (
            <>
              <h2>No hint needed</h2>
              <p>Your players already link these two. Close this and tap Check my link.</p>
              <p className="card-note">You keep your hint and your star.</p>
            </>
          )}
          <button className="btn primary" onClick={() => setShowHint(false)}>
            Got it
          </button>
        </Popup>
      )}
      {confirmGiveUp && !over && (
        <Popup label="Give up?" onClose={() => setConfirmGiveUp(false)}>
          <h2>Give up?</h2>
          <p>You&apos;ll see an answer. This counts as a loss.</p>
          <div className="row">
            <button className="btn" onClick={() => setConfirmGiveUp(false)}>
              Keep playing
            </button>
            <button
              className="btn"
              onClick={() => {
                const next = giveUp(pack, game);
                play(next);
                setConfirmGiveUp(false);
                show(next, null);
              }}
            >
              Give up
            </button>
          </div>
        </Popup>
      )}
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

/** A small pop-up in the middle of the screen. Escape or a tap outside shuts it. */
function Popup(props: { label: string; onClose: () => void; children: ReactNode }) {
  const { label, onClose, children } = props;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div className="overlay center" onClick={onClose}>
      <div
        className="card-pop"
        role="alertdialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        ref={ref}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

/** About and the release log as their own pages, like Privacy, with a way back. */
function InfoPage(props: { title: string; onBack: () => void; children: ReactNode }) {
  const { title, onBack, children } = props;
  useEffect(() => {
    window.scrollTo?.(0, 0);
  }, []);
  return (
    <div className="app page">
      <button className="back" onClick={onBack}>
        <Icon name="back" size={16} />
        Back
      </button>
      <h1 className="page-title">{title}</h1>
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
          About
        </button>
        <a href="./privacy.html">Privacy</a>
      </p>
    </footer>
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

/** `fewer`: how many players the shortest answer needs, when the win used more. */
function Result(props: { game: Game; fewer: number | null; onFewer: () => void }) {
  const { game, fewer, onFewer } = props;
  const s = score(game);
  const won = s.result === "won";
  const used = (game.submissions[game.submissions.length - 1]?.chain.length ?? 2) - 2;
  const stars = starsShown(game);
  return (
    <div className="result">
      <p className="big">
        {won ? "You linked them." : game.gaveUp ? "Gave up" : "Sent off."}
        {won && <Stars count={stars.count} won label={`${stars.count} of 3 stars`} />}
      </p>
      <div className="small">
        {won
          ? [
              `Solved on try ${s.tries} with ${used} players`,
              s.lifelineUsed && "lifeline used",
              s.hintUsed && "hint used",
            ]
              .filter(Boolean)
              .join(" · ")
          : "This is a shortest answer."}
        {fewer && (
          <>
            {" · "}
            <button className="text-link" onClick={onFewer}>
              See a {fewer}-player link
            </button>
          </>
        )}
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

function ShareBox(props: {
  game: Game;
  special: Special | null;
  shareUrl?: string;
  setToast: (t: string) => void;
}) {
  const { game, special, shareUrl, setToast } = props;
  const text = withSpecial(shareText(game, shareUrl), special);
  const said = (r: string) =>
    setToast(
      r === "copied" ? "✓ Copied to clipboard" : r === "failed" ? "Couldn't copy. Try Share." : "",
    );
  return (
    <>
      <pre className="share" aria-label="Share preview">
        {withSpecial(shareText(game), special)}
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
              ✕ {bad.map(pair).join("; ")} never played together from 2010-11 on.
            </p>
            <p className="card-note">
              We only count seasons from 2010-11 on, so older spells don&apos;t link.
            </p>
          </>
        ) : (
          <>
            <p>
              {bad.length ? `${pair(bad[0]!)} never played together from 2010-11 on. ` : ""}One way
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
