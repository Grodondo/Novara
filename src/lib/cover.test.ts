import { describe, expect, it } from "vitest";
import { fitWithin } from "./cover";

describe("cover size", () => {
  it("scales a big picture down, keeping its shape", () => {
    expect(fitWithin(4000, 6000)).toEqual({ width: 1067, height: 1600 });
  });

  it("never scales a small picture up", () => {
    expect(fitWithin(600, 900)).toEqual({ width: 600, height: 900 });
  });
});
