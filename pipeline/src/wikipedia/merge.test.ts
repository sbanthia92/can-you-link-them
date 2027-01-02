import { describe, expect, it } from "vitest";
import { seasonLinks } from "../apifootball/season";
import { squadsFrom } from "../apifootball/publish";
import { addWikiSeasons, clubOfKey, fullPage, loadMoreLeagues, wikiNationality } from "./merge";
import type { WikiSquadsFile } from "./squads";
import { clubLabel } from "./squads";

const ids = (n: number, from = 0) => Array.from({ length: n }, (_, i) => `Q${from + i}`);
const file: WikiSquadsFile = {
  meta: { built: "2026-12-17", rule: "r", source: "s" },
  squads: [
    {
      league: "Premier League",
      season: 2005,
      wikiClub: "Liverpool F.C.",
      page: "p",
      players: ids(15),
      unmatched: 0,
    },
    {
      league: "Premier League",
      season: 2005,
      wikiClub: "Fulham F.C.",
      page: "p",
      players: ids(3, 100),
      unmatched: 0,
    },
    {
      league: "Premier League",
      season: 2006,
      wikiClub: "Portsmouth F.C.",
      page: "p",
      players: ids(15, 14),
      unmatched: 0,
    },
  ],
};

describe("addWikiSeasons", () => {
  it("adds usable club seasons under the game's club names and skips short lists", () => {
    const seasons = new Map<string, Set<string>>([["Q0", new Set(["40|2012"])]]);
    expect(addWikiSeasons(seasons, file, ["Liverpool"])).toBe(2);
    expect([...seasons.get("Q0")!]).toEqual(["40|2012", "w:Liverpool|2005"]);
    expect([...seasons.get("Q14")!]).toEqual(["w:Liverpool|2005", "w:Portsmouth|2006"]);
    expect(seasons.has("Q100")).toBe(false);
  });
  it("does nothing without a file", () => {
    const seasons = new Map<string, Set<string>>();
    expect(addWikiSeasons(seasons, null, [])).toBe(0);
    expect(seasons.size).toBe(0);
  });
  it("links pre-2010 squad mates and names the club in squads and links", () => {
    const seasons = new Map<string, Set<string>>([
      ["Q0", new Set(["40|2012"])],
      ["Q50", new Set(["40|2012"])],
    ]);
    addWikiSeasons(seasons, file, ["Liverpool"]);
    const teamName = new Map([[40, "Liverpool"]]);
    const links = seasonLinks(seasons);
    expect(links.get("Q0|Q1")).toBe("w:Liverpool|2005");
    expect(links.get("Q0|Q50")).toBe("40|2012");
    expect(links.has("Q0|Q100")).toBe(false);
    const squads = squadsFrom(seasons, teamName);
    expect(squads.find((s) => s.club === "Liverpool" && s.season === 2005)?.players).toHaveLength(
      15,
    );
    expect(squads.find((s) => s.club === "Liverpool" && s.season === 2012)?.players).toEqual([
      "Q0",
      "Q50",
    ]);
    expect(squads.find((s) => s.club === "Portsmouth")?.season).toBe(2006);
  });
});

describe("clubOfKey", () => {
  it("reads API team ids and Wikipedia club names", () => {
    const names = new Map([[40, "Liverpool"]]);
    expect(clubOfKey("40", names)).toBe("Liverpool");
    expect(clubOfKey("w:Charlton Athletic", names)).toBe("Charlton Athletic");
    expect(clubOfKey("7", names)).toBe("Team 7");
  });
});

describe("wikiNationality", () => {
  it("leaves out United Kingdom and missing values", () => {
    expect(wikiNationality("Norway")).toBe("Norway");
    expect(wikiNationality("United Kingdom")).toBeUndefined();
    expect(wikiNationality(null)).toBeUndefined();
  });
});

describe("Portugal, the Netherlands, Turkey, Belgium and Scotland before 2010-11", () => {
  const squads = loadMoreLeagues()!.squads;
  it("has every club season, all full but Ankaraspor's and Mouscron's 2009-10", () => {
    const count = (l: string) => squads.filter((s) => s.league === l).length;
    const leagues = [
      "Primeira Liga",
      "Eredivisie",
      "Süper Lig",
      "Jupiler Pro League",
      "Premiership",
    ];
    expect(leagues.map(count)).toEqual([82, 90, 108, 88, 60]);
    // both left the league mid-season (Mouscron went bankrupt; its results were annulled)
    expect(squads.filter((s) => !fullPage(s)).map((s) => `${s.wikiClub} ${s.season}`)).toEqual([
      "Ankaraspor 2009",
      "Excelsior Mouscron 2009",
    ]);
  });
  it("never gives two clubs of one season the same name", () => {
    const known = ["Gençlerbirliği S.K.", "Başakşehir", "SC Braga", "Sporting CP", "FC Porto"];
    known.push("Guimaraes", "Setubal", "Estrela", "Vitesse", "Roda", "Ajax", "Twente", "Hacettepe");
    const keys = squads.map((s) => `${clubLabel(s.wikiClub, known)}|${s.season}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(clubLabel("Gençlerbirliği OFTAŞ", known)).toBe("Hacettepe");
  });
  it("counts a full page even when we know few of its players", () => {
    const f2 = { ...file, squads: [{ ...file.squads[1]!, unmatched: 17 }] };
    const seasons = new Map<string, Set<string>>();
    expect(addWikiSeasons(seasons, f2, [])).toBe(0);
    expect(addWikiSeasons(seasons, f2, [], fullPage)).toBe(1);
  });
});
