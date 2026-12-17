import { use } from "react";

import { AppShell } from "../../../components/AppShell";
import { PlayerProfileClient } from "../../../components/players/PlayerProfileClient";

export default function PlayerPage({
  params,
}: {
  params: Promise<{ playerId: string }>;
}) {
  const { playerId: rawPlayerId } = use(params);
  const playerId = decodeURIComponent(rawPlayerId);

  return (
    <AppShell>
      <PlayerProfileClient playerId={playerId} />
    </AppShell>
  );
}
