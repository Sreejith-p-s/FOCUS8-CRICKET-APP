import { AppShell } from "../../components/AppShell";

const rows = [
  ["Most runs", "Rahul Sharma", "0"],
  ["Highest score", "Ajay Kumar", "0"],
  ["Most wickets", "Kiran Rao", "0"],
  ["Most sixes", "Suresh Nair", "0"],
];

export default function LeaderboardPage() {
  return (
    <AppShell>
      <main className="page stack">
        <div className="page-header">
          <div>
            <p className="eyebrow">Legacy stats</p>
            <h1>Leaderboard</h1>
          </div>
        </div>
        <section className="panel">
          <table className="table">
            <thead>
              <tr>
                <th>Board</th>
                <th>Player</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([board, player, value]) => (
                <tr key={board}>
                  <td>{board}</td>
                  <td>{player}</td>
                  <td>{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </main>
    </AppShell>
  );
}
