"use client";

import {
  MOTHER_TEAM_LABEL,
  TEAM_META,
  formatPoints,
  playerById,
} from "@cricket-scorer/auction-core";

import { useAuctionSession } from "./useAuctionSession";

export function LiveBoard() {
  const { view } = useAuctionSession();
  const player = view.currentPlayer;
  const lastSales = [...view.record.sales].slice(-4).reverse();

  return (
    <main className="live-shell">
      <div className="live-top">
        <div>
          <p className="eyebrow">FOCUS Cricket Auction 2026</p>
          <p className="muted">{view.record.sales.length} of 45 sold</p>
        </div>
        <p className="muted">Live presentation</p>
      </div>
      <section className="live-player">
        {player ? (
          <>
            <p className="muted">
              Lot {player.lot} · Round {player.round} · Pot {player.pot} ·{" "}
              {MOTHER_TEAM_LABEL[player.motherTeam]}
              {player.keyRtmTeam ? " · Key RTM" : ""}
            </p>
            <h1>{player.name}</h1>
            <div className="live-bid">
              {view.record.live.currentBid > 0
                ? formatPoints(view.record.live.currentBid)
                : "2,000"}
            </div>
            <p className="muted">
              {view.record.live.rtmOpen && view.rtmTeam
                ? `RTM offered to ${TEAM_META[view.rtmTeam].name}`
                : view.record.live.currentBidder
                  ? `Highest bidder ${TEAM_META[view.record.live.currentBidder].name}`
                  : "Opening at base price"}
            </p>
          </>
        ) : (
          <h1>Auction complete</h1>
        )}
      </section>
      <section className="live-teams">
        {view.standings.map((team) => (
          <article
            className={
              view.record.live.currentBidder === team.id
                ? "live-team active"
                : "live-team"
            }
            key={team.id}
          >
            <strong>{team.name}</strong>
            <div className="live-bid" style={{ fontSize: "2rem" }}>
              {formatPoints(team.remaining)}
            </div>
            <p className="muted">
              {team.purchased}/9 · pots {team.potCounts.A}/{team.potCounts.B}/
              {team.potCounts.C}
            </p>
          </article>
        ))}
      </section>
      <section style={{ marginTop: 28 }}>
        <p className="muted">Recent sales</p>
        {lastSales.map((sale) => {
          const soldPlayer = playerById(sale.playerId);
          return (
            <p key={sale.lot}>
              {soldPlayer.name}: {TEAM_META[sale.winningTeam].name} ·{" "}
              {formatPoints(sale.salePoints)}
              {sale.rtmUsed ? " · RTM" : ""}
            </p>
          );
        })}
      </section>
    </main>
  );
}
