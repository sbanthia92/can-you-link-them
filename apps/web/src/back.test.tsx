// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { goBack } from "./back";
import { pack, puzzle } from "./fixture.test-util";
import { Play } from "./Play";

afterEach(cleanup);
const back = () => {
  let done = false;
  act(() => {
    done = goBack(document);
  });
  return done;
};
const open = () =>
  render(<Play pack={pack} puzzle={puzzle} now={() => new Date(2027, 0, 1, 12)} />);
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

describe("Android's back button", () => {
  it("leaves the app from the front page", () => {
    open();
    expect(back()).toBe(false);
  });

  it("closes a sheet, then leaves", () => {
    open();
    click("Stats");
    expect(screen.getByRole("dialog", { name: "Stats" })).toBeTruthy();
    expect(back()).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(back()).toBe(false);
  });

  it("closes the big game pop-up, then leaves, and the pop-up stays away", () => {
    const side = { color: "#111111", text: "#ffffff" };
    const special = {
      competition: "Cup",
      start: { club: "Dortmund", ...side },
      end: { club: "Barcelona", ...side },
    };
    localStorage.clear();
    const day = () =>
      render(
        <Play
          pack={pack}
          puzzle={{ ...puzzle, special } as typeof puzzle}
          now={() => new Date(2027, 0, 1, 12)}
          store={localStorage}
        />,
      );
    day();
    expect(screen.getByRole("alertdialog", { name: "Big game day" })).toBeTruthy();
    expect(back()).toBe(true);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(back()).toBe(false);
    cleanup();
    day();
    expect(screen.queryByRole("alertdialog", { name: "Big game day" })).toBeNull();
  });

  it("goes from the release log to About to the front page", () => {
    open();
    click("About");
    click("Release log");
    expect(back()).toBe(true);
    expect(screen.getByRole("heading", { name: "About" })).toBeTruthy();
    expect(back()).toBe(true);
    expect(back()).toBe(false);
  });

  it("closes the hint question without using the hint, then search, then the pitch", async () => {
    open();
    click("Play");
    click("Get hint");
    expect(back()).toBe(true);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Get hint" })).toBeTruthy();
    click(/^Player 1: search a player/);
    expect(back()).toBe(true);
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(back()).toBe(true);
    await waitFor(() => expect(screen.getByRole("button", { name: "Play" })).toBeTruthy());
  });

  it("closes a yellow card", async () => {
    const user = userEvent.setup();
    open();
    click("Play");
    for (const [slot, name] of ["Alpha Ace", "Mid Two"].entries()) {
      click(new RegExp(`^Player ${slot + 1}: search a player`));
      await user.type(screen.getByRole("combobox"), name);
      await user.click(screen.getByRole("option", { name: new RegExp(name) }));
    }
    click("Check my link");
    expect(screen.getByRole("alertdialog", { name: "Yellow card" })).toBeTruthy();
    expect(back()).toBe(true);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByText(/Booked: last try/)).toBeTruthy();
  });
});
