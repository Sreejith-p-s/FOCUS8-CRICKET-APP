type Batter = {
  playerId: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
};

type Bowler = {
  playerId: string;
  overs: string;
  runs: number;
  wickets: number;
  economy: number;
};

export function BattingScorecard({ batters }: { batters: Batter[] }) {
  return (
    <section className="panel">
      <h2>Batting</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Batter</th>
            <th>R</th>
            <th>B</th>
            <th>4s</th>
            <th>6s</th>
            <th>SR</th>
          </tr>
        </thead>
        <tbody>
          {batters.map((batter) => (
            <tr key={batter.playerId}>
              <td>{batter.playerId}</td>
              <td>{batter.runs}</td>
              <td>{batter.balls}</td>
              <td>{batter.fours}</td>
              <td>{batter.sixes}</td>
              <td>{batter.strikeRate}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function BowlingScorecard({ bowlers }: { bowlers: Bowler[] }) {
  return (
    <section className="panel">
      <h2>Bowling</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Bowler</th>
            <th>O</th>
            <th>R</th>
            <th>W</th>
            <th>Econ</th>
          </tr>
        </thead>
        <tbody>
          {bowlers.map((bowler) => (
            <tr key={bowler.playerId}>
              <td>{bowler.playerId}</td>
              <td>{bowler.overs}</td>
              <td>{bowler.runs}</td>
              <td>{bowler.wickets}</td>
              <td>{bowler.economy}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
