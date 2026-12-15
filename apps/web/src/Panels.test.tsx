// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { ReminderSwitch } from "./Panels";

afterEach(cleanup);

const memory = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
};

describe("ReminderSwitch", () => {
  it("turns the reminder on and remembers it", async () => {
    const store = memory();
    render(<ReminderSwitch store={store} schedule={async (on) => on} />);
    await userEvent.click(screen.getByRole("checkbox"));
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(true);
    expect(store.getItem("fsl:reminder")).toBe("1");
  });
  it("explains when notifications are not allowed", async () => {
    const store = memory();
    render(<ReminderSwitch store={store} schedule={async () => false} />);
    await userEvent.click(screen.getByRole("checkbox"));
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText(/Allow notifications/)).toBeTruthy();
  });
  it("skips today when today's puzzle is done, and says it won't spam", async () => {
    const calls: boolean[] = [];
    render(
      <ReminderSwitch
        store={memory()}
        playedToday
        schedule={async (on, played) => (calls.push(played), on)}
      />,
    );
    expect(screen.getByText(/No spam/)).toBeTruthy();
    await userEvent.click(screen.getByRole("checkbox"));
    expect(calls).toEqual([true]);
  });
});
