"use client";

import {
  AUCTION_PLAYERS,
  COUNTDOWN_SECONDS,
  MOTHER_TEAM_LABEL,
  TEAM_META,
  completionChecklist,
  evaluateEligibility,
  formatPoints,
  type AuctionView,
  type TeamId,
} from "@cricket-scorer/auction-core";
import { Gavel, Radio, RotateCcw, Undo2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { useAuctionSession } from "./useAuctionSession";

export function OperatorConsole() {
  const session = useAuctionSession();
  const { view } = session;
  const player = view.currentPlayer;
  const [seconds, setSeconds] = useState(COUNTDOWN_SECONDS);

  useEffect(() => {
    if (!view.record.live.currentBidder || view.record.live.rtmOpen) {
      setSeconds(COUNTDOWN_SECONDS);
      return;
    }
    setSeconds(COUNTDOWN_SECONDS);
    const timer = window.setInterval(() => {
      setSeconds((value) => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [
    view.record.live.currentBid,
    view.record.live.currentBidder,
    view.record.live.rtmOpen,
  ]);

  const checklist = useMemo(
    () => (view.isComplete ? completionChecklist(view) : []),
    [view],
  );

  return (
    <main className="auction-page">
      <div className="page-header">
        <div>
          <p className="eyebrow">Cricket Auction 2026</p>
          <h1>Operator desk</h1>
          <p className="muted">
            Official no-demand catalog. Purse, pots, RTM, and Rule 13 are
            enforced by the auction engine.
          </p>
        </div>
        <div className="toolbar">
          <Link className="button" href="/auction/live">
            <Radio size={16} aria-hidden />
            Presentation
          </Link>
          <button className="button" type="button" onClick={session.clearBid}>
            Clear bid
          </button>
          <button className="button" type="button" onClick={session.undo}>
            <Undo2 size={16} aria-hidden />
            Undo sale
          </button>
          <button
            className="button danger"
            type="button"
            onClick={session.reset}
          >
            <RotateCcw size={16} aria-hidden />
            Reset
          </button>
        </div>
      </div>

      {session.error ? <p className="issue">{session.error}</p> : null}

      <section className="auction-hero">
        <article className="panel auction-player">
          {player ? (
            <>
              <p className="eyebrow">
                Lot {player.lot} · Round {player.round} · Pot {player.pot}
              </p>
              <h1>{player.name}</h1>
              <div className="auction-meta">
                <span className="chip">
                  Mother: {MOTHER_TEAM_LABEL[player.motherTeam]}
                </span>
                {player.keyRtmTeam ? (
                  <span className="chip rtm">
                    Key RTM · {TEAM_META[player.keyRtmTeam].name}
                  </span>
                ) : (
                  <span className="chip">No RTM</span>
                )}
                <span className="chip">
                  {view.record.sales.length} / 45 sold
                </span>
              </div>
              <p className="muted">Current bid</p>
              <div className="bid-value">
                {view.record.live.currentBid > 0
                  ? formatPoints(view.record.live.currentBid)
                  : "2,000"}
              </div>
              <p className="muted">
                {view.record.live.currentBidder
                  ? `Highest: ${TEAM_META[view.record.live.currentBidder].name}`
                  : "Waiting for the opening bid"}
              </p>
              {view.record.live.currentBidder && !view.record.live.rtmOpen ? (
                <p className="countdown">Countdown {seconds}s</p>
              ) : null}
              {view.record.live.rtmOpen && view.rtmTeam ? (
                <div className="toolbar" style={{ marginTop: 16 }}>
                  <p className="muted" style={{ width: "100%" }}>
                    RTM window for {TEAM_META[view.rtmTeam].name}. Match at{" "}
                    {formatPoints(view.record.live.currentBid)} or pass.
                  </p>
                  <button
                    className="button primary"
                    type="button"
                    onClick={session.rtmMatch}
                  >
                    Match RTM
                  </button>
                  <button
                    className="button"
                    type="button"
                    onClick={session.rtmPass}
                  >
                    Pass
                  </button>
                </div>
              ) : (
                <div className="toolbar" style={{ marginTop: 16 }}>
                  <button
                    className="button primary"
                    type="button"
                    onClick={session.sold}
                  >
                    <Gavel size={16} aria-hidden />
                    {view.rtmEligible ? "Going — offer RTM" : "Sold"}
                  </button>
                  <button
                    className="button"
                    type="button"
                    onClick={session.noBid}
                  >
                    No bid at 2,000
                  </button>
                </div>
              )}
            </>
          ) : (
            <>
              <h1>Auction complete</h1>
              {checklist.length === 0 ? (
                <p className="muted">
                  All squads are valid under the official rules.
                </p>
              ) : (
                checklist.map((item) => (
                  <p className="issue" key={item}>
                    {item}
                  </p>
                ))
              )}
            </>
          )}
        </article>
        <article className="panel">
          <h2>Team purses</h2>
          <table className="table">
            <thead>
              <tr>
                <th>Team</th>
                <th>Bought</th>
                <th>Left</th>
                <th>Max bid</th>
              </tr>
            </thead>
            <tbody>
              {view.standings.map((team) => (
                <tr key={team.id}>
                  <td>
                    {team.name}
                    <div className="muted">
                      {team.potCounts.A}/{team.potCounts.B}/{team.potCounts.C} ·
                      mother {team.motherTeamPurchases}/4
                      {team.rtmUsed ? " · RTM used" : ""}
                    </div>
                  </td>
                  <td>{team.purchased}/9</td>
                  <td>{formatPoints(team.remaining)}</td>
                  <td>{formatPoints(Math.max(0, team.maxAffordableBid))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </article>
      </section>

      <section className="team-grid">
        {view.standings.map((team) => (
          <TeamBidButton
            key={team.id}
            view={view}
            teamId={team.id}
            onBid={session.bid}
          />
        ))}
      </section>

      <section className="panel auction-log-wrap">
        <h2>Call and sale log</h2>
        <SaleLog view={view} />
      </section>
    </main>
  );
}

function TeamBidButton({
  view,
  teamId,
  onBid,
}: {
  view: AuctionView;
  teamId: TeamId;
  onBid: (teamId: TeamId) => void;
}) {
  const team = view.standings.find((item) => item.id === teamId);
  const amount = view.nextValidBid ?? 2000;
  const eligibility = view.currentPlayer
    ? evaluateEligibility(view, teamId, amount, { asRtm: false })
    : { ok: false, reasons: ["Auction complete"] };
  if (!team) {
    return null;
  }
  return (
    <button
      className="button team-bid"
      type="button"
      disabled={!eligibility.ok}
      onClick={() => onBid(teamId)}
      style={{ borderLeftColor: TEAM_META[teamId].color }}
      title={eligibility.reasons.join(". ")}
    >
      <strong>{team.name}</strong>
      <span>{team.owner}</span>
      <span>Bid {formatPoints(amount)}</span>
      <span className="muted">
        {eligibility.ok ? "Eligible" : eligibility.reasons[0]}
      </span>
    </button>
  );
}

function SaleLog({ view }: { view: AuctionView }) {
  const salesByLot = new Map(view.record.sales.map((sale) => [sale.lot, sale]));
  return (
    <table className="table">
      <thead>
        <tr>
          <th>Lot</th>
          <th>Player</th>
          <th>Pot</th>
          <th>Mother</th>
          <th>Buyer</th>
          <th>Points</th>
          <th>RTM</th>
        </tr>
      </thead>
      <tbody>
        {AUCTION_PLAYERS.map((player) => {
          const sale = salesByLot.get(player.lot);
          const current = view.currentPlayer?.lot === player.lot;
          return (
            <tr
              key={player.id}
              style={current ? { background: "var(--field)" } : undefined}
            >
              <td>{player.lot}</td>
              <td>
                {player.name}
                {player.keyRtmTeam ? " · Key" : ""}
              </td>
              <td>
                {player.round}/{player.pot}
              </td>
              <td>{MOTHER_TEAM_LABEL[player.motherTeam]}</td>
              <td>
                {sale
                  ? TEAM_META[sale.winningTeam].name
                  : current
                    ? "On the block"
                    : ""}
              </td>
              <td>{sale ? formatPoints(sale.salePoints) : ""}</td>
              <td>{sale ? (sale.rtmUsed ? "Yes" : "No") : ""}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
