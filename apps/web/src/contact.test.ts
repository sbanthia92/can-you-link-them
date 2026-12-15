import { describe, expect, it } from "vitest";
import { CONTACT_EMAIL, contactLink, reportLink } from "./contact";

describe("reportLink", () => {
  it("fills in the puzzle, chain and device", () => {
    const url = reportLink({
      puzzle: "2026-12-15",
      chain: ["Paul Scholes", "Wayne Rooney", "Fernando Muslera"],
      device: "TestPhone",
      dataVersion: 3,
    });
    expect(url.startsWith(`mailto:${CONTACT_EMAIL}?`)).toBe(true);
    const q = new URLSearchParams(url.split("?")[1]);
    expect(q.get("subject")).toBe("Problem report: puzzle 2026-12-15");
    const body = q.get("body")!;
    expect(body).toContain("Puzzle: 2026-12-15");
    expect(body).toContain("Chain: Paul Scholes > Wayne Rooney > Fernando Muslera");
    expect(body).toContain("Data: pack 3");
    expect(body).toContain("Device: TestPhone");
  });
  it("says when the chain is empty and skips a missing data version", () => {
    const body = new URLSearchParams(
      reportLink({ puzzle: "2026-12-14", chain: [], device: "X" }).split("?")[1],
    ).get("body")!;
    expect(body).toContain("Chain: (empty)");
    expect(body).not.toContain("Data:");
  });
});

describe("contactLink", () => {
  it("is a mailto link to the contact address", () => {
    expect(contactLink()).toContain(`mailto:${CONTACT_EMAIL}`);
  });
});
