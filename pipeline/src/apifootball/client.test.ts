import { describe, expect, it } from "vitest";
import { errorText } from "./client";

describe("errorText", () => {
  it("reads both error shapes", () => {
    expect(errorText([])).toBe("");
    expect(errorText({})).toBe("");
    expect(errorText({ rateLimit: "Too many requests" })).toBe("Too many requests");
    expect(errorText(["bad"])).toBe("bad");
  });
});
