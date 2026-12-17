import {
  Activity,
  BarChart3,
  ListChecks,
  LogIn,
  PlusCircle,
  Shield,
  Trophy,
  Users,
  Gavel,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: Activity },
  { href: "/matches/create", label: "New Match", icon: PlusCircle },
  { href: "/teams", label: "Teams", icon: Shield },
  { href: "/players", label: "Players", icon: Users },
  { href: "/leaderboard", label: "Leaders", icon: Trophy },
  { href: "/auction", label: "Auction", icon: Gavel },
  { href: "/live/FCS-LCR-001", label: "Live", icon: BarChart3 },
];

export function AppShell({ children }: { children: ReactNode }): ReactNode {
  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" href="/dashboard">
          <span className="brand-mark">
            <ListChecks size={18} aria-hidden />
          </span>
          <span>Cricket Scorer</span>
        </Link>
        <nav className="nav" aria-label="Primary">
          {navItems.map((item) => (
            <Link key={item.href} href={item.href}>
              <item.icon size={16} aria-hidden />
              {item.label}
            </Link>
          ))}
          <Link className="primary" href="/login">
            <LogIn size={16} aria-hidden />
            Login
          </Link>
        </nav>
      </header>
      {children}
    </div>
  );
}
