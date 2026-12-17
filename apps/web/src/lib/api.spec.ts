import { afterEach, describe, expect, it, vi } from "vitest";

import {
  API_BASE_URL,
  apiFetch,
  authOptions,
  getStoredToken,
  storeTokens,
} from "./api";

const originalFetch = globalThis.fetch;
const originalWindow = globalThis.window;

afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.window = originalWindow;
  vi.restoreAllMocks();
});

describe("web api client helpers", () => {
  it("attaches JSON and Bearer Authorization header in apiFetch and parses JSON response", async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ id: "match_1" }),
      } as Response),
    );
    globalThis.fetch = fetchMock;

    const res = await apiFetch<{ id: string }>("/matches", {
      method: "POST",
      token: "jwt-123",
      body: JSON.stringify({ overs: 7 }),
    });

    expect(res).toEqual({ id: "match_1" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const call = fetchMock.mock.calls[0];
    expect(call?.[0]).toBe(`${API_BASE_URL}/matches`);
    const headers = call?.[1]?.headers as Headers;
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(headers.get("Authorization")).toBe("Bearer jwt-123");
    expect(call?.[1]?.cache).toBe("no-store");
  });

  it("throws structured ApiError when response is not ok", async () => {
    globalThis.fetch = vi.fn(() =>
      Promise.resolve({
        ok: false,
        status: 403,
        statusText: "Forbidden",
        text: () => Promise.resolve("Private match"),
      } as Response),
    );

    await expect(apiFetch("/live/PRIVATE-1")).rejects.toMatchObject({
      message: "Private match",
      status: 403,
    });
  });

  it("stores and reads tokens from window.localStorage safely", () => {
    expect(getStoredToken()).toBeNull();
    expect(authOptions()).toEqual({});

    const store = new Map<string, string>();
    Object.defineProperty(globalThis, "window", {
      value: {
        localStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, value: string) => {
            store.set(key, value);
          },
        },
      },
      configurable: true,
    });

    storeTokens({ accessToken: "acc-1", refreshToken: "ref-1" });
    expect(getStoredToken()).toBe("acc-1");
    expect(store.get("refreshToken")).toBe("ref-1");
    expect(authOptions()).toEqual({ token: "acc-1" });
  });
});
