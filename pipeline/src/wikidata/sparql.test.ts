import { describe, expect, it } from "vitest";
import { chunk, entityId, isItemId, list, val } from "./sparql";

describe("sparql helpers", () => {
  it("entityId strips the entity URI", () => {
    expect(entityId("http://www.wikidata.org/entity/Q42")).toBe("Q42");
    expect(entityId("plain")).toBe("plain");
  });

  it("val and list read bindings", () => {
    const b = {
      a: { type: "literal", value: "x" },
      e: { type: "literal", value: "" },
      l: { type: "literal", value: "Q1|Q2" },
    };
    expect(val(b, "a")).toBe("x");
    expect(val(b, "e")).toBeUndefined();
    expect(val(b, "missing")).toBeUndefined();
    expect(list(b, "l")).toEqual(["Q1", "Q2"]);
    expect(list(b, "e")).toEqual([]);
  });

  it("isItemId accepts only plain item ids", () => {
    expect(isItemId("Q42")).toBe(true);
    expect(isItemId(".well-known/genid/abc123")).toBe(false);
    expect(isItemId("P54")).toBe(false);
  });

  it("chunk splits a list", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 3)).toEqual([]);
  });
});
