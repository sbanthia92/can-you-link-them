import { describe, expect, it } from "vitest";
import { cleanWikitext, parseInfoboxClubs } from "./wikipedia";

describe("wikipedia infobox parsing", () => {
  it("cleans links, refs and templates", () => {
    expect(cleanWikitext("[[Arsenal F.C.|Arsenal]]<ref>x</ref>")).toBe("Arsenal");
    expect(cleanWikitext("→ [[Juventus F.C.|Juventus]] {{small|(loan)}}")).toBe("→ Juventus");
    expect(cleanWikitext("'''[[AS Monaco]]'''")).toBe("AS Monaco");
  });

  it("reads clubs and years in order", () => {
    const text = `{{Infobox football biography
| years1 = 1994–1999 | clubs1 = [[AS Monaco FC|Monaco]]
| years2 = 1999
| clubs2 = [[Juventus F.C.|Juventus]]
| caps2 = 16
}}`;
    expect(parseInfoboxClubs(text)).toEqual([
      { years: "1994–1999", club: "Monaco" },
      { years: "1999", club: "Juventus" },
    ]);
  });
});
