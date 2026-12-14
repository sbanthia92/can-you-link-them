// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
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
  await user.click(screen.getByRole("button", { name: `Player ${slot} · tap to choose` }));
  await user.type(screen.getByRole("combobox"), query);
  await user.click(screen.getByRole("option", { name: new RegExp(name) }));
}

describe("Play", () => {
  it("shows start, end, 3 empty slots, and what is left", () => {
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    expect(screen.getByText("Start Striker")).toBeTruthy();
    expect(screen.getByText("End Forward")).toBeTruthy();
    expect(screen.getAllByText(/tap to choose/)).toHaveLength(3);
    expect(screen.getByText("Hint: 1 left")).toBeTruthy();
    expect(screen.getByText("Lifeline: 1 left")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Submit" }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it("search shows position and nationality only", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await user.click(screen.getByRole("button", { name: "Player 1 · tap to choose" }));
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
    await user.click(screen.getByRole("button", { name: "Submit" }));
    expect(screen.getByText("Linked!")).toBeTruthy();
    expect(screen.getByRole("img", { name: "3 of 3 stars" })).toBeTruthy();
    expect(screen.getByLabelText("Share preview").textContent).toBe(
      "Five-a-Side Link #1 ⭐⭐⭐\n🟦🟦🟦🟦",
    );
    expect(screen.getByRole("button", { name: /Share result/ })).toBeTruthy();
  });

  it("uses the lifeline on a wrong submit, then loses and shows an answer", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await pick(user, 1, "alpha ace", "Alpha Ace");
    await pick(user, 2, "mid two", "Mid Two");
    await pick(user, 3, "carl two", "Carl Two");
    await user.click(screen.getByRole("button", { name: "Submit" }));
    expect(screen.getByText("Not quite. Lifeline used.")).toBeTruthy();
    expect(screen.getByText("Never teammates")).toBeTruthy();
    expect(screen.getByText("Lifeline used")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Submit again" }));
    expect(screen.getByText("So close")).toBeTruthy();
    expect(screen.getByText("Barcelona · 2022-23")).toBeTruthy();
  });

  it("gives the hint once", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await user.click(screen.getByRole("button", { name: /^Hint$/ }));
    expect(screen.getByRole("note").textContent).toContain("Dortmund in 2012-13");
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
    await user.click(screen.getAllByRole("button", { name: "Give up" })[0]!);
    expect(screen.getByText("Gave up")).toBeTruthy();
  });

  it("refuses a player already in the chain, and can clear and undo", async () => {
    const user = userEvent.setup();
    render(<Play pack={pack} puzzle={puzzle} now={now} />);
    await pick(user, 1, "alpha ace", "Alpha Ace");
    await pick(user, 2, "alpha ace", "Alpha Ace");
    expect(screen.getByRole("alert").textContent).toContain("already in your chain");
    await user.click(screen.getByRole("button", { name: "Clear player 1" }));
    expect(screen.getAllByText(/tap to choose/)).toHaveLength(3);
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
    await user.click(screen.getByRole("button", { name: /^Hint$/ }));
    await pick(user, 1, "mid man", "Mid Man");
    await pick(user, 2, "alpha ace", "Alpha Ace");
    await pick(user, 3, "carl close", "Carl Close");
    await user.click(screen.getByRole("button", { name: "Submit" }));
    cleanup();
    render(<Play pack={pack} puzzle={puzzle} now={now} store={store} />);
    expect(screen.getByRole("button", { name: /Hint used/ })).toBeTruthy();
    expect(screen.getByRole("note").textContent).toContain("Dortmund");
    expect(screen.getByText("Lifeline used")).toBeTruthy();
    expect(screen.getByText(/Not quite/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Submit again" })).toBeTruthy();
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
    await user.click(screen.getByRole("button", { name: "Submit" }));
    cleanup();
    render(<Play pack={pack} puzzle={puzzle} now={now} store={store} />);
    expect(screen.getByText("Linked!")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Submit" })).toBeNull();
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
    expect(help.textContent).toContain("National teams don't count");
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
    await user.click(screen.getByRole("button", { name: "Submit" }));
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
    await user.click(screen.getByRole("button", { name: "Player 1 · tap to choose" }));
    await user.type(screen.getByRole("combobox"), "alpha");
    await user.keyboard("{ArrowDown}{Enter}");
    expect(screen.getByText("Alpha Two")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Player 2 · tap to choose" }));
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
    expect(screen.getAllByText(/tap to choose/)).toHaveLength(3);
    expect(screen.getByRole("link", { name: "Prev day" }).getAttribute("href")).toBe(
      "?date=2026-12-31",
    );
    expect(screen.getByRole("link", { name: "Next day" }).getAttribute("href")).toBe(
      "?date=2027-01-02",
    );
  });
});
