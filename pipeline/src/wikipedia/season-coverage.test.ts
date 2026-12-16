import { describe, expect, it } from "vitest";
import { squadTable } from "./season-coverage";

describe("squadTable", () => {
  it("counts players in an appearances section", () => {
    const rows = Array.from({ length: 16 }, (_, i) => `|[[Player Number${i}]]||Apps 3`).join("\n");
    const text = `== Squad statistics ==\n{| class=wikitable\n! Name !! Apps\n${rows}\n|}\n== Transfers ==\n[[Other Person]]`;
    expect(squadTable(text)).toBe(16);
  });
  it("ignores pages without such a section", () => {
    expect(squadTable("== History ==\n[[Some Person]] apps")).toBe(0);
  });
});
