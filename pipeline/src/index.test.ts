import { describe, expect, it } from "vitest";
import { pipelineInfo } from "./index";

describe("pipeline", () => {
  it("can import the engine", () => {
    expect(pipelineInfo()).toContain("engine");
  });
});
