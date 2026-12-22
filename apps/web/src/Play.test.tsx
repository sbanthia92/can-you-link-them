// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { buildSquadPack, loadPack } from "@cylt/engine";
import { pack, puzzle } from "./fixture.test-util";
import { Play } from "./Play";

afterEach(cleanup);
const now = () => new Date(2027, 0, 1, 12);

async function pick(
  user: ReturnType<typeof userEvent.setup>,
  slot: number,
  query: string,
  name: string,
) {
  const add = screen.queryByRole("button", { name: /Add a 3rd player/ });
  if (slot === 3 && add) await user.click(add);
  else
    await user.click(
      screen.getByRole("button", { name: new RegExp(`^Player ${slot}: search a player`) }),
    );
  await user.type(screen.getByRole("combobox"), query);
  await user.click(screen.getByRole("option", { name: new RegExp(name) }));
}

describe("Play", () => {
  it("shows start, end, 2 empty slots, an optional 3rd, and what is left", () => {
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    expect(screen.getAllByText("Start Striker").length).toBeGreaterThan(0);
    expect(screen.getAllByText("End Forward").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Search a player")).toHaveLength(2);
    expect(screen.getByRole("button", { name: /Add a 3rd player/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Get hint" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Get hint" }).textContent).toBe("Hint1 left");
    // Stars and cards stay hidden until there is something to show.
    expect(screen.queryByLabelText("No cards")).toBeNull();
    expect(screen.queryByLabelText("3 stars left")).toBeNull();
    // The scoreboard: the countdown to the next pair.
    expect(screen.getByRole("region", { name: "Scoreboard" }).textContent).toMatch(
      /New match-up in \d+:\d\d:\d\d/,
    );
    expect(
      (screen.getByRole("button", { name: "Check my link" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("marks the next box to fill, one at a time, until there are enough players", async () => {
    const user = userEvent.setup();
    const { container } = render(<Play pack={pack} puzzle={puzzle} now={now} />);
    const marked = () =>
      [...container.querySelectorAll(".player.next")].map((b) => b.getAttribute("aria-label"));
    expect(marked()).toEqual(["Player 1: search a player"]);
    await pick(user, 1, "alpha ace", "Alpha Ace");
    expect(marked()).toEqual(["Player 2: search a player"]);
    await pick(user, 2, "mid man", "Mid Man");
    expect(marked()).toEqual([]);
  });

  it("shows the stars, hint and cards row once the hint is used", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await user.click(screen.getByRole("button", { name: "Get hint" }));
    expect(screen.getByLabelText("2 stars left")).toBeTruthy();
    expect(screen.getByLabelText("No cards")).toBeTruthy();
  });

  it("search shows position and nationality only", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await user.click(screen.getByRole("button", { name: "Player 1: search a player" }));
    await user.type(screen.getByRole("combobox"), "alpha");
    const option = screen.getByRole("option", { name: /Alpha Ace/ });
    expect(option.textContent).toBe("Alpha AceMidfielder · Germany");
  });

  it("wins with a good chain and offers sharing", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await pick(user, 1, "alpha ace", "Alpha Ace");
    await pick(user, 2, "mid man", "Mid Man");
    await pick(user, 3, "carl close", "Carl Close");
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    expect(screen.getByText("You linked them.")).toBeTruthy();
    expect(screen.getByRole("img", { name: "3 of 3 stars" })).toBeTruthy();
    expect(screen.getByLabelText("Share preview").textContent).toBe(
      "Five-a-Side Link · Jan 1\n⭐⭐⭐ 🎯",
    );
    // the shortest link here needs 3 players
    expect(screen.getByText(/Shortest link: 3 players/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Share result/ })).toBeTruthy();
  });

  it("gives a yellow card on a wrong submit, then a red card and an answer", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await pick(user, 1, "alpha ace", "Alpha Ace");
    await pick(user, 2, "mid two", "Mid Two");
    await pick(user, 3, "carl two", "Carl Two");
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    const yellow = screen.getByRole("alertdialog", { name: "Yellow card" });
    expect(yellow.textContent).toContain("one more chance");
    expect(yellow.textContent).toContain("never played together");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByLabelText("Booked")).toBeTruthy();
    // Alpha Ace and Mid Two are each joined to an end, so both stay; the one
    // broken link between them is marked, with no faces anywhere
    expect(screen.getByText("Never teammates")).toBeTruthy();
    expect(document.querySelector(".face")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    const red = screen.getByRole("alertdialog", { name: "Red card" });
    expect(red.textContent).toContain("One way to link them");
    await user.click(screen.getByRole("button", { name: "See result" }));
    expect(screen.getByText("Sent off.")).toBeTruthy();
    expect(screen.getByLabelText("Sent off")).toBeTruthy();
    expect(screen.getByText("Barcelona · 2022-23")).toBeTruthy();
  });

  it("keeps proven players after a yellow card and clears the broken ones", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    // S-A ok, A-M2 broken, M2-C broken, C-E ok: only Mid Two goes
    await pick(user, 1, "alpha ace", "Alpha Ace");
    await pick(user, 2, "mid two", "Mid Two");
    await pick(user, 3, "carl close", "Carl Close");
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    const pop = screen.getByRole("alertdialog", { name: "Yellow card" }).textContent!;
    expect(pop).toContain("Start Striker and Alpha Ace played together at Dortmund");
    expect(pop).toContain("Carl Close and End Forward played together at Barcelona");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByRole("button", { name: /^Player 2: search a player/ })).toBeTruthy();
    expect(screen.getByText("Alpha Ace")).toBeTruthy();
    expect(screen.getByText("Carl Close")).toBeTruthy();
    expect(screen.getByText("Dortmund · 2019-20")).toBeTruthy();
  });

  it("gives the hint once", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await user.click(screen.getByRole("button", { name: "Get hint" }));
    // The hint is one box under the scoreboard, saying other paths work too.
    const note = screen.getByRole("note");
    expect(note.textContent).toContain("Hint: one possible path");
    expect(note.textContent).toContain("Start Striker played with him at Dortmund · 2019-20");
    expect(note.textContent).toContain("Any proven link works");
    expect(screen.getByLabelText("2 stars left")).toBeTruthy();
    const used = screen.getByRole("button", { name: /Hint used/ });
    expect(used.getAttribute("aria-disabled")).toBe("true");
    expect(used.title).toBe("Hint used: one per puzzle");
    await user.click(used);
    expect(screen.getAllByRole("note")).toHaveLength(1);
    expect(screen.getByText("Hint used: one per puzzle")).toBeTruthy();
  });

  it("asks before giving up", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await user.click(screen.getByRole("button", { name: "Give up" }));
    await user.click(screen.getByRole("button", { name: "Keep playing" }));
    expect(screen.queryByText("Gave up")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Give up" }));
    // The button at the bottom asks; the button in the question gives up.
    expect(screen.getAllByRole("button", { name: "Give up" })).toHaveLength(2);
    await user.click(screen.getAllByRole("button", { name: "Give up" }).at(-1)!);
    expect(screen.getByText("Gave up")).toBeTruthy();
  });

  it("refuses a player already in the chain, and can clear and undo", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await pick(user, 1, "alpha ace", "Alpha Ace");
    await pick(user, 2, "alpha ace", "Alpha Ace");
    expect(screen.getByRole("alert").textContent).toContain("already in your chain");
    await user.click(screen.getByRole("button", { name: "Clear player 1" }));
    expect(screen.getAllByText("Search a player")).toHaveLength(2);
  });

  it("hides the 3rd slot again if search is closed without a pick", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await user.click(screen.getByRole("button", { name: /Add a 3rd player/ }));
    expect(screen.getByRole("combobox")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Close search" }));
    expect(screen.getByRole("button", { name: /Add a 3rd player/ })).toBeTruthy();
  });

  it("resumes from storage", async () => {
    const m = new Map<string, string>();
    const store = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    };
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} store={store} />);
    await pick(user, 1, "alpha ace", "Alpha Ace");
    cleanup();
    render(<Play pack={pack} puzzle={puzzle} now={now} store={store} />);
    expect(screen.getByText("Alpha Ace")).toBeTruthy();
  });

  it("resumes the hint and lifeline after reopening", async () => {
    const m = new Map<string, string>();
    const store = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    };
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} store={store} />);
    await user.click(screen.getByRole("button", { name: "Get hint" }));
    await pick(user, 1, "mid man", "Mid Man");
    await pick(user, 2, "alpha ace", "Alpha Ace");
    await pick(user, 3, "carl close", "Carl Close");
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    cleanup();
    render(<Play pack={pack} puzzle={puzzle} now={now} store={store} />);
    expect(screen.getByRole("button", { name: /Hint used/ })).toBeTruthy();
    expect(screen.getByRole("note").textContent).toContain("Dortmund");
    expect(screen.getByLabelText("Booked")).toBeTruthy();
    expect(screen.getByText(/Last try: another wrong chain is a red card/)).toBeTruthy();
  });

  it("shows a finished game as finished after reopening", async () => {
    const m = new Map<string, string>();
    const store = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    };
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} store={store} />);
    await pick(user, 1, "alpha ace", "Alpha Ace");
    await pick(user, 2, "mid man", "Mid Man");
    await pick(user, 3, "carl close", "Carl Close");
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    cleanup();
    render(<Play pack={pack} puzzle={puzzle} now={now} store={store} />);
    expect(screen.getByText("You linked them.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Check my link" })).toBeNull();
  });
});

describe("Play: 2 or 3 players", () => {
  // a pack where S and E link through 2 players (S-P-Q-E) or 3 (S-A-B-C-E)
  const small = loadPack(
    buildSquadPack(
      { built: "x", rule: "r", source: "s", version: 1 },
      ["S", "E", "P", "Q", "A", "B", "C"].map((id, i) => ({
        id,
        name: `Name ${id}`,
        fame: 100 - i,
      })),
      [
        { club: "One", season: 2012, players: ["S", "P"] },
        { club: "Two", season: 2013, players: ["P", "Q"] },
        { club: "Two", season: 2014, players: ["P", "Q"] },
        { club: "Three", season: 2015, players: ["Q", "E"] },
        { club: "Four", season: 2016, players: ["S", "A"] },
        { club: "Five", season: 2017, players: ["A", "B"] },
        { club: "Six", season: 2018, players: ["B", "C"] },
        { club: "Seven", season: 2019, players: ["C", "E"] },
      ],
    ),
  );
  const pz = { number: 3, date: "2027-01-01", start: "S", end: "E" };

  it("submits with 2 players, marks Player 3 optional, and gives the 🎯 badge", async () => {
    const user = userEvent.setup();
    render(<Play pack={small} puzzle={pz} now={now} />);
    expect(screen.getByRole("button", { name: /Add a 3rd player/ }).textContent).toContain(
      "(optional)",
    );
    await pick(user, 1, "name p", "Name P");
    expect(
      (screen.getByRole("button", { name: "Check my link" }) as HTMLButtonElement).disabled,
    ).toBe(true);
    await pick(user, 2, "name q", "Name Q");
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    expect(screen.getByText("You linked them.")).toBeTruthy();
    expect(screen.getByText(/Solved on try 1 with 2 players/)).toBeTruthy();
    expect(screen.getByText(/Shortest link: 2 players/)).toBeTruthy();
    expect(screen.getByText("Two · 2013-14 to 2014-15")).toBeTruthy();
    expect(screen.queryByText("Search a player")).toBeNull();
  });

  it("a 3-player win gets no badge and says the shortest", async () => {
    const user = userEvent.setup();
    render(<Play pack={small} puzzle={pz} now={now} />);
    await pick(user, 1, "name a", "Name A");
    await pick(user, 2, "name b", "Name B");
    await pick(user, 3, "name c", "Name C");
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    expect(screen.getByText(/with 3 players · shortest is 2/)).toBeTruthy();
    expect(screen.queryByText(/Shortest link/)).toBeNull();
  });
});

describe("Play: help and stats", () => {
  const memory = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    };
  };

  it("shows how to play on the first visit only, and it can be reopened", async () => {
    const store = memory();
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} store={store} />);
    const help = screen.getByRole("dialog", { name: "How to play" });
    expect(help.textContent).toContain("National teams and friendlies don't count");
    expect(help.textContent).toContain("Super cups and the Club World Cup count");
    await user.click(screen.getByRole("button", { name: "Play" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    cleanup();
    render(<Play pack={pack} puzzle={puzzle} now={now} store={store} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: "How to play" }));
    expect(screen.getByRole("dialog", { name: "How to play" })).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("counts a win in the stats and offers Reddit", async () => {
    const store = memory();
    store.setItem("fsl:help-seen", "1");
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} store={store} shareUrl="https://x.test/" />);
    await pick(user, 1, "alpha ace", "Alpha Ace");
    await pick(user, 2, "mid man", "Mid Man");
    await pick(user, 3, "carl close", "Carl Close");
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    expect(JSON.parse(store.getItem("fsl:results")!)).toEqual({ 1: 3 });
    expect(screen.getByRole("link", { name: "Reddit" }).getAttribute("href")).toContain(
      "reddit.com/submit?url=https%3A%2F%2Fx.test%2F",
    );
    await user.click(screen.getByRole("button", { name: "Stats" }));
    const stats = screen.getByRole("dialog", { name: "Stats" });
    expect(stats.textContent).toContain("Played");
    expect(stats.textContent).toContain("100");
  });
});

describe("search keys", () => {
  it("picks with the arrow keys and Enter, closes with Escape", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await user.click(screen.getByRole("button", { name: "Player 1: search a player" }));
    await user.type(screen.getByRole("combobox"), "alpha");
    await user.keyboard("{ArrowDown}{Enter}");
    expect(screen.getByText("Alpha Two")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Player 2: search a player" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("hides the admin bar for players", () => {
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    expect(screen.queryByRole("region", { name: "Admin" })).toBeNull();
  });

  it("admin can play the same puzzle again and jump between days", async () => {
    const user = userEvent.setup();
    const dates = ["2026-12-31", "2027-01-01", "2027-01-02"];
    render(<Play pack={pack} puzzle={puzzle} now={now} admin dates={dates} />);
    await user.click(screen.getByRole("button", { name: "Give up" }));
    await user.click(screen.getAllByRole("button", { name: "Give up" }).at(-1)!);
    expect(screen.getByText("Gave up")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Play again" }));
    expect(screen.getAllByText("Search a player")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Prev day" }).getAttribute("href")).toBe(
      "?date=2026-12-31",
    );
    expect(screen.getByRole("link", { name: "Next day" }).getAttribute("href")).toBe(
      "?date=2027-01-02",
    );
  });

  it("has a pre-filled problem report and an About sheet with the contact email", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} dataVersion={3} />);
    const report = screen.getAllByRole("link", { name: "Report a problem" })[0]!;
    const href = report.getAttribute("href")!;
    expect(href.startsWith("mailto:hello@fiveasidelink.com?")).toBe(true);
    expect(decodeURIComponent(href)).toContain(`Puzzle: ${puzzle.date}`);
    expect(decodeURIComponent(href)).toContain("Data: pack 3");
    expect(screen.getByRole("link", { name: "Privacy" }).getAttribute("href")).toBe(
      "./privacy.html",
    );
    await user.click(screen.getByRole("button", { name: "About and contact" }));
    expect(screen.getByRole("heading", { name: "About" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "hello@fiveasidelink.com" })).toBeTruthy();
    // its own page: the game is gone until "Back to the game"
    expect(screen.queryByText("Search a player")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Back to the game" }));
    expect(screen.getAllByText("Search a player").length).toBeGreaterThan(0);
  });

  it("shows the streak in the top bar only when it is above 0", async () => {
    const store = (results: string) => {
      const m = new Map([
        ["fsl:help-seen", "1"],
        ["fsl:results", results],
      ]);
      return {
        getItem: (k: string) => m.get(k) ?? null,
        setItem: (k: string, v: string) => void m.set(k, v),
      };
    };
    const p5 = { ...puzzle, number: 5 };
    const n = p5.number;
    render(
      <Play
        pack={pack}
        puzzle={p5}
        now={now}
        store={store(JSON.stringify({ [n - 2]: 3, [n - 1]: 2 }))}
      />,
    );
    const badge = screen.getByRole("button", { name: "2 day streak. Open stats" });
    expect(badge.textContent).toContain("2");
    cleanup();
    render(
      <Play
        pack={pack}
        puzzle={p5}
        now={now}
        store={store(JSON.stringify({ [n - 2]: 3, [n - 1]: 0 }))}
      />,
    );
    expect(screen.queryByRole("button", { name: /day streak/ })).toBeNull();
  });

  it("shows a visible note after copying the result", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await pick(user, 1, "alpha ace", "Alpha Ace");
    await pick(user, 2, "mid man", "Mid Man");
    await pick(user, 3, "carl close", "Carl Close");
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    await user.click(screen.getByRole("button", { name: /^Copy$/ }));
    expect((await screen.findByRole("status")).textContent).toMatch(
      /Copied to clipboard|Couldn't copy/,
    );
  });
});

describe("Play warm-up", () => {
  const memStore = () => {
    const m = new Map<string, string>([["fsl:help-seen", "1"]]);
    return {
      m,
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    };
  };

  it("is a practice round that is never saved or counted", async () => {
    const user = userEvent.setup();
    const store = memStore();
    let done = 0;
    render(<Play pack={pack} puzzle={puzzle} now={now} store={store} warmup={() => done++} />);
    expect(screen.getByText("Practice round")).toBeTruthy();
    expect(screen.getByText(/doesn't count toward your stats/)).toBeTruthy();
    await pick(user, 1, "alpha ace", "Alpha Ace");
    await pick(user, 2, "mid man", "Mid Man");
    await pick(user, 3, "carl close", "Carl Close");
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    expect(screen.getByText("Nice, you've got it")).toBeTruthy();
    expect(screen.queryByLabelText("Share preview")).toBeNull();
    expect([...store.m.keys()]).toEqual(["fsl:help-seen"]);
    await user.click(screen.getByRole("button", { name: /Play today's puzzle/ }));
    expect(done).toBe(1);
  });

  it("can be skipped", async () => {
    const user = userEvent.setup();
    let done = 0;
    render(<Play pack={pack} puzzle={puzzle} now={now} store={memStore()} warmup={() => done++} />);
    await user.click(screen.getByRole("button", { name: "Skip to today's puzzle" }));
    expect(done).toBe(1);
  });
});
