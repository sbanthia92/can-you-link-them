import { describe, expect, it } from "vitest";
import { cleanName, displayName, looksWrong } from "./display-names";

const api = (firstname: string, lastname: string) => ({
  id: 1,
  name: "x",
  firstname,
  lastname,
  birth: null,
});

describe("cleanName", () => {
  it("turns look-alike Greek and Cyrillic letters into Latin", () => {
    expect(cleanName("Αrda Güler")).toBe("Arda Güler");
    expect(cleanName("Siёvush Asrori")).toBe("Siёvush Asrori"); // ё has no Latin twin
  });
  it("removes hidden and extra spaces", () => {
    expect(cleanName("Reigan Heskey")).toBe("Reigan Heskey");
    expect(cleanName(" Ab​  Cd ")).toBe("Ab Cd");
  });
  it("drops notes in brackets and lone numbers", () => {
    expect(cleanName("Joao Rodríguez ( pecho frío)")).toBe("Joao Rodríguez");
    expect(cleanName("Ayumu Seko 67")).toBe("Ayumu Seko");
  });
  it("leaves normal names alone", () => {
    expect(cleanName("Martin Ødegaard")).toBe("Martin Ødegaard");
    expect(cleanName("Elama Faʻatonu")).toBe("Elama Faʻatonu");
  });
});

describe("looksWrong", () => {
  it("flags non-Latin letters, digits, brackets and all-lowercase names", () => {
    expect(looksWrong("Αrda Güler")).toBe(true);
    expect(looksWrong("Seko 67")).toBe(true);
    expect(looksWrong("el petero martinez")).toBe(true);
    expect(looksWrong("")).toBe(true);
  });
  it("accepts normal names, particles included", () => {
    expect(looksWrong("Virgil van Dijk")).toBe(false);
    expect(looksWrong("Neymar")).toBe(false);
    expect(looksWrong("Elama Faʻatonu")).toBe(false);
  });
});

describe("displayName", () => {
  it("keeps a good name", () => {
    expect(displayName("Arda Turan", undefined)).toEqual({ name: "Arda Turan", why: null });
  });
  it("cleans a fixable name", () => {
    expect(displayName("Αrda Güler", undefined).name).toBe("Arda Güler");
  });
  it("uses API-Football's name when the Wikidata one still looks wrong", () => {
    expect(displayName("el petero martinez", api("Pedro", "Martínez")).name).toBe("Pedro Martínez");
  });
  it("keeps the cleaned name and flags it when nothing better exists", () => {
    const r = displayName("el petero martinez", api("", ""));
    expect(r).toEqual({
      name: "el petero martinez",
      why: "looks wrong, no better name: check by hand",
    });
  });
});
