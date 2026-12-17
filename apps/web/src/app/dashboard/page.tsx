import { CalendarDays, Gavel, Radio, Shield, Trophy } from "lucide-react";
import Link from "next/link";

import { AppShell } from "../../components/AppShell";

const cards = [
  {
    href: "/matches/create",
    label: "Create match",
    value: "New",
    icon: CalendarDays,
  },
  {
    href: "/live/FCS-LCR-001",
    label: "Live room",
    value: "Public",
    icon: Radio,
  },
  { href: "/teams", label: "Teams", value: "Manage", icon: Shield },
  { href: "/leaderboard", label: "Leaderboard", value: "Stats", icon: Trophy },
  {
    href: "/auction",
    label: "2026 auction desk",
    value: "Auction",
    icon: Gavel,
  },
];

export default function DashboardPage() {
  return (
    <AppShell>
      <main className="page">
        <div className="page-header">
          <div>
            <p className="eyebrow">Match control</p>
            <h1>Dashboard</h1>
            <p className="muted">
              Create, score, share, and review local matches.
            </p>
          </div>
        </div>
        <section className="grid">
          {cards.map((card) => (
            <Link className="card" href={card.href} key={card.href}>
              <card.icon size={22} aria-hidden />
              <h2>{card.value}</h2>
              <p className="muted">{card.label}</p>
            </Link>
          ))}
        </section>
      </main>
    </AppShell>
  );
}
