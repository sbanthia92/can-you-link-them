import { describe, expect, it } from "vitest";
import { clubLink, isoBirth, matchPlayer, squadRows } from "./footballsquads";

const PAGE = `<table>
<tr><td><b>Number</b></td><td><b>Name</b></td><td>Pos</td><td>Height</td><td>Weight</td><td>Date of Birth</td><td>Birth Place</td><td>Previous Club</td></tr>
<tr><td> 1</td><td><i>Luis García</i></td><td><i>G</i></td><td>6'01</td><td>12 11</td><td><i>21-04-79</i></td><td>Toledo</td><td>Zaragoza</td></tr>
<tr><td> 2</td><td class=x>Cosmin Contra</td><td>ROU</td><td>D</td><td>1.80</td><td>74</td><td>15-12-75</td><td>Timişoara</td><td>Atlético Madrid</td></tr>
<tr><td> 3</td><td>Unknown Kid</td><td>F</td><td></td><td></td><td></td><td></td><td></td></tr>
<tr><td colspan=8><h4><b>Players no longer at this club</b></h4></td></tr>
<tr><td> 9</td><td>Djibril Cissé</td><td>FRA</td><td>F</td><td>1.82</td><td>78</td><td>12-08-81</td><td>Arles</td><td>Sunderland (On Loan)</td></tr>
</table>`;

describe("squadRows", () => {
  it("reads name and birth date, with or without a nationality column", () => {
    expect(squadRows(PAGE)).toEqual([
      { name: "Luis García", born: "21-04-79" },
      { name: "Cosmin Contra", born: "15-12-75" },
      { name: "Unknown Kid", born: null },
    ]);
  });
  it("leaves out players no longer at the club (e.g. out on loan all season)", () => {
    expect(squadRows(PAGE).map((r) => r.name)).not.toContain("Djibril Cissé");
  });
});

describe("matchPlayer", () => {
  const byBirth = new Map([
    [
      "1979-04-21",
      [
        { id: "Q1", name: "Luis García Conde" },
        { id: "Q2", name: "Pavel Nedvěd" },
      ],
    ],
    [
      "1975-12-15",
      [
        { id: "Q3", name: "Cosmin Contra" },
        { id: "Q4", name: "Cosmin Other" },
      ],
    ],
  ]);
  it("needs the exact birth date and a shared name word", () => {
    expect(matchPlayer("Luis García", "21-04-79", byBirth)).toBe("Q1");
    expect(matchPlayer("Luis García", "22-04-79", byBirth)).toBeNull();
    expect(matchPlayer("Poli", "21-04-79", byBirth)).toBeNull();
    expect(matchPlayer("Luis García", null, byBirth)).toBeNull();
  });
  it("gives no answer when two players fit", () => {
    expect(matchPlayer("Cosmin", "15-12-75", byBirth)).toBeNull();
  });
  it("reads two-digit years", () => {
    expect(isoBirth("01-05-88")).toBe("1988-05-01");
    expect(isoBirth("17-07-04")).toBe("2004-07-17");
  });
});

describe("clubLink", () => {
  const links: [string, string][] = [
    ["laliga/racing.htm", "Racing Santander"],
    ["laliga/rmadrid.htm", "Real Madrid"],
    ["laliga/sociedad.htm", "Real Sociedad"],
    ["laliga/vallad.htm", "Valladolid"],
  ];
  it("matches on a word that names the club, not 'Real'", () => {
    expect(clubLink("Real Sociedad", links)).toBe("laliga/sociedad.htm");
    expect(clubLink("Real Valladolid", links)).toBe("laliga/vallad.htm");
    expect(clubLink("Racing de Santander", links)).toBe("laliga/racing.htm");
    expect(clubLink("Getafe CF", links)).toBeNull();
    const fr: [string, string][] = [
      ["ligue1/lehavre.htm", "Le Havre"],
      ["ligue1/lemans.htm", "Le Mans"],
    ];
    expect(clubLink("Le Mans FC", fr)).toBe("ligue1/lemans.htm");
  });
});
