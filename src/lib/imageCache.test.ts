import { describe, expect, it, vi } from "vitest";
import { forgetImage, imageCache, imageVersion, subscribeImages } from "./imageCache";

describe("imageCache", () => {
  it("drops a replaced picture and anything inside a folder, and says so", () => {
    const seen = vi.fn();
    const stop = subscribeImages(seen);
    imageCache.set("C:/b|Characters/Ann/Portrait.png", Promise.resolve("blob:old"));
    imageCache.set("C:/b|Characters/Ann/Other.png", Promise.resolve("blob:other"));
    imageCache.set("C:/b|Characters/Anna/Portrait.png", Promise.resolve("blob:anna"));
    const before = imageVersion();

    forgetImage("C:/b", "Characters/Ann/Portrait.png");
    expect(imageCache.has("C:/b|Characters/Ann/Portrait.png")).toBe(false);
    expect(imageCache.has("C:/b|Characters/Ann/Other.png")).toBe(true);
    expect(imageVersion()).toBe(before + 1);

    forgetImage("C:/b", "Characters/Ann");
    expect(imageCache.has("C:/b|Characters/Ann/Other.png")).toBe(false);
    expect(imageCache.has("C:/b|Characters/Anna/Portrait.png")).toBe(true);

    forgetImage("C:/b", "Nothing/here.png");
    expect(imageVersion()).toBe(before + 2);
    expect(seen).toHaveBeenCalledTimes(2);
    stop();
  });
});
