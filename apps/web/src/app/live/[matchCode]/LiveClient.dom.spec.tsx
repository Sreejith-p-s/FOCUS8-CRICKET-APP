import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LiveClient } from "./LiveClient";

type SocketHandler = (...args: unknown[]) => void;

const handlers = new Map<string, SocketHandler>();
const socketEmitMock = vi.fn();
const socketDisconnectMock = vi.fn();
const apiFetchMock = vi.fn();

vi.mock("socket.io-client", () => ({
  io: () => ({
    on: (event: string, cb: SocketHandler) => {
      handlers.set(event, cb);
    },
    emit: (...args: unknown[]) => {
      socketEmitMock(...args);
    },
    disconnect: () => {
      socketDisconnectMock();
    },
  }),
}));

vi.mock("../../../lib/api", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../../lib/api")>();
  return {
    ...original,
    apiFetch: (...args: unknown[]) => apiFetchMock(...args) as Promise<unknown>,
    authOptions: () => ({}),
  };
});

describe("LiveClient realtime sync, duplicate version guard & reconnect states", () => {
  beforeEach(() => {
    handlers.clear();
    socketEmitMock.mockReset();
    socketDisconnectMock.mockReset();
    apiFetchMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("ignores duplicate versions, triggers resync on version gap, and shows disconnected status", async () => {
    apiFetchMock.mockImplementation((path: string) => {
      if (path.endsWith("/scorecard")) return Promise.resolve({ innings: [] });
      if (path.endsWith("/commentary")) return Promise.resolve([]);
      return Promise.resolve({
        matchCode: "FPL-2026-001",
        status: "LIVE",
        version: 1,
        score: 4,
        wickets: 0,
        oversText: "0.1",
      });
    });

    render(<LiveClient matchCode="FPL-2026-001" />);

    await screen.findByText("4/0");
    const callsAfterInitial = apiFetchMock.mock.calls.length;

    act(() => {
      handlers.get("connect")?.();
    });
    await waitFor(() => {
      expect(socketEmitMock).toHaveBeenCalledWith("match:subscribe", {
        matchCode: "FPL-2026-001",
      });
    });

    const callsAfterConnect = apiFetchMock.mock.calls.length;
    expect(callsAfterConnect).toBeGreaterThan(callsAfterInitial);

    // Duplicate version 1 should be ignored (no new refresh or state overwrite)
    act(() => {
      handlers.get("match:score-updated")?.({
        matchCode: "FPL-2026-001",
        version: 1,
        score: 99,
        wickets: 0,
        oversText: "9.9",
      });
    });
    expect(screen.queryByText("99/0")).not.toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledTimes(callsAfterConnect);

    // Version gap 1 -> 3 marks stale and triggers fresh HTTP fetch
    act(() => {
      handlers.get("match:score-updated")?.({
        matchCode: "FPL-2026-001",
        version: 3,
        score: 8,
        wickets: 0,
        oversText: "0.3",
      });
    });
    await waitFor(() => {
      expect(apiFetchMock.mock.calls.length).toBeGreaterThan(callsAfterConnect);
    });

    // Socket disconnect displays explicit fallback banner
    act(() => {
      handlers.get("disconnect")?.();
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      /Live socket disconnected/i,
    );
  });
});
