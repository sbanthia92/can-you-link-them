import { describe, expect, it } from "vitest";
import type { AfProfile } from "./names";
import { normName, pickProfile } from "./names";

const prof = (id: number, name: string, birth: string | null): AfProfile => ({
  id,
  name,
  firstname: null,
  lastname: null,
  birth,
});

describe("normName", () => {
  it("drops accents and punctuation", () => {
    expect(normName("Luka Modrić")).toBe("luka modric");
    expect(normName("Martin Ødegaard")).toBe("martin odegaard");
    expect(normName("N'Golo Kanté")).toBe("ngolo kante");
    expect(normName("Stéphane M'Bia")).toBe(normName("Stéphane Mbia"));
    expect(normName("Dirk Kuijt")).toBe(normName("Dirk Kuyt"));
    expect(normName("Benedikt Hoewedes")).toBe(normName("Benedikt Höwedes"));
  });
});

describe("pickProfile", () => {
  it("picks the one profile with the same birth date", () => {
    const c = [prof(1, "L. Messi", "1987-06-24"), prof(2, "M. Messi", "1990-01-01")];
    expect(pickProfile(c, { name: "Lionel Messi", birth: "1987-06-24" })?.id).toBe(1);
  });
  it("returns null when no birth date matches", () => {
    expect(
      pickProfile([prof(1, "X", "1980-01-01")], { name: "X", birth: "1987-06-24" }),
    ).toBeNull();
  });
  it("uses a name word to break a birth-date tie", () => {
    const c = [prof(1, "A. Silva", "1990-05-05"), prof(2, "B. Costa", "1990-05-05")];
    expect(pickProfile(c, { name: "Bruno Costa", birth: "1990-05-05" })?.id).toBe(2);
  });
  it("prefers the first name when two share surname and birth date", () => {
    const c = [
      { id: 1, name: "F. de Jong", firstname: "Frenkie", lastname: "de Jong", birth: "1997-05-12" },
      {
        id: 2,
        name: "Jordan de Jong",
        firstname: "Jordan",
        lastname: "de Jong",
        birth: "1997-05-12",
      },
    ];
    expect(pickProfile(c, { name: "Frenkie de Jong", birth: "1997-05-12" })?.id).toBe(1);
  });
  it("returns null when the tie cannot be broken", () => {
    const c = [prof(1, "A. Silva", "1990-05-05"), prof(2, "B. Silva", "1990-05-05")];
    expect(pickProfile(c, { name: "Carlos Silva", birth: "1990-05-05" })).toBeNull();
  });
  it("counts the same profile twice as one", () => {
    const c = [prof(1, "L. Messi", "1987-06-24"), prof(1, "L. Messi", "1987-06-24")];
    expect(pickProfile(c, { name: "Lionel Messi", birth: "1987-06-24" })?.id).toBe(1);
  });
});

describe("normName extra letters", () => {
  it("handles æ, đ and ı", () => {
    expect(normName("Simon Kjær")).toBe("simon kjar");
    expect(normName("Đorđe")).toBe("dorde");
    expect(normName("Çalhanoğlu Kılıç")).toBe("calhanoglu kilic");
  });
});

describe("pickProfile fallback on birth year", () => {
  const c = (id: number, first: string, last: string, birth: string): AfProfile => ({
    id,
    name: `${first[0]}. ${last}`,
    firstname: first,
    lastname: last,
    birth,
  });
  it("accepts the same year and exact full name when only one fits", () => {
    const cands = [
      c(1, "Gianluigi", "Buffon", "1978-01-28"),
      c(2, "Lorenzo", "Buffon", "1978-05-01"),
    ];
    expect(pickProfile(cands, { name: "Gianluigi Buffon", birth: "1978-01-21" })?.id).toBe(1);
  });
  it("refuses a different year or a partial name", () => {
    expect(
      pickProfile([c(1, "Gianluigi", "Buffon", "1979-01-28")], {
        name: "Gianluigi Buffon",
        birth: "1978-01-21",
      }),
    ).toBeNull();
    expect(
      pickProfile([c(1, "Gigi", "Buffon", "1978-01-28")], {
        name: "Gianluigi Buffon",
        birth: "1978-01-21",
      }),
    ).toBeNull();
  });
});
