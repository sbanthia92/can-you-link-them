import { describe, expect, it } from "vitest";
import type { WikiSquad, WikiSquadsFile } from "./squads";
import {
  CA_RULES,
  FR_RULES,
  IT_RULES,
  clubLabel,
  clubWords,
  reportMarkdown,
  sameClub,
  sameName,
  squadPlayers,
  usable,
} from "./squads";

const PAGE = `{{Short description|English football club season}}
The season was [[Rafael Benítez]]'s second.
==Players==
===First team squad===
{{Fs start}}
{{Fs player|no=1|nat=POL|name=[[Jerzy Dudek]]|pos=GK}}
{{Fs player|no=8|nat=ENG|name=[[Steven Gerrard]]|pos=MF|other=captain}}
{{Fs player|no=10|nat=ESP|name=[[Luis García (footballer, born 1978)|Luis García]]|pos=MF}}
{{Fs player|no=21|nat=MLI|name=[[Djimi Traoré]]<ref group=notes>Born in [[Saint-Ouen]], [[France]].</ref>|pos=DF}}
{{Fs player|no=99|nat=ENG|name=Plain Name|pos=FW}}
{{Fs end}}
===Left club during season===
{{Fs start}}
{{Fs player|no=5|nat=CZE|name=[[Milan Baroš]]|pos=FW|other=to [[Aston Villa F.C.|Aston Villa]]}}
{{Fs player|no=33|nat=ENG|name=[[Neil Mellor]]|pos=FW|other=on loan to [[Wigan Athletic F.C.|Wigan Athletic]]}}
{{Fs end}}
===Out on loan===
{{Fs player|no=40|nat=FRA|name=[[Loan Player]]|pos=FW}}
==Reserve squad==
{{Fs player|no=42|nat=SCO|name=[[Robbie Foy]]|pos=FW}}
==Statistics==
===Appearances and goals===
{{Efs player|no=6 |name=[[John Arne Riise]]|pos=DF|nat=NOR|5+1|0}}
===Goalscorers===
|[[Top Scorer Only]]||12
==Transfers==
===In===
|[[Peter Crouch]]||[[Southampton F.C.|Southampton]]
==Premier League==
| goals1 = [[Xabi Alonso|Alonso]] {{goal|18}}
`;

describe("squadPlayers", () => {
  const got = squadPlayers(PAGE);
  it("reads first team, left during season and appearances", () => {
    expect(got).toEqual([
      "Jerzy Dudek",
      "Steven Gerrard",
      "Luis García (footballer, born 1978)",
      "Djimi Traoré",
      "Milan Baroš",
      "John Arne Riise",
    ]);
  });
  it("leaves out loans, reserves, transfers, match reports, footnotes and clubs", () => {
    for (const n of [
      "Neil Mellor",
      "Loan Player",
      "Robbie Foy",
      "Peter Crouch",
      "Xabi Alonso",
      "Top Scorer Only",
      "France",
      "Aston Villa F.C.",
      "Rafael Benítez",
    ])
      expect(got).not.toContain(n);
  });
  it("skips names without a link", () => {
    expect(got).not.toContain("Plain Name");
  });
  it("reads a multi-line template row and a wikitable squad", () => {
    const text = `== Squad ==\n{{Fs player\n|no=4\n|name=[[Sami Hyypiä]]\n|pos=DF}}\n{{Fs player\n|name=[[On Loan]]\n|other=on loan to [[X F.C.]]}}\n{| class="wikitable"\n|-\n| 9 || [[Djibril Cissé]] || FW\n|}`;
    expect(squadPlayers(text)).toEqual(["Sami Hyypiä", "Djibril Cissé"]);
  });
  it("reads {{sortname}} names, with a link target when given, and skips nolink", () => {
    const text = `==Squad statistics==\n| 1 || GK ||{{flagicon|ENG}} {{sortname|Chris|Kirkland}}|| 32\n| 5 || MF ||{{sortname|Cho|Won-hee||Cho, wonhee}}\n| 7 || MF ||{{sortname|Luis|García|Luis García (footballer, born 1978)}}\n| 9 || FW ||{{sortname|No|Link|nolink=1}}`;
    expect(squadPlayers(text)).toEqual([
      "Chris Kirkland",
      "Cho Won-hee",
      "Luis García (footballer, born 1978)",
    ]);
  });
  it('leaves out the reserve team ("VfB Stuttgart II")', () => {
    const text = `==Players==\n===First-team squad===\n{{Fs player|name=[[Mario Gómez]]}}\n===VfB Stuttgart II===\n{{Fs player|name=[[Reserve Kid]]}}`;
    expect(squadPlayers(text)).toEqual(["Mario Gómez"]);
  });
  it("keeps players on loan from another club, drops those on loan to one", () => {
    const text = `==Current squad==\n{{Fs player|no=4|name=[[Álex Bergantiños]]|other=on loan from [[Deportivo de La Coruña|Deportivo La Coruña]]}}\n{{Fs player|no=9|name=[[Away Player]]|other=on loan at [[Cádiz CF|Cádiz]]}}`;
    expect(squadPlayers(text)).toEqual(["Álex Bergantiños"]);
  });
  it('reads a "Player details" table and skips "Player of the Year"', () => {
    const text = `==Player details==\n|align="left"|1||GK||[[Craig Gordon]]\n==Player of the Year==\n[[Award Winner]]`;
    expect(squadPlayers(text)).toEqual(["Craig Gordon"]);
  });
  it("skips coaches and staff, and names in prose", () => {
    const text = `==Squad==\nThe squad, led by [[Didier Deschamps]] and [[Guy Stéphan]], had 25 players.\n{{Fs player|no=1|name=[[Steve Mandanda]]}}\n{{Fb cs staff |p=Assistant coach |s=[[Guy Stéphan]]}}\n* {{Feff staff|FRA|[[Michel Ettore]]}}\n{{Feff début\n|entraineur={{FRA-d}} [[Élie Baup]]}}`;
    expect(squadPlayers(text)).toEqual(["Steve Mandanda"]);
  });
  it("skips staff rows after a coach heading, and club links named after people", () => {
    const text = `== Effectif ==\n{|\n|-\n| 1 || [[Teddy Richert]]\n|-\n|colspan=4|'''Entraîneur'''\n|-\n| [[Fichier:Flag of France.svg|20px]] [[Alain Perrin]]\n|}\n==Squad information==\n|-\n| 4 || [[Philippe Mexès]] || [[Gheorghe Popescu (footballer, born 1967)|Școala de Fotbal Gheorghe Popescu]]`;
    expect(squadPlayers(text, FR_RULES)).toEqual(["Teddy Richert"]);
    expect(squadPlayers(text)).toEqual(["Philippe Mexès"]);
  });
  it("skips sentences inside table cells", () => {
    const text = `==Squad information==\n|style="font-size:90%"|Starting line-up. Before [[Alexandre Pato]] joined, [[Filippo Inzaghi]] used to be the striker in the games [[Carlo Ancelotti]] chose to play 4–3–1–2.\n| 22 || [[Kaká]] || MF || {{flagicon|BRA}} Brazil`;
    expect(squadPlayers(text)).toEqual(["Kaká"]);
  });
  it("reads an Italian Rosa list and leaves out youth, staff and players loaned out", () => {
    const text = `== Organigramma societario ==\n{{Fb cs staff|p=Allenatore|s=[[Gian Piero Gasperini]]}}\n== Rosa ==\n{{Calciatore in rosa|n=4|nome=[[Domenico Criscito]]|ruolo=D}}\n{{Calciatore in rosa|n=''5''|nome=''[[Nicolás Domingo]]''<ref name=c>Ceduto durante la sessione invernale</ref>|ruolo=C}}\n{{Calciatore in rosa|n=20|nome=[[Away Kid]]|altro=in prestito al [[Pisa]]}}\n== Giovanili ==\n{{Calciatore in rosa|nome=[[Youth Player]]}}`;
    expect(squadPlayers(text, IT_RULES)).toEqual(["Domenico Criscito", "Nicolás Domingo"]);
  });
  it("finds nothing on a page without a squad section", () => {
    expect(squadPlayers("== History ==\n[[Some Person]]")).toEqual([]);
  });
});

describe("clubLabel", () => {
  const known = [
    "Manchester United",
    "Manchester City",
    "AC Milan",
    "Inter",
    "Real Madrid",
    "Paris FC",
    "Paris Saint Germain",
    "Liverpool",
    "Deportivo La Coruna",
  ];
  it("uses the game's club name when its words match", () => {
    expect(clubLabel("Manchester United F.C.", known)).toBe("Manchester United");
    expect(clubLabel("Liverpool F.C.", known)).toBe("Liverpool");
    expect(clubLabel("Real Madrid CF", known)).toBe("Real Madrid");
    expect(clubLabel("Paris Saint-Germain F.C.", known)).toBe("Paris Saint Germain");
    expect(clubLabel("Deportivo de La Coruña", known)).toBe("Deportivo La Coruna");
  });
  it("uses the fixed names for clubs the words can't find", () => {
    expect(clubLabel("Inter Milan", known)).toBe("Inter");
    expect(clubLabel("FC Bayern Munich", known)).toBe("Bayern München");
  });
  it("falls back to the Wikipedia title without F.C. for clubs not in the game", () => {
    expect(clubLabel("Charlton Athletic F.C.", [...known, "Athletic Club"])).toBe(
      "Charlton Athletic",
    );
    expect(clubLabel("Wigan Athletic F.C.", ["Wigan", "Athletic Club"])).toBe("Wigan");
    expect(clubLabel("Portsmouth F.C.", known)).toBe("Portsmouth");
    expect(clubLabel("Treviso F.B.C. 1993", known)).toBe("Treviso F.B.C. 1993");
  });
  it("drops club words that are not names", () => {
    expect(clubWords("A.S. Roma")).toEqual(["roma"]);
    expect(clubWords("1. FC Köln")).toEqual(["koln"]);
  });
});

describe("reportMarkdown", () => {
  const sq = (over: Partial<WikiSquad>): WikiSquad => ({
    league: "Premier League",
    season: 2005,
    wikiClub: "Liverpool F.C.",
    page: "2005–06 Liverpool F.C. season",
    players: Array.from({ length: 20 }, (_, i) => `Q${i}`),
    unmatched: 0,
    ...over,
  });
  const file: WikiSquadsFile = {
    meta: { built: "2026-12-17", rule: "r", source: "s" },
    squads: [
      sq({}),
      sq({ wikiClub: "Fulham F.C.", page: null, players: [] }),
      sq({ wikiClub: "Wigan Athletic F.C.", players: ["Q1", "Q2"] }),
    ],
  };
  it("counts usable seasons and lists missing ones with the reason", () => {
    expect(usable(file.squads[0]!)).toBe(true);
    const md = reportMarkdown(file);
    expect(md).toContain("| Premier League | 3 | 1 | 2 |");
    expect(md).toContain("| 2005–06 | Fulham F.C. | No season page |");
    expect(md).toContain(
      "| 2005–06 | Wigan Athletic F.C. | Season page lists only 2 of our players (needs 15) |",
    );
    expect(md).toContain("## Missing: La Liga (0)");
  });
});

describe("sameClub", () => {
  it("accepts a page under the club's older name", () => {
    expect(sameClub("Palermo FC", "2005–06 US Città di Palermo season")).toBe(true);
    expect(sameClub("Parma Calcio 1913", "2005–06 Parma FC season")).toBe(true);
    expect(sameClub("Deportivo de A Coruña", "2005–06 Deportivo de La Coruña season")).toBe(true);
  });
  it("rejects other clubs that only share a common word, and women's teams", () => {
    expect(sameClub("AS Saint-Étienne", "2007–08 Paris Saint-Germain FC season")).toBe(false);
    expect(sameClub("SSC Bari", "2009–10 SSC Napoli season")).toBe(false);
    expect(sameClub("RCD Mallorca", "2005–06 RCD Espanyol season")).toBe(false);
    expect(sameClub("Real Sociedad", "2005–06 Real Zaragoza season")).toBe(false);
    expect(
      sameClub("Paris Saint-Germain FC", "2008–09 Paris Saint-Germain FC (women) season"),
    ).toBe(false);
  });
});

describe("sameName", () => {
  it("follows redirects to a fuller name of the same person only", () => {
    expect(sameName("Lúcio", "Lúcio (footballer, born 1978)")).toBe(true);
    expect(sameName("Xabi Alonso", "Xabier Alonso")).toBe(false);
    expect(sameName("Pepe Reina", "José Manuel Reina Pepe")).toBe(true);
    expect(sameName("Davide Ancelotti", "Carlo Ancelotti")).toBe(false);
  });
});

describe("squadPlayers (Catalan)", () => {
  it("reads the squad and leaves out loans out and staff", () => {
    const text = [
      "== Plantilla ==",
      "* 1 {{Banderes|Illes Balears}} [[Miquel Àngel Moyà Rumbo|Miquel Àngel Moyà]]",
      "{{Fs player|no=2|nat=Navarre|name= [[César Azpilicueta]] |pos=MIG}}",
      "=== Jugadors cedits a altres equips ===",
      "* [[Loaned Player]]",
      "== Equip tècnic 2006-07 ==",
      "* Entrenador: [[Gregorio Manzano]]",
    ].join("\n");
    expect(squadPlayers(text, CA_RULES)).toEqual(["Miquel Àngel Moyà Rumbo", "César Azpilicueta"]);
  });
});
