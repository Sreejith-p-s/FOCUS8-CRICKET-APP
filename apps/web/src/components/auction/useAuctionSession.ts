"use client";

import {
  allocateNoBid,
  buildAuctionView,
  clearLiveBid,
  confirmSale,
  createAuctionRecord,
  declineRtm,
  matchRtm,
  placeMinimumBid,
  resetAuction,
  undoLastSale,
  type AuctionRecord,
  type AuctionView,
  type TeamId,
} from "@cricket-scorer/auction-core";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  AUCTION_CHANNEL,
  loadAuctionRecord,
  saveAuctionRecord,
} from "../../lib/auction-storage";

export function useAuctionSession(): {
  view: AuctionView;
  error: string | null;
  apply: (next: AuctionRecord) => void;
  bid: (teamId: TeamId) => void;
  sold: () => void;
  rtmMatch: () => void;
  rtmPass: () => void;
  noBid: () => void;
  undo: () => void;
  clearBid: () => void;
  reset: () => void;
} {
  const [record, setRecord] = useState<AuctionRecord>(createAuctionRecord);
  const [error, setError] = useState<string | null>(null);

  const persist = useCallback((next: AuctionRecord) => {
    setRecord(next);
    saveAuctionRecord(next);
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel(AUCTION_CHANNEL);
      channel.postMessage(next);
      channel.close();
    }
  }, []);

  useEffect(() => {
    setRecord(loadAuctionRecord());
    const onStorage = (event: StorageEvent) => {
      if (event.key !== "focus-auction-2026" || !event.newValue) {
        return;
      }
      setRecord(loadAuctionRecord());
    };
    const onLocal = () => setRecord(loadAuctionRecord());
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus-auction-updated", onLocal);
    const channel =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel(AUCTION_CHANNEL);
    channel?.addEventListener(
      "message",
      (event: MessageEvent<AuctionRecord>) => {
        setRecord(event.data);
      },
    );
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus-auction-updated", onLocal);
      channel?.close();
    };
  }, []);

  const run = useCallback(
    (
      result:
        { ok: true; record: AuctionRecord } | { ok: false; error: string },
    ) => {
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError(null);
      persist(result.record);
    },
    [persist],
  );

  const view = useMemo(() => buildAuctionView(record), [record]);

  return {
    view,
    error,
    apply: persist,
    bid: (teamId) => run(placeMinimumBid(record, teamId)),
    sold: () => run(confirmSale(record)),
    rtmMatch: () => run(matchRtm(record)),
    rtmPass: () => run(declineRtm(record)),
    noBid: () => run(allocateNoBid(record)),
    undo: () => run(undoLastSale(record)),
    clearBid: () => {
      setError(null);
      persist(clearLiveBid(record));
    },
    reset: () => {
      if (
        typeof window !== "undefined" &&
        !window.confirm("Reset the entire auction log?")
      ) {
        return;
      }
      setError(null);
      persist(resetAuction());
    },
  };
}
