import { describe, expect, it } from "vitest";
import { LOCAL, matchPage, pickSearchTitle } from "./local";

describe("matchPage", () => {
  const fr = LOCAL.fr!;
  const titles = [
    "Saison 2005-2006 du Paris Saint-Germain",
    "Saison 2005-2006 du Paris Saint-Germain (féminines)",
    "Saison 2005-2006 de l'AS Saint-Étienne",
    "Saison 2005-2006 du Toulouse Football Club",
    "Saison 2005-2006 du Football Club de Grenoble rugby",
    "Saison 2005-2006 du Grenoble Foot 38",
  ];
  const p = fr.prefix(2005);
  it("finds the club's page by a word that names it", () => {
    expect(matchPage("AS Saint-Étienne", titles, p, fr.generic)).toBe(
      "Saison 2005-2006 de l'AS Saint-Étienne",
    );
    expect(matchPage("Toulouse FC", titles, p, fr.generic)).toBe(
      "Saison 2005-2006 du Toulouse Football Club",
    );
    expect(matchPage("Grenoble Foot 38", titles, p, fr.generic)).toBe(
      "Saison 2005-2006 du Grenoble Foot 38",
    );
  });
  it("finds nothing for a club without a page, and skips women's and rugby teams", () => {
    expect(matchPage("Lille OSC", titles, p, fr.generic)).toBeNull();
    expect(matchPage("Paris Saint-Germain F.C.", titles.slice(1, 2), p, fr.generic)).toBeNull();
  });
});

describe("matchPage (Italian search results)", () => {
  const it_ = LOCAL.it!;
  const p = " 2005-2006|";
  const wrap = (ts: string[]) => ts.map((t) => `${p}${t}`);
  it("does not take another club that shares only a common word", () => {
    expect(
      matchPage("AS Saint-Étienne", wrap(["Paris Saint-Germain Football Club"]), p, it_.generic),
    ).toBeNull();
    expect(
      matchPage("Real Sociedad", wrap(["Real Madrid Club de Fútbol"]), p, it_.generic),
    ).toBeNull();
  });
  it("skips other sports", () => {
    expect(matchPage("FC Nantes", wrap(["Rari Nantes Savona"]), p, it_.generic)).toBeNull();
    expect(matchPage("Málaga CF", wrap(["Club Baloncesto Málaga"]), p, it_.generic)).toBeNull();
  });
  it("still finds the right club", () => {
    expect(
      matchPage(
        "Real Zaragoza",
        wrap(["Real Madrid Club de Fútbol", "Real Zaragoza"]),
        p,
        it_.generic,
      ),
    ).toBe(`${p}Real Zaragoza`);
  });
});

describe("pickSearchTitle (Catalan)", () => {
  const ca = LOCAL.ca!;
  const titles = [
    "Temporada 2005-2006 del RCD Espanyol",
    "Primera divisió espanyola de futbol 2005-2006",
    "Temporada 2006-2007 del Nàstic",
    "Reial Mallorca Plantilla 2006-2007",
    "Temporada 2006-2007 del FC Barcelona",
  ];
  it("finds the club's page for that season only", () => {
    expect(pickSearchTitle("RCD Espanyol", titles, "2005-2006", ca)).toBe(titles[0]);
    expect(pickSearchTitle("RCD Mallorca", titles, "2006-2007", ca)).toBe(titles[3]);
    expect(pickSearchTitle("RCD Mallorca", titles, "2005-2006", ca)).toBeNull();
  });
  it("uses aliases (Nàstic)", () => {
    expect(pickSearchTitle("Gimnàstic de Tarragona", titles, "2006-2007", ca)).toBe(titles[2]);
  });
  it("never takes a league page or another club", () => {
    expect(pickSearchTitle("Real Sociedad", titles, "2005-2006", ca)).toBeNull();
  });
});
