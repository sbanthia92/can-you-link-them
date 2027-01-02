import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { kitOf, PLAIN, shirtName } from "./kits";
import { numberOf, type ShirtNumbers } from "./numbers";
import { caption } from "./TeamPhoto";
import { judged } from "./RefCheck";
import type { LinkView } from "./view";

const data = (name: string) =>
  JSON.parse(readFileSync(new URL(`../public/data/${name}`, import.meta.url), "utf8"));

describe("kits", () => {
  it("has colours for the clubs in the game", () => {
    const clubs: string[] = data(data("latest.json").file).clubs;
    const plain = clubs.filter((c) => kitOf(c) === PLAIN);
    // A few newly promoted clubs may play in plain shirts until they are added.
    expect(plain.length, `no colours for ${plain.join(", ")}`).toBeLessThanOrEqual(8);
  });
  it("reads plain and striped shirts, and gives an unknown club a plain one", () => {
    expect(kitOf("Liverpool")).toMatchObject({ main: "#d3152f", text: "#f4f5f9" });
    expect(kitOf("Liverpool").stripe).toBeUndefined();
    expect(kitOf("Barcelona")).toMatchObject({ stripe: "#b3134f", text: "#ffd75e" });
    expect(kitOf("Tottenham")).toMatchObject({ main: "#f6f7fb", text: "#16224f" });
    expect(kitOf("New Club")).toBe(PLAIN);
  });
  it("prints the surname, with its particles", () => {
    expect(shirtName("Kevin De Bruyne")).toBe("DE BRUYNE");
    expect(shirtName("Virgil van Dijk")).toBe("VAN DIJK");
    expect(shirtName("Mohamed Salah")).toBe("SALAH");
    expect(shirtName("Neymar")).toBe("NEYMAR");
    expect(shirtName("Vinícius Júnior")).toBe("VINÍCIUS");
  });
});

describe("numberOf", () => {
  const n: ShirtNumbers = {
    clubs: ["Roma", "Lyon"],
    players: { A: [0, 2012, 2014, 9, 1, 2015, 2015, 7] },
  };
  it("gives the number of that club and season, or nothing", () => {
    expect(numberOf(n, "A", "Roma", 2013)).toBe(9);
    expect(numberOf(n, "A", "Lyon", 2015)).toBe(7);
    expect(numberOf(n, "A", "Roma", 2015)).toBeUndefined();
    expect(numberOf(n, "B", "Roma", 2013)).toBeUndefined();
    expect(numberOf(null, "A", "Roma", 2013)).toBeUndefined();
  });
  it("knows some famous ones in the served file", () => {
    const real: ShirtNumbers = data("numbers.json");
    const messi = "Q615";
    expect(numberOf(real, messi, "Barcelona", 2014)).toBe(10);
    expect(numberOf(real, messi, "Paris Saint Germain", 2021)).toBe(30);
    expect(numberOf(real, "Q11571", "Real Madrid", 2012)).toBe(7);
  });
});

describe("the show", () => {
  const link = (state: LinkView["state"]): LinkView => ({ state, text: "" });
  it("is over at the first broken link", () => {
    const [g, b] = [link("good"), link("bad")];
    expect(judged([g, g, g])).toHaveLength(3);
    expect(judged([g, b, b])).toEqual([g, b]);
  });
  it("captions the photo", () => {
    const m = { name: "A", sides: [] };
    expect(caption("win", [m, m])).toBe("Linked");
    expect(caption("lose", [m, m])).toBe("Not linked");
    expect(caption("quit", [m, null, null, m])).toBe("Two players short");
    expect(caption("quit", [m, m, null, m])).toBe("One player short");
    expect(caption("quit", [m, m, m, m])).toBe("Not linked");
  });
});
