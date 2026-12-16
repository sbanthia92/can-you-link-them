import { describe, expect, it } from "vitest";
import { squadInfo, squadTable } from "./season-coverage";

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

describe("squadInfo", () => {
  it("counts a squad list made with Fs player and sortname, without appearances", () => {
    const fs = Array.from(
      { length: 12 },
      (_, i) => `{{Fs player|no=${i}|nat=ESP|pos=DF|name=[[Player ${i}]]}}`,
    ).join("\n");
    const sn = Array.from({ length: 6 }, (_, i) => `|-\n|{{sortname|First${i}|Last${i}}}`).join(
      "\n",
    );
    const info = squadInfo(
      `== First-team squad ==\n{{Fs start}}\n${fs}\n${sn}\n{{Fs end}}\n== Transfers ==\n[[Someone Else]]`,
    );
    expect(info.players).toBe(18);
    expect(info.apps).toBe(false);
  });
  it("sees appearances, single-name players, and skips clubs and positions", () => {
    const rows = Array.from(
      { length: 15 },
      (_, i) => `|[[Player${i}]]||[[Midfielder]]||[[Arsenal F.C.]]||3`,
    ).join("\n");
    const info = squadInfo(
      `== Squad statistics ==\n{| class=wikitable\n! Name !! Apps !! Goals\n${rows}\n|}`,
    );
    expect(info.players).toBe(15);
    expect(info.apps).toBe(true);
  });
  it("ignores transfer and youth sections", () => {
    const rows = Array.from({ length: 20 }, (_, i) => `[[Player ${i}]]`).join("\n");
    expect(squadInfo(`== Transfers in ==\n${rows}\n== Youth squad ==\n${rows}`).players).toBe(0);
  });

  it("counts a stats table in a subsection of Player statistics, not of Match results", () => {
    const rows = Array.from({ length: 16 }, (_, i) => `|[[Player ${i}]]||3`).join("\n");
    const text = `== Match results ==\n=== Premier League ===\n[[A B]] [[C D]]\n== Player statistics ==\n=== Premier League ===\n{| class=wikitable\n! Name !! Apps\n${rows}\n|}\n== References ==`;
    const info = squadInfo(text);
    expect(info.players).toBe(16);
    expect(info.apps).toBe(true);
  });

  it("reads appearances from Efs and Extended football squad templates", () => {
    const efs = Array.from(
      { length: 16 },
      (_, i) => `{{Efs player|no=${i}|name=[[Player ${i}]]|pos=MF|nat=FRA |9+6|1|2|0}}`,
    ).join("\n");
    expect(
      squadInfo(`==Squad statistics==\n{{Efs start|Premier League|FA Cup}}\n${efs}\n{{Efs end}}`)
        .apps,
    ).toBe(true);
    const ext = efs.replace(/Efs player/g, "Extended football squad player");
    expect(squadInfo(`==Squad==\n${ext}`).apps).toBe(true);
  });
});
