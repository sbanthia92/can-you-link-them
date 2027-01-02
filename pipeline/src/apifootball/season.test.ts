import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  addMissingPlayers,
  appearances,
  appearancesBySeason,
  clubSeasonOf,
  closeWord,
  dropWrongClubs,
  editionKey,
  editionSeasons,
  giveToRightPlayer,
  friendly,
  moved,
  memberships,
  namesCover,
  nearDays,
  namesMeet,
  seasonLinks,
  swapDayMonth,
} from "./season";
import type { MissingPlayer, RightPlayer, WrongClub } from "./season";

const fx = (league: number, season: number, date: string, home: number, away: number) => ({
  fixture: { date },
  league: { id: league, season },
  teams: { home: { id: home }, away: { id: away } },
});

const af = (id: number, name: string, birth: string | null, firstname = "", lastname = "") => ({
  id,
  name,
  firstname,
  lastname,
  birth,
});

describe("namesMeet", () => {
  it("matches on a shared name word, ignoring accents", () => {
    expect(
      namesMeet(af(1, "H. Larsson", "1971-09-20", "Henrik", "Larsson"), "Henrik Larsson"),
    ).toBe(true);
    expect(
      namesMeet(af(2, "M. Ødegaard", "1998-12-17", "Martin", "Ødegaard"), "Martin Odegaard"),
    ).toBe(true);
    expect(namesMeet(af(3, "J. Smith", "1971-09-20", "John", "Smith"), "Henrik Larsson")).toBe(
      false,
    );
  });
});

describe("special names", () => {
  it("handles a Greek look-alike letter, a short-only name and word order", () => {
    expect(namesMeet(af(1, "A. Güler", "2005-02-25", "Arda", "Güler"), "Αrda Güler")).toBe(true);
    expect(namesMeet(af(2, "Jô", "1987-03-20", "João Alves", "de Assis Silva"), "Jô")).toBe(true);
    expect(namesCover(af(3, "Ji-Sung Park", "1981-02-25", "Ji-Sung", "Park"), "Park Ji-sung")).toBe(
      true,
    );
  });
  it("swaps day and month only when valid", () => {
    expect(swapDayMonth("1985-10-04")).toBe("1985-04-10");
    expect(swapDayMonth("1985-10-24")).toBe(null);
  });
});

describe("memberships", () => {
  const squads = [
    {
      teamId: 33,
      season: 2006,
      players: [
        af(10, "H. Larsson", "1971-09-20", "Henrik", "Larsson"),
        af(11, "W. Rooney", "1985-10-24", "Wayne", "Rooney"),
      ],
    },
    {
      teamId: 33,
      season: 2005,
      players: [
        af(11, "W. Rooney", "1985-10-24", "Wayne", "Rooney"),
        af(12, "R. Keane", "1971-08-10", "Roy", "Keane"),
      ],
    },
    { teamId: 50, season: 2005, players: [af(13, "J. Smith", "1971-09-20", "John", "Smith")] },
  ];
  const ours = [
    { id: "Q1", name: "Henrik Larsson", birth: "1971-09-20T00:00:00Z" },
    { id: "Q2", name: "Wayne Rooney", birth: "1985-10-24T00:00:00Z" },
    { id: "Q3", name: "Roy Keane", birth: "1971-08-10T00:00:00Z" },
    { id: "Q4", name: "Eric Cantona", birth: "1966-05-24T00:00:00Z" },
  ];
  it("finds players by birth day and name, with all their team seasons", () => {
    const m = memberships(squads, ours);
    expect(m.apiId.get("Q1")).toBe(10);
    expect([...m.seasons.get("Q2")!].sort()).toEqual(["33|2005", "33|2006"]);
    expect(m.apiId.has("Q4")).toBe(false);
  });
  it("falls back to a swapped birth date, then birth year with the full name", () => {
    const sq = [
      { teamId: 1, season: 2010, players: [af(20, "P. Evra", "1981-05-04", "Patrice", "Evra")] },
      {
        teamId: 1,
        season: 2010,
        players: [af(21, "Nani", "1986-11-17", "Luís Carlos", "Almeida da Cunha Nani")],
      },
    ];
    const m = memberships(sq, [
      { id: "E", name: "Patrice Evra", birth: "1981-04-05" },
      { id: "N", name: "Nani", birth: "1986-07-17" },
    ]);
    expect(m.apiId.get("E")).toBe(20);
    expect(m.apiId.get("N")).toBe(21);
  });
  it("gives a contested API player to the better name fit", () => {
    const sq = [
      {
        teamId: 9,
        season: 2012,
        players: [af(30, "Juan Mata", "1988-04-28", "Juan Manuel", "Mata García")],
      },
    ];
    const m = memberships(sq, [
      { id: "M", name: "Juan Mata", birth: "1988-04-28" },
      { id: "P", name: "Juan Pérez", birth: "1988-04-28" },
    ]);
    expect(m.apiId.get("M")).toBe(30);
    expect(m.apiId.has("P")).toBe(false);
  });
  it("prefers the exact birth day over a same-year full-name match", () => {
    const sq = [
      {
        teamId: 9,
        season: 2020,
        players: [af(40, "E. Martínez", "1992-09-02", "Damián Emiliano", "Martínez")],
      },
    ];
    const m = memberships(sq, [
      { id: "E", name: "Emiliano Martínez", birth: "1992-09-02" },
      { id: "D", name: "Damián Martínez", birth: "1992-03-20" },
    ]);
    expect(m.apiId.get("E")).toBe(40);
    expect(m.apiId.has("D")).toBe(false);
  });
  it("matches an API player without a birth date on a full name of 2+ words, and says why others fail", () => {
    const sq = [{ teamId: 9, season: 2011, players: [af(50, "D. Kuyt", null, "Dirk", "Kuyt")] }];
    const m = memberships(sq, [
      { id: "K", name: "Dirk Kuyt", birth: "1980-07-22" },
      { id: "X", name: "Xavi", birth: "1980-01-25" },
    ]);
    expect(m.apiId.get("K")).toBe(50);
    expect(m.why.get("X")).toBe("no API player born that day or with this full name");
  });
  it("matches a birth date a few days off, like 29 February", () => {
    const sq = [
      {
        teamId: 1,
        season: 2012,
        players: [af(60, "B. Höwedes", "1988-02-28", "Benedikt", "Höwedes")],
      },
    ];
    const m = memberships(sq, [{ id: "H", name: "Benedikt Höwedes", birth: "1988-02-29" }]);
    expect(m.apiId.get("H")).toBe(60);
  });
  it("matches a birth year one off only on the full name", () => {
    const sq = [
      { teamId: 1, season: 2016, players: [af(61, "R. Holding", "1996-09-20", "Rob", "Holding")] },
    ];
    const m = memberships(sq, [
      { id: "R", name: "Rob Holding", birth: "1995-09-20" },
      { id: "S", name: "Holding", birth: "1995-01-01" },
    ]);
    expect(m.apiId.get("R")).toBe(61);
    expect(m.apiId.has("S")).toBe(false);
    expect(m.why.get("S")).toContain("same last name in API: R. Holding 1996-09-20");
  });
  it("matches Dutch and German spelling variants", () => {
    const sq = [
      {
        teamId: 40,
        season: 2011,
        players: [
          af(70, "Dirk Kuijt", "1980-07-22", "Dirk", "Kuijt"),
          af(71, "B. Hoewedes", "1988-02-29", "Benedikt", "Hoewedes"),
        ],
      },
    ];
    const m = memberships(sq, [
      { id: "K", name: "Dirk Kuyt", birth: "1980-07-22" },
      { id: "H", name: "Benedikt Höwedes", birth: "1988-02-29" },
    ]);
    expect(m.apiId.get("K")).toBe(70);
    expect(m.apiId.get("H")).toBe(71);
  });
  it("gives a player listed twice in Wikidata to the better known entry", () => {
    const sq = [
      {
        teamId: 42,
        season: 2016,
        players: [af(1440, "R. Holding", "1995-09-20", "Rob", "Holding")],
      },
    ];
    const m = memberships(sq, [
      { id: "R", name: "Rob Holding", birth: "1995-09-20", sitelinks: 41 },
      { id: "R2", name: "Rob Holding", birth: "1995-09-20", sitelinks: 2 },
    ]);
    expect(m.apiId.get("R")).toBe(1440);
    expect(m.apiId.has("R2")).toBe(false);
  });
  it("matches a transliterated last name on the same birth day", () => {
    const sq = [
      {
        teamId: 1,
        season: 2023,
        players: [
          af(80, "D. Kuzyaev", "1993-01-15", "Daler", "Kuzyaev"),
          af(81, "Ahmed El Mohamady", "1987-09-09", "Ahmed", "El Mohamady"),
          af(82, "S. Other", "1993-01-15", "Sam", "Other"),
        ],
      },
    ];
    const m = memberships(sq, [
      { id: "D", name: "Daler Kuzyayev", birth: "1993-01-15" },
      { id: "E", name: "Ahmed Elmohamady", birth: "1987-09-09" },
      { id: "X", name: "Xavi Otter", birth: "1993-01-15" },
    ]);
    expect(m.apiId.get("D")).toBe(80);
    expect(m.apiId.get("E")).toBe(81);
    expect(m.apiId.has("X")).toBe(false);
  });
  it("tells twins apart by a first name spelt differently", () => {
    const sq = [
      {
        teamId: 1,
        season: 2021,
        players: [af(484, "A. Miranchuk", "1995-10-17", "Aleksey", "Miranchuk")],
      },
    ];
    const m = memberships(sq, [
      { id: "A1", name: "Aleksei Miranchuk", birth: "1995-10-17" },
      { id: "A2", name: "Anton Miranchuk", birth: "1995-10-17" },
    ]);
    expect(m.apiId.get("A1")).toBe(484);
    expect(m.apiId.has("A2")).toBe(false);
  });
  it("uses a hand-checked API birth date (Rafinha)", () => {
    const sq = [
      {
        teamId: 529,
        season: 2014,
        players: [af(90, "Rafinha", "1992-02-12", "Rafael", "Alcântara do Nascimento")],
      },
    ];
    const m = memberships(sq, [{ id: "Q455611", name: "Rafinha", birth: "1993-02-12" }]);
    expect(m.apiId.get("Q455611")).toBe(90);
  });
  it("prefers our last name as theirs over a middle name (Holding, not Samuel)", () => {
    const sq = [
      {
        teamId: 42,
        season: 2016,
        players: [af(1440, "R. Holding", "1995-09-20", "Robert Samuel", "Holding")],
      },
    ];
    const m = memberships(sq, [
      { id: "R", name: "Rob Holding", birth: "1995-09-20" },
      { id: "S", name: "Alex Samuel", birth: "1995-09-20" },
    ]);
    expect(m.apiId.get("R")).toBe(1440);
    expect(m.apiId.has("S")).toBe(false);
  });
  it("tells brothers born the same day apart by first initial", () => {
    const sq = [
      {
        teamId: 1,
        season: 2016,
        players: [
          af(1, "M. Keane", "1993-01-11", "", "Keane"),
          af(2, "W. Keane", "1993-01-11", "", "Keane"),
        ],
      },
    ];
    const m = memberships(sq, [{ id: "W", name: "Will Keane", birth: "1993-01-11" }]);
    expect(m.apiId.get("W")).toBe(2);
  });
  it("uses a hand-checked API id (Cucho Hernández)", () => {
    const sq = [
      {
        teamId: 1,
        season: 2021,
        players: [af(47582, "J. Hernández", "1999-04-22", "Juan Camilo", "Hernández Suárez")],
      },
    ];
    const m = memberships(sq, [
      { id: "Q27037962", name: "Cucho Hernández", birth: "1999-04-22" },
      { id: "Q60736925", name: "José Guadalupe Hernández", birth: "1999-04-22" },
    ]);
    expect(m.apiId.get("Q27037962")).toBe(47582);
    expect(m.apiId.has("Q60736925")).toBe(false);
  });
  it("matches a single-word name spelt 2 letters off on the same day (Savinho, Sávio)", () => {
    const sq = [
      {
        teamId: 50,
        season: 2024,
        players: [af(3, "Sávio", "2004-04-10", "Sávio", "Moreira de Oliveira")],
      },
    ];
    const m = memberships(sq, [{ id: "S", name: "Savinho", birth: "2004-04-10" }]);
    expect(m.apiId.get("S")).toBe(3);
  });
  it("gives a contested API player to nobody on a tie", () => {
    const m = memberships(squads, [
      ...ours,
      { id: "Q5", name: "Henrik Larsson", birth: "1971-09-20" },
    ]);
    expect(m.apiId.has("Q1")).toBe(false);
    expect(m.apiId.has("Q5")).toBe(false);
  });
});

describe("closeWord", () => {
  it("allows small spelling slips only on longer words", () => {
    expect(closeWord("hegazi", "hegazy")).toBe(true);
    expect(closeWord("bojinov", "bozhinov")).toBe(true);
    expect(closeWord("diop", "dioo")).toBe(true);
    expect(closeWord("diop", "dior")).toBe(true);
    expect(closeWord("sow", "saw")).toBe(false);
    expect(closeWord("lunyov", "lunev")).toBe(true);
    expect(closeWord("silva", "salah")).toBe(false);
  });
});

describe("nearDays", () => {
  it("lists 3 days either side, across month ends", () => {
    expect(nearDays("1988-02-29")).toEqual([
      "1988-02-26",
      "1988-02-27",
      "1988-02-28",
      "1988-03-01",
      "1988-03-02",
      "1988-03-03",
    ]);
    expect(nearDays("bad")).toEqual([]);
  });
});

describe("seasonLinks", () => {
  it("links players in the same team season, keyed by first shared season", () => {
    const s = new Map([
      ["Q1", new Set(["33|2006"])],
      ["Q2", new Set(["33|2005", "33|2006"])],
      ["Q3", new Set(["33|2005"])],
    ]);
    const l = seasonLinks(s);
    expect(l.get("Q1|Q2")).toBe("33|2006");
    expect(l.get("Q2|Q3")).toBe("33|2005");
    expect(l.has("Q1|Q3")).toBe(false);
  });
});

describe("appearances", () => {
  it("adds this team's games that season, null as 0", () => {
    const stats = [
      { team: { id: 50 }, league: { id: 39, season: 2024 }, games: { appearences: 3 } },
      { team: { id: 50 }, league: { id: 39, season: 2024 }, games: { appearences: null } },
      { team: { id: 51 }, league: { id: 39, season: 2024 }, games: { appearences: 9 } },
      { team: { id: 50 }, league: { id: 39, season: 2024 }, games: { appearences: 1 } },
    ];
    expect(appearances(stats, 50, 2024)).toBe(4);
    expect(appearances(stats, 52, 2024)).toBe(0);
    expect(appearances(undefined, 50, 2024)).toBe(0);
  });

  it("leaves out friendlies, with or without an id", () => {
    const stats = [
      {
        team: { id: 50 },
        league: { id: null, name: "Club Friendlies", season: 2015 },
        games: { appearences: 3 },
      },
      {
        team: { id: 50 },
        league: { id: 667, name: "Friendlies Clubs", season: 2015 },
        games: { appearences: 2 },
      },
    ];
    expect(appearances(stats, 50, 2015)).toBe(0);
  });

  it("leaves out Club World Cup and super cup games it has no date for", () => {
    const stats = [
      {
        team: { id: 541 },
        league: { id: 15, name: "FIFA Club World Cup", season: 2025 },
        games: { appearences: 6 },
      },
      {
        team: { id: 50 },
        league: { id: null, name: "DFL-Supercup", season: 2015 },
        games: { appearences: 1 },
      },
    ];
    expect(appearances(stats, 541, 2025)).toBe(0);
    expect(appearances(stats, 50, 2015)).toBe(0);
    expect(appearancesBySeason(stats, 541, 2025).size).toBe(0);
  });

  it("counts Club World Cup and super cup games in their real season", () => {
    const editions = editionSeasons([
      // Club World Cup 2025: Real Madrid from 18 June to 9 July
      fx(15, 2025, "2025-07-09T19:00:00+00:00", 541, 85),
      fx(15, 2025, "2025-06-18T19:00:00+00:00", 541, 2932),
      // Community Shield, 10 August 2025, filed as 2024
      fx(528, 2024, "2025-08-10T14:00:00+00:00", 40, 52),
      // Supercopa de España, January 2025, filed as 2024
      fx(556, 2024, "2025-01-12T19:00:00+00:00", 529, 541),
    ]);
    // Modrić: his June-July 2025 Club World Cup games are Real Madrid 2024-25, not 2025-26
    const modric = [
      {
        team: { id: 541 },
        league: { id: 15, name: "FIFA Club World Cup", season: 2025 },
        games: { appearences: 6 },
      },
    ];
    expect(appearances(modric, 541, 2025, editions)).toBe(0);
    expect([...appearancesBySeason(modric, 541, 2025, editions)]).toEqual([[2024, 6]]);
    // Kerkez: August 2025 Community Shield is Liverpool 2025-26, not 2024-25
    const kerkez = [
      {
        team: { id: 40 },
        league: { id: 528, name: "Community Shield", season: 2024 },
        games: { appearences: 1 },
      },
    ];
    expect(appearances(kerkez, 40, 2024, editions)).toBe(0);
    expect([...appearancesBySeason(kerkez, 40, 2024, editions)]).toEqual([[2025, 1]]);
    // January Supercopa stays in the season it's filed under
    const supercopa = [
      { team: { id: 529 }, league: { id: 140, season: 2024 }, games: { appearences: 20 } },
      {
        team: { id: 529 },
        league: { id: 556, name: "Super Cup", season: 2024 },
        games: { appearences: 2 },
      },
    ];
    expect(appearances(supercopa, 529, 2024, editions)).toBe(22);
    // the other club in the same edition has its own key
    expect(appearances(supercopa, 541, 2024, editions)).toBe(0);
  });

  it("counts cups and European games (the API lacks many older league lines)", () => {
    // Rooney, Man Utd 2010-11: no Premier League line in the API
    const rooney = [
      {
        team: { id: 33 },
        league: { id: null, name: "FA Cup", season: 2010 },
        games: { appearences: 2 },
      },
      {
        team: { id: 33 },
        league: { id: null, name: "UEFA Champions League", season: 2010 },
        games: { appearences: 9 },
      },
    ];
    expect(appearances(rooney, 33, 2010)).toBe(11);
    // a line from another season doesn't count
    const later = [
      { team: { id: 33 }, league: { id: 39, season: 2011 }, games: { appearences: 3 } },
    ];
    expect(appearances(later, 33, 2010)).toBe(0);
  });
});

describe("giveToRightPlayer", () => {
  const araujo = { insteadOf: "Q2", id: "Q1", name: "Ronald Araújo", birth: "1999-03-07" };
  it("moves the seasons and the API record to the right player", () => {
    const seasons = new Map([
      ["Q2", new Set(["529|2020", "529|2021"])], // Lucas Santos da Silva
      ["Q3", new Set(["529|2020"])],
    ]);
    const apiId = new Map([["Q2", 7]]);
    expect(giveToRightPlayer(seasons, apiId, [araujo])).toBe(1);
    expect(seasons.get("Q1")).toEqual(new Set(["529|2020", "529|2021"]));
    expect(seasons.has("Q2")).toBe(false);
    expect(apiId).toEqual(new Map([["Q1", 7]]));
    expect([...seasonLinks(seasons).keys()]).toEqual(["Q1|Q3"]);
  });
  it("does nothing once the right player is matched, or nobody was", () => {
    const seasons = new Map([
      ["Q1", new Set(["529|2020"])],
      ["Q2", new Set(["1|2020"])],
    ]);
    expect(giveToRightPlayer(seasons, new Map(), [araujo])).toBe(0);
    expect(seasons.get("Q2")).toEqual(new Set(["1|2020"]));
    expect(giveToRightPlayer(new Map(), new Map(), [araujo])).toBe(0);
  });
  it("skips a player who only needed the right name or birth date", () => {
    const seasons = new Map([["Q2", new Set(["1|2020"])]]);
    const joaquin = { id: "Q294204", name: "Joaquín", birth: "1981-07-21" };
    expect(giveToRightPlayer(seasons, new Map(), [joaquin])).toBe(0);
    expect(seasons).toEqual(new Map([["Q2", new Set(["1|2020"])]]));
  });
});

describe("dropWrongClubs", () => {
  const teams = new Map([
    [34, "Newcastle"],
    [65, "Nottingham Forest"],
  ]);
  it("takes out only the listed club seasons, and players left with none", () => {
    const seasons = new Map([
      ["Q1", new Set(["34|2022", "65|2022", "65|2024"])], // Elliot Anderson
      ["Q2", new Set(["65|2022"])],
      ["Q3", new Set(["65|2022"])],
    ]);
    const n = dropWrongClubs(
      seasons,
      [
        ["Q1", "Elliot Anderson", "Nottingham Forest", 2022],
        ["Q2", "Never There", "Nottingham Forest", 2022],
        ["Q3", "Other Season", "Nottingham Forest", 2023],
      ],
      teams,
    );
    expect(n).toBe(2);
    expect(seasons).toEqual(
      new Map([
        ["Q1", new Set(["34|2022", "65|2024"])],
        ["Q3", new Set(["65|2022"])],
      ]),
    );
    // no false link left between Anderson and a 2022-23 Forest player
    expect(seasonLinks(seasons).size).toBe(0);
  });
});

describe("clubSeasonOf", () => {
  it("starts a new season in July", () => {
    expect(clubSeasonOf("2025-06-30")).toBe(2024);
    expect(clubSeasonOf("2025-07-01")).toBe(2025);
    expect(clubSeasonOf("2026-01-15T20:00:00+00:00")).toBe(2025);
  });
});

describe("editionSeasons", () => {
  it("uses each club's first game in the edition and skips bad dates", () => {
    const e = editionSeasons([
      fx(15, 2025, "2025-07-05T00:00:00+00:00", 49, 50),
      fx(15, 2025, "2025-06-16T00:00:00+00:00", 49, 1),
      fx(15, 2025, "", 7, 8),
    ]);
    expect(e.get(editionKey(15, 2025, 49))).toBe(2024); // Chelsea from 16 June
    expect(e.get(editionKey(15, 2025, 50))).toBe(2025); // only a July game
    expect(e.has(editionKey(15, 2025, 7))).toBe(false);
  });
});

describe("friendly and moved", () => {
  it("tells friendlies from official one-off cups", () => {
    expect(friendly({ league: { id: 667, name: "Friendlies Clubs" } })).toBe(true);
    expect(moved({ league: { id: 667, name: "Friendlies Clubs" } })).toBe(false);
    expect(moved({ league: { id: 531, name: "UEFA Super Cup" } })).toBe(true);
    expect(moved({ league: { id: 99, name: "Trophée des Champions" } })).toBe(true);
    expect(moved({ league: { id: 45, name: "FA Cup" } })).toBe(false);
  });
});

describe("addMissingPlayers", () => {
  const teams = new Map([
    [67, "Blackburn"],
    [60, "West Brom"],
  ]);
  const lists = [
    { teamId: 67, season: 2010 },
    { teamId: 60, season: 2010 },
    { teamId: 60, season: 2011 },
  ];
  it("adds new players and new seasons, and counts each once", () => {
    const seasons = new Map([["Q1", new Set(["60|2011"])]]);
    const r = addMissingPlayers(
      seasons,
      [
        {
          id: "Q1",
          name: "Peter Odemwingie",
          seasons: [
            ["West Brom", 2010],
            ["West Brom", 2011], // the API has it by now
          ],
        },
        { id: "Q2", name: "Christopher Samba", seasons: [["Blackburn", 2010]] },
      ],
      lists,
      teams,
      new Set(["Q1", "Q2"]),
    );
    expect(r).toEqual({ added: 2, unknown: [] });
    expect(seasons).toEqual(
      new Map([
        ["Q1", new Set(["60|2011", "60|2010"])],
        ["Q2", new Set(["67|2010"])],
      ]),
    );
  });
  it("leaves out a club not in that season, and a player not on our list", () => {
    const seasons = new Map<string, Set<string>>();
    const r = addMissingPlayers(
      seasons,
      [
        { id: "Q2", name: "Christopher Samba", seasons: [["Blackburn", 2012]] },
        { id: "Q9", name: "Nobody", seasons: [["Blackburn", 2010]] },
      ],
      lists,
      teams,
      new Set(["Q2"]),
    );
    expect(r.added).toBe(0);
    expect(r.unknown).toEqual([
      "Christopher Samba (Q2): Blackburn 2012",
      "Nobody (Q9): Blackburn 2010",
    ]);
    expect(seasons.size).toBe(0);
  });
});

describe("raw/right-players.json", () => {
  const right: (RightPlayer & { sitelinks: number })[] = JSON.parse(
    readFileSync(new URL("../../raw/right-players.json", import.meta.url), "utf8"),
  );
  it("has each player once, with a name, a full birth date and a fame count", () => {
    expect(new Set(right.map((p) => p.id)).size).toBe(right.length);
    for (const p of right) {
      expect(p.id).toMatch(/^Q\d+$/);
      expect(p.name.trim()).toBeTruthy();
      expect(p.birth).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(p.sitelinks).toBeGreaterThanOrEqual(5);
    }
  });
  it("lets Joaquín and Ibrahim Sangaré be found in the squad lists", () => {
    const af = (id: number, name: string, firstname: string, lastname: string, birth: string) => ({
      id,
      name,
      firstname,
      lastname,
      birth,
    });
    const squads = [
      {
        teamId: 543,
        season: 2018,
        players: [af(1, "Joaquín", "Joaquín", "Sánchez Rodríguez", "1981-07-21")],
      },
      {
        teamId: 65,
        season: 2023,
        players: [af(2, "I. Sangaré", "Ibrahim", "Sangaré", "1997-12-02")],
      },
    ];
    const { seasons } = memberships(squads, right);
    expect(seasons).toEqual(
      new Map([
        ["Q294204", new Set(["543|2018"])],
        ["Q27832634", new Set(["65|2023"])],
      ]),
    );
  });
});

describe("raw/missing-players.json", () => {
  const read = (f: string) =>
    JSON.parse(readFileSync(new URL(`../../raw/${f}`, import.meta.url), "utf8"));
  const missing = read("missing-players.json") as MissingPlayer[];
  it("lists each player and club season once", () => {
    expect(new Set(missing.map((p) => p.id)).size).toBe(missing.length);
    for (const p of missing) {
      expect(p.seasons.length).toBeGreaterThan(0);
      expect(new Set(p.seasons.map((s) => s.join("|"))).size).toBe(p.seasons.length);
    }
  });
  it("never adds back a club season known to be wrong", () => {
    const wrong = new Set(
      (read("wrong-clubs.json") as WrongClub[]).map(([id, , club, s]) => `${id}|${club}|${s}`),
    );
    const both = missing.flatMap((p) =>
      p.seasons.map(([club, s]) => `${p.id}|${club}|${s}`).filter((k) => wrong.has(k)),
    );
    expect(both).toEqual([]);
  });
});
