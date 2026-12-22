import { afterEach, describe, expect, it, vi } from "vitest";

import { DEBUG_MODE_KEY, readDebugMode } from "./debug-mode";

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("readDebugMode", () => {
  it("is off and leaves the key behind on the first read", () => {
    expect(readDebugMode()).toBe(false);
    expect(window.localStorage.getItem(DEBUG_MODE_KEY)).toBe("false");
  });

  it("is on once the value is changed to true", () => {
    window.localStorage.setItem(DEBUG_MODE_KEY, "true");
    expect(readDebugMode()).toBe(true);
    expect(window.localStorage.getItem(DEBUG_MODE_KEY)).toBe("true");
  });

  it("stays off for any other value, and does not rewrite it", () => {
    window.localStorage.setItem(DEBUG_MODE_KEY, "1");
    expect(readDebugMode()).toBe(false);
    expect(window.localStorage.getItem(DEBUG_MODE_KEY)).toBe("1");
  });

  it("stays off when the storage cannot be read", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(readDebugMode()).toBe(false);
  });
});
