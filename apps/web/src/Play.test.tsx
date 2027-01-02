// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render as renderPlay,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildSquadPack, loadPack } from "@cylt/engine";
import { cloneElement, type ReactElement } from "react";
import { pack, puzzle } from "./fixture.test-util";
import { Play } from "./Play";
import { RELEASES, unseenNews } from "./releases";

/** Opens the app and taps through the front page to the pitch. Answers show their result at once. */
function render(ui: ReactElement, animate = false) {
  const r = renderPlay(cloneElement(ui as ReactElement<{ animate?: boolean }>, { animate }));
  fireEvent.click(screen.getByRole("button", { name: /^(Play|Continue|See result)$/ }));
  return r;
}
const passes = () => [...document.querySelectorAll(".pass")].map((p) => p.textContent);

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
    expect(screen.getByRole("region", { name: "Pitch" }).textContent).toMatch(
      /Today's challengeEnds in \d+:\d\d:\d\d/,
    );
    expect(
      (screen.getByRole("button", { name: "Check my link" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("marks the next box to fill, one at a time, until there are enough players", async () => {
    const user = userEvent.setup();
    const { container } = render(<Play pack={pack} puzzle={puzzle} now={now} />);
    const marked = () =>
      [...container.querySelectorAll(".next")].map((b) =>
        b.closest("button")!.getAttribute("aria-label"),
      );
    expect(marked()).toEqual(["Player 1: search a player"]);
    await pick(user, 1, "alpha ace", "Alpha Ace");
    expect(marked()).toEqual(["Player 2: search a player"]);
    await pick(user, 2, "mid man", "Mid Man");
    expect(marked()).toEqual([]);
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
    expect(screen.getByText(/Booked: last try/)).toBeTruthy();
    // Alpha Ace and Mid Two are each joined to an end, so both stay; the one
    // broken link between them is marked, with no faces anywhere
    expect(passes()).toContain("Never teammates");
    expect(document.querySelector(".face")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    const red = screen.getByRole("alertdialog", { name: "Red card" });
    expect(red.textContent).toContain("One way to link them");
    await user.click(screen.getByRole("button", { name: "See result" }));
    expect(screen.getByText("Sent off.")).toBeTruthy();
    expect(passes()).toContain("Barcelona · 2022-23");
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
    // the emptied place is the orange one
    expect(document.querySelector(".next")!.closest("button")!.getAttribute("aria-label")).toBe(
      "Player 2: search a player",
    );
    expect(screen.getByText("Alpha Ace")).toBeTruthy();
    expect(screen.getByText("Carl Close")).toBeTruthy();
    expect(passes()).toContain("Dortmund · 2019-20");
  });

  it("gives the hint once", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await user.click(screen.getByRole("button", { name: "Get hint" }));
    await user.click(screen.getByRole("button", { name: "Use hint" }));
    // The hint is a pop-up, saying other players can work too.
    const pop = screen.getByRole("alertdialog", { name: "Hint" });
    expect(pop.textContent).toContain("Player 1 could be");
    expect(pop.textContent).toContain(
      "A midfielder who played with Start Striker at Dortmund, 2019-20.",
    );
    expect(pop.textContent).not.toContain("Alpha Ace");
    expect(pop.textContent).toContain("This is just one option.");
    await user.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    // It can be read again, at no extra cost.
    await user.click(screen.getByRole("button", { name: "See hint again" }));
    expect(screen.getByRole("alertdialog").textContent).toBe(pop.textContent);
    await user.keyboard("{Escape}");
    await pick(user, 1, "alpha ace", "Alpha Ace");
    await pick(user, 2, "mid man", "Mid Man");
    await pick(user, 3, "carl close", "Carl Close");
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    expect(screen.getByRole("img", { name: "2 of 3 stars" })).toBeTruthy();
  });

  it("follows the picks, and opens the 3rd place when the hint needs it", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await pick(user, 1, "alpha ace", "Alpha Ace");
    await pick(user, 2, "mid man", "Mid Man");
    await user.click(screen.getByRole("button", { name: "Get hint" }));
    await user.click(screen.getByRole("button", { name: "Use hint" }));
    const pop = screen.getByRole("alertdialog", { name: "Hint" });
    expect(pop.textContent).toContain("Player 3 could be");
    expect(pop.textContent).toContain("played with Mid Man at Barcelona, 2022-23.");
    await user.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.getByRole("button", { name: "Player 3: search a player" })).toBeTruthy();
  });

  it("keeps the hint and the star when the chain already works", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await pick(user, 1, "alpha ace", "Alpha Ace");
    await pick(user, 2, "mid man", "Mid Man");
    await pick(user, 3, "carl close", "Carl Close");
    await user.click(screen.getByRole("button", { name: "Get hint" }));
    // Asked first here too, or the question itself would tell a right chain from a wrong one.
    expect(screen.queryByText("No hint needed")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Use hint" }));
    expect(screen.getByRole("alertdialog", { name: "Hint" }).textContent).toContain(
      "No hint needed",
    );
    await user.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.getByRole("button", { name: "Get hint" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    expect(screen.getByRole("img", { name: "3 of 3 stars" })).toBeTruthy();
  });

  it("asks before using the hint, so a stray tap costs nothing", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await user.click(screen.getByRole("button", { name: "Get hint" }));
    expect(screen.getByRole("alertdialog", { name: "Use your hint?" }).textContent).toContain(
      "lose 1 star from your final rating",
    );
    await user.click(screen.getByRole("button", { name: "Keep playing" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Get hint" }).textContent).toBe("Hint1 left");
    await pick(user, 1, "alpha ace", "Alpha Ace");
    await pick(user, 2, "mid man", "Mid Man");
    await pick(user, 3, "carl close", "Carl Close");
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    expect(screen.getByRole("img", { name: "3 of 3 stars" })).toBeTruthy();
    expect(screen.queryByText(/hint used/)).toBeNull();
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

  it("refuses a player already in the chain, and can remove a player", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await pick(user, 1, "alpha ace", "Alpha Ace");
    await pick(user, 2, "alpha ace", "Alpha Ace");
    expect(screen.getByRole("alert").textContent).toContain("already in your chain");
    await user.click(screen.getByRole("button", { name: "Player 1: Alpha Ace. Change" }));
    await user.click(screen.getByRole("button", { name: "Remove Alpha Ace" }));
    expect(screen.getAllByText("Search a player")).toHaveLength(2);
  });

  it("adds and removes the 3rd place, with its player", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await pick(user, 3, "carl close", "Carl Close");
    expect(screen.getByText("Carl Close")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Remove 3rd player" }));
    expect(screen.queryByText("Carl Close")).toBeNull();
    expect(screen.getAllByText("Search a player")).toHaveLength(2);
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
    await user.click(screen.getByRole("button", { name: "Use hint" }));
    await pick(user, 1, "mid man", "Mid Man");
    await pick(user, 2, "alpha ace", "Alpha Ace");
    await pick(user, 3, "carl close", "Carl Close");
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    cleanup();
    render(<Play pack={pack} puzzle={puzzle} now={now} store={store} />);
    expect(screen.getByRole("button", { name: "See hint again" })).toBeTruthy();
    expect(screen.getByText(/last try before a red card/)).toBeTruthy();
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
    expect(passes()).toContain("Two · 2013-14 to 2014-15");
    expect(screen.queryByText("Search a player")).toBeNull();
  });

  it("a 3-player win gets no badge", async () => {
    const user = userEvent.setup();
    render(<Play pack={small} puzzle={pz} now={now} />);
    await pick(user, 1, "name a", "Name A");
    await pick(user, 2, "name b", "Name B");
    await pick(user, 3, "name c", "Name C");
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    expect(screen.getByText(/Solved on try 1 with 3 players/)).toBeTruthy();
    expect(screen.queryByText(/Shortest link/)).toBeNull();
  });

  it("a 3-player win can open a 2-player link, which changes nothing else", async () => {
    const user = userEvent.setup();
    render(<Play pack={small} puzzle={pz} now={now} />);
    await pick(user, 1, "name a", "Name A");
    await pick(user, 2, "name b", "Name B");
    await pick(user, 3, "name c", "Name C");
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    const share = screen.getByLabelText("Share preview").textContent;
    expect(screen.queryByText("Name P")).toBeNull(); // hidden until asked for
    await user.click(screen.getByRole("button", { name: "See a 2-player link" }));
    const sheet = within(screen.getByRole("dialog", { name: "A 2-player link" }));
    expect(sheet.getByText("Name P")).toBeTruthy();
    expect(sheet.getByText("Name Q")).toBeTruthy();
    expect(sheet.getByText("Two")).toBeTruthy();
    await user.click(sheet.getByRole("button", { name: "Close" }));
    expect(screen.queryByText("Name P")).toBeNull();
    expect(screen.getByText("Name A")).toBeTruthy();
    expect(screen.getByRole("img", { name: "3 of 3 stars" })).toBeTruthy();
    expect(screen.getByLabelText("Share preview").textContent).toBe(share);
  });

  it("a 2-player win and a loss don't offer it", async () => {
    const user = userEvent.setup();
    render(<Play pack={small} puzzle={pz} now={now} />);
    await pick(user, 1, "name p", "Name P");
    await pick(user, 2, "name q", "Name Q");
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    expect(screen.queryByRole("button", { name: /See a .*link/ })).toBeNull();
    cleanup();
    render(<Play pack={small} puzzle={pz} now={now} />);
    await user.click(screen.getByRole("button", { name: "Give up" }));
    const pop = within(screen.getByRole("alertdialog", { name: "Give up?" }));
    await user.click(pop.getByRole("button", { name: "Give up" }));
    expect(screen.queryByRole("button", { name: /See a .*link/ })).toBeNull();
    expect(screen.getByText("Name P")).toBeTruthy(); // the answer is already on the pitch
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

  it("says how to play in one line on the first visit only, with the full rules behind ?", async () => {
    const store = memory();
    const user = userEvent.setup();
    renderPlay(<Play animate={false} pack={pack} puzzle={puzzle} now={now} store={store} />);
    expect(screen.getByText(/New here\?/).textContent).toBe(
      "New here? Link them with 2 or 3 club teammates.",
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: "How to play" }));
    const help = screen.getByRole("dialog", { name: "How to play" });
    expect(help.textContent).toContain("National teams and friendlies don't count");
    expect(help.textContent).toContain("Super cups and the Club World Cup count");
    // Play in the rules goes straight to the pitch.
    await user.click(within(help).getByRole("button", { name: "Play" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("region", { name: "Pitch" })).toBeTruthy();
    cleanup();
    renderPlay(<Play animate={false} pack={pack} puzzle={puzzle} now={now} store={store} />);
    expect(screen.queryByText(/New here\?/)).toBeNull();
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
    await user.click(screen.getByRole("button", { name: "Back" }));
    await user.click(await screen.findByRole("button", { name: "Stats" }));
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
    renderPlay(<Play animate={false} pack={pack} puzzle={puzzle} now={now} dataVersion={3} />);
    const report = screen.getAllByRole("link", { name: "Report a problem" })[0]!;
    const href = report.getAttribute("href")!;
    expect(href.startsWith("mailto:hello@fiveasidelink.com?")).toBe(true);
    expect(decodeURIComponent(href)).toContain(`Puzzle: ${puzzle.date}`);
    expect(decodeURIComponent(href)).toContain("Data: pack 3");
    expect(screen.getByRole("link", { name: "Privacy" }).getAttribute("href")).toBe(
      "./privacy.html",
    );
    await user.click(screen.getByRole("button", { name: "About" }));
    expect(screen.getByRole("heading", { name: "About" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "hello@fiveasidelink.com" })).toBeTruthy();
    // its own page: the front page is gone until "Back"
    expect(screen.queryByRole("button", { name: "Play" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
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
    renderPlay(
      <Play
        animate={false}
        pack={pack}
        puzzle={p5}
        now={now}
        store={store(JSON.stringify({ [n - 2]: 3, [n - 1]: 2 }))}
      />,
    );
    const badge = screen.getByRole("button", { name: "2 day streak. Open stats" });
    expect(badge.textContent).toContain("2");
    cleanup();
    renderPlay(
      <Play
        animate={false}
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

describe("What's new", () => {
  const memory = (entries: [string, string][]) => {
    const m = new Map(entries);
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    };
  };
  const popup = () => screen.queryByRole("alertdialog", { name: "What's new" });
  const latest = unseenNews(null)!;

  it("tells a returning player the big news once", async () => {
    const user = userEvent.setup();
    const store = memory([["fsl:help-seen", "1"]]);
    renderPlay(<Play animate={false} pack={pack} puzzle={puzzle} now={now} store={store} />);
    expect(popup()!.textContent).toContain(latest.popup!.title);
    await user.click(screen.getByRole("button", { name: "Got it" }));
    expect(popup()).toBeNull();
    cleanup();
    renderPlay(<Play animate={false} pack={pack} puzzle={puzzle} now={now} store={store} />);
    expect(popup()).toBeNull();
  });

  it("doesn't bother a new player, then or on the next visit", async () => {
    const user = userEvent.setup();
    const store = memory([]);
    renderPlay(<Play animate={false} pack={pack} puzzle={puzzle} now={now} store={store} />);
    expect(popup()).toBeNull();
    await user.click(screen.getByRole("button", { name: "Play" }));
    cleanup();
    renderPlay(<Play animate={false} pack={pack} puzzle={puzzle} now={now} store={store} />);
    expect(popup()).toBeNull();
  });

  it("shows it to anyone with ?news=on, for testing", () => {
    window.history.replaceState({}, "", "?news=on");
    renderPlay(<Play animate={false} pack={pack} puzzle={puzzle} now={now} store={memory([])} />);
    expect(popup()).toBeTruthy();
    window.history.replaceState({}, "", "/");
  });

  it("opens the full list from the pop-up, and goes back to the front page", async () => {
    const user = userEvent.setup();
    const store = memory([["fsl:help-seen", "1"]]);
    renderPlay(<Play animate={false} pack={pack} puzzle={puzzle} now={now} store={store} />);
    await user.click(screen.getByRole("button", { name: "See all changes" }));
    expect(screen.getByRole("heading", { name: "Release log" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
    expect(popup()).toBeNull();
  });

  it("opens from About, and goes back to About", async () => {
    const user = userEvent.setup();
    renderPlay(<Play animate={false} pack={pack} puzzle={puzzle} now={now} />);
    await user.click(screen.getByRole("button", { name: "About" }));
    await user.click(screen.getByRole("button", { name: "Release log" }));
    expect(screen.getAllByRole("heading", { name: /^Version / })).toHaveLength(RELEASES.length);
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("heading", { name: "About" })).toBeTruthy();
  });
});

describe("Front page", () => {
  const memory = () => {
    const m = new Map<string, string>([["fsl:help-seen", "1"]]);
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    };
  };
  const card = () => screen.getByRole("region", { name: "Today's challenge" }).textContent;

  it("shows today's match-up and a countdown, and opens the pitch", async () => {
    const user = userEvent.setup();
    renderPlay(<Play animate={false} pack={pack} puzzle={puzzle} now={now} />);
    expect(card()).toMatch(/Today's challengeEnds in \d+:\d\d:\d\d/);
    expect(card()).toContain("Start Striker");
    expect(card()).toContain("End Forward");
    expect(screen.queryByText("Search a player")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Play" }));
    expect(screen.getAllByText("Search a player")).toHaveLength(2);
  });

  it("links to the App Store on the website, but not inside the app", async () => {
    const link = () => screen.queryByRole("link", { name: /Get the iPhone app/ });
    const user = userEvent.setup();
    for (const app of [false, true]) {
      renderPlay(<Play animate={false} pack={pack} puzzle={puzzle} now={now} app={app} />);
      expect(link() !== null).toBe(!app);
      await user.click(screen.getByRole("button", { name: "About" }));
      expect(link() !== null).toBe(!app);
      cleanup();
    }
  });

  it("keeps the game when you go back, and says Continue", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await pick(user, 1, "alpha ace", "Alpha Ace");
    await user.click(screen.getByRole("button", { name: "Back" }));
    await user.click(await screen.findByRole("button", { name: "Continue" }));
    expect(screen.getByText("Alpha Ace")).toBeTruthy();
  });

  it("shows the stars once won, and leads to the result", async () => {
    const user = userEvent.setup();
    const store = memory();
    render(<Play pack={pack} puzzle={puzzle} now={now} store={store} />);
    await pick(user, 1, "alpha ace", "Alpha Ace");
    await pick(user, 2, "mid man", "Mid Man");
    await pick(user, 3, "carl close", "Carl Close");
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    cleanup();
    renderPlay(<Play animate={false} pack={pack} puzzle={puzzle} now={now} store={store} />);
    expect(card()).toContain("Next in");
    expect(screen.getByRole("img", { name: "3 of 3 stars" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "See result" }));
    expect(screen.getByText("You linked them.")).toBeTruthy();
  });

  const special = {
    competition: "Cup",
    start: { club: "Dortmund", color: "#111111", text: "#ffffff" },
    end: { club: "Barcelona", color: "#eeeeee", text: "#111111" },
  };
  const day = { ...puzzle, special };

  it("shows the match and the clubs on the day of a big game, and in the shared text", async () => {
    const user = userEvent.setup();
    renderPlay(<Play animate={false} pack={pack} puzzle={day} now={now} />);
    expect(screen.getByRole("heading", { name: "Dortmund vs Barcelona" })).toBeTruthy();
    expect(card()).toContain("Big game day");
    expect(card()).toContain("Start · Dortmund");
    expect(card()).toContain("End · Barcelona");
    await user.click(screen.getByRole("button", { name: "Play" }));
    const pitch = screen.getByRole("region", { name: "Pitch" }).textContent;
    expect(pitch).toContain("Dortmund");
    expect(pitch).toContain("Barcelona");
    await pick(user, 1, "alpha ace", "Alpha Ace");
    await pick(user, 2, "mid man", "Mid Man");
    await pick(user, 3, "carl close", "Carl Close");
    await user.click(screen.getByRole("button", { name: "Check my link" }));
    expect(screen.getByLabelText("Share preview").textContent).toMatch(
      /^Five-a-Side Link · Jan 1\nBig game: Dortmund vs Barcelona\n⭐⭐⭐/,
    );
  });

  it("opens with a pop-up on the day of a big game, once, and never on a normal day", async () => {
    const user = userEvent.setup();
    const pop = () => screen.queryByRole("alertdialog");
    const store = memory();
    renderPlay(<Play animate={false} pack={pack} puzzle={day} now={now} store={store} />);
    // one pop-up only: the news waits for the next visit
    expect(pop()!.textContent).toContain("Dortmund play Barcelona today");
    await user.click(screen.getByRole("button", { name: "Let's play" }));
    expect(screen.getByRole("region", { name: "Pitch" })).toBeTruthy();
    cleanup();
    store.setItem("fsl:news-seen", unseenNews(null)!.version);
    renderPlay(<Play animate={false} pack={pack} puzzle={day} now={now} store={store} />);
    expect(pop()).toBeNull();
    cleanup();
    const other = memory();
    other.setItem("fsl:news-seen", unseenNews(null)!.version);
    renderPlay(<Play animate={false} pack={pack} puzzle={puzzle} now={now} store={other} />);
    expect(pop()).toBeNull();
  });

  it("says when you gave up", async () => {
    const user = userEvent.setup();
    const store = memory();
    render(<Play pack={pack} puzzle={puzzle} now={now} store={store} />);
    await user.click(screen.getByRole("button", { name: "Give up" }));
    await user.click(screen.getAllByRole("button", { name: "Give up" }).at(-1)!);
    cleanup();
    renderPlay(<Play animate={false} pack={pack} puzzle={puzzle} now={now} store={store} />);
    expect(card()).toContain("Gave up");
  });
});

describe("Referee's check and team photo", () => {
  // Frames come from here, 100 ms apart, so a 15-second show takes a moment.
  let clock = 0;
  let frames: FrameRequestCallback[] = [];
  beforeEach(() => {
    clock = 0;
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => frames.push(f));
  });
  afterEach(() => void vi.unstubAllGlobals());
  /** Runs the show until `done`, and returns how long it took. */
  const runUntil = async (done: () => boolean) => {
    const from = clock;
    while (!done()) {
      if (clock - from > 30_000) throw new Error("The show never ended");
      await act(async () => {
        clock += 100;
        for (const f of frames.splice(0)) f(clock);
      });
    }
    return clock - from;
  };
  const memory = () => {
    const data = new Map<string, string>();
    return {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
  };
  const numbers = { clubs: ["Dortmund"], players: { S: [0, 2019, 2019, 9] } };
  const fill = async (...names: [string, string, string]) => {
    const user = userEvent.setup();
    for (const [i, n] of names.entries()) await pick(user, i + 1, n.toLowerCase(), n);
    await user.click(screen.getByRole("button", { name: "Check my link" }));
  };
  const shirts = () => [...document.querySelectorAll(".spots .shirt")].map((s) => s.textContent);

  it("gives each link in turn, takes the photo, then shows the result", async () => {
    render(<Play pack={pack} puzzle={puzzle} now={now} numbers={numbers} />, true);
    await fill("Alpha Ace", "Mid Man", "Carl Close");
    expect(screen.queryByText("You linked them.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Hint" })).toBeNull();
    expect(shirts()[0]).toBe("STRIKER");
    await runUntil(() => document.querySelector(".verdict")!.textContent === "Dortmund2019-20");
    // the number is the one from that club and season; unknown ones stay off
    expect(shirts().slice(0, 2)).toEqual(["STRIKER9", "ACE"]);
    await runUntil(() => document.querySelector(".team-photo") !== null);
    expect(document.querySelector(".photo p")!.textContent).toBe("Linked");
    expect(document.querySelectorAll(".photo-stars svg")).toHaveLength(3);
    await runUntil(() => document.querySelector(".team-photo") === null);
    expect(screen.getByText("You linked them.")).toBeTruthy();
    expect(passes()).toContain("Dortmund · 2019-20");
  });

  it("stops at the broken link, and keeps the photo for the end of the game", async () => {
    render(<Play pack={pack} puzzle={puzzle} now={now} />, true);
    await fill("Alpha Ace", "Mid Two", "Carl Two");
    await runUntil(() => screen.queryByRole("alertdialog", { name: "Yellow card" }) !== null);
    expect(document.querySelector(".team-photo")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    fireEvent.click(screen.getByRole("button", { name: "Check my link" }));
    await runUntil(() => document.querySelector(".team-photo") !== null);
    // torn in two
    expect([...document.querySelectorAll(".photo p")].map((p) => p.textContent)).toEqual([
      "Not linked",
      "Not linked",
    ]);
    await runUntil(() => screen.queryByRole("alertdialog", { name: "Red card" }) !== null);
  });

  it("leaves gaps in the photo after giving up", async () => {
    render(<Play pack={pack} puzzle={puzzle} now={now} />, true);
    fireEvent.click(screen.getByRole("button", { name: "Give up" }));
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Give up" }),
    );
    expect(document.querySelector(".photo p")!.textContent).toBe("Two players short");
    expect(document.querySelectorAll(".photo .shirt")).toHaveLength(2);
    await runUntil(() => document.querySelector(".team-photo") === null);
    expect(screen.getByText("Gave up")).toBeTruthy();
  });

  it("skips on a tap, but not on a quick double tap", async () => {
    render(<Play pack={pack} puzzle={puzzle} now={now} />, true);
    await fill("Alpha Ace", "Mid Man", "Carl Close");
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(screen.queryByText("You linked them.")).toBeNull();
    const later = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 1000);
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    later.mockRestore();
    expect(screen.getByText("You linked them.")).toBeTruthy();
  });

  it("saves the answer before it plays, so closing the app is no free look", async () => {
    const store = memory();
    render(<Play pack={pack} puzzle={puzzle} now={now} store={store} />, true);
    await fill("Alpha Ace", "Mid Two", "Carl Two");
    cleanup();
    render(<Play pack={pack} puzzle={puzzle} now={now} store={store} />);
    expect(screen.getByText(/Booked: last try/)).toBeTruthy();
  });
});
