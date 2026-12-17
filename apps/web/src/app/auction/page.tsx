import { AppShell } from "../../components/AppShell";
import { OperatorConsole } from "../../components/auction/OperatorConsole";

import "./auction.css";

export default function AuctionPage() {
  return (
    <AppShell>
      <OperatorConsole />
    </AppShell>
  );
}
