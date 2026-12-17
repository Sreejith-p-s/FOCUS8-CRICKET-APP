import { expect, test } from "@playwright/test";

const API_URL = process.env.API_BASE_URL ?? "http://localhost:4000/api/v1";
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? "admin@cricketscorer.local";
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "Admin123!";
const SCORER_EMAIL =
  process.env.E2E_SCORER_EMAIL ?? "scorer@cricketscorer.local";
const SCORER_PASSWORD = process.env.E2E_SCORER_PASSWORD ?? "Scorer123!";

test.describe("Scorer & anonymous viewer browser E2E", () => {
  test("scorer logs in, records 4 + wide + undo, and anonymous viewer syncs live scoreboard", async ({
    browser,
    request,
  }) => {
    const adminLogin = await request.post(`${API_URL}/auth/login`, {
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    expect(adminLogin.ok()).toBe(true);
    const adminBody = (await adminLogin.json()) as {
      tokens: { accessToken: string };
    };
    const adminHeaders = {
      Authorization: `Bearer ${adminBody.tokens.accessToken}`,
    };

    const scorerLogin = await request.post(`${API_URL}/auth/login`, {
      data: { email: SCORER_EMAIL, password: SCORER_PASSWORD },
    });
    expect(scorerLogin.ok()).toBe(true);
    const scorerBody = (await scorerLogin.json()) as {
      user: { id: string };
    };

    // Create isolated E2E teams, players, and match so persistent local dev fixtures stay untouched
    const suffix = Date.now().toString().slice(-6);
    const teamARes = await request.post(`${API_URL}/teams`, {
      headers: adminHeaders,
      data: { name: `E2E Alpha ${suffix}`, shortName: "E2A" },
    });
    expect(teamARes.ok()).toBe(true);
    const teamA = (await teamARes.json()) as { id: string };

    const teamBRes = await request.post(`${API_URL}/teams`, {
      headers: adminHeaders,
      data: { name: `E2E Beta ${suffix}`, shortName: "E2B" },
    });
    expect(teamBRes.ok()).toBe(true);
    const teamB = (await teamBRes.json()) as { id: string };

    const createPlayer = async (name: string) => {
      const res = await request.post(`${API_URL}/players`, {
        headers: adminHeaders,
        data: { name },
      });
      expect(res.ok()).toBe(true);
      return ((await res.json()) as { id: string }).id;
    };

    const p1 = await createPlayer(`E2E Striker ${suffix}`);
    const p2 = await createPlayer(`E2E NonStriker ${suffix}`);
    const b1 = await createPlayer(`E2E Bowler ${suffix}`);
    const b2 = await createPlayer(`E2E Fielder ${suffix}`);

    for (const [teamId, playerId] of [
      [teamA.id, p1],
      [teamA.id, p2],
      [teamB.id, b1],
      [teamB.id, b2],
    ] as const) {
      const addRes = await request.post(`${API_URL}/teams/${teamId}/players`, {
        headers: adminHeaders,
        data: { playerId },
      });
      expect(addRes.ok()).toBe(true);
    }

    const matchRes = await request.post(`${API_URL}/matches`, {
      headers: adminHeaders,
      data: {
        teamAId: teamA.id,
        teamBId: teamB.id,
        overs: 7,
        matchType: "FRIENDLY",
        rulesProfile: {
          ballsPerOver: 6,
          maxOvers: 7,
          playersPerSide: 8,
          widePenalty: 1,
          noBallPenalty: 1,
          freeHitEnabled: true,
        },
      },
    });
    expect(matchRes.ok()).toBe(true);
    const match = (await matchRes.json()) as { id: string; matchCode: string };

    const xiRes = await request.post(
      `${API_URL}/matches/${match.id}/playing-xi`,
      {
        headers: adminHeaders,
        data: {
          players: [
            { playerId: p1, teamId: teamA.id },
            { playerId: p2, teamId: teamA.id },
            { playerId: b1, teamId: teamB.id },
            { playerId: b2, teamId: teamB.id },
          ],
        },
      },
    );
    expect(xiRes.ok()).toBe(true);

    const tossRes = await request.post(`${API_URL}/matches/${match.id}/toss`, {
      headers: adminHeaders,
      data: { tossWinnerId: teamA.id, tossDecision: "BAT" },
    });
    expect(tossRes.ok()).toBe(true);

    const scorerAssignRes = await request.post(
      `${API_URL}/matches/${match.id}/assign-scorer`,
      {
        headers: adminHeaders,
        data: { scorerId: scorerBody.user.id },
      },
    );
    expect(scorerAssignRes.ok()).toBe(true);

    const startRes = await request.post(
      `${API_URL}/matches/${match.id}/start`,
      {
        headers: adminHeaders,
        data: {},
      },
    );
    expect(startRes.ok()).toBe(true);

    // Session 1: Scorer browser
    const scorerContext = await browser.newContext();
    const scorerPage = await scorerContext.newPage();
    await scorerPage.goto("/login");
    await scorerPage.getByRole("button", { name: "Password Sign in" }).click();
    await scorerPage.getByLabel("Email").fill(SCORER_EMAIL);
    await scorerPage.getByLabel("Password").fill(SCORER_PASSWORD);
    await scorerPage
      .getByRole("button", { name: "Sign in", exact: true })
      .click();
    await scorerPage.waitForURL("**/dashboard");

    await scorerPage.goto(`/matches/${match.id}/score`);
    await expect(scorerPage.getByText("0/0", { exact: true })).toBeVisible();
    await scorerPage.getByLabel(/^Striker/i).selectOption(p1);
    await scorerPage.getByLabel(/^Non-striker/i).selectOption(p2);
    await scorerPage.getByLabel(/^Bowler/i).selectOption(b1);

    // Session 2: Separate Anonymous Viewer browser (no auth tokens)
    const viewerContext = await browser.newContext();
    const viewerPage = await viewerContext.newPage();
    await viewerPage.goto(`/live/${match.matchCode}`);
    await expect(viewerPage.getByText("0/0", { exact: true })).toBeVisible();
    await expect(viewerPage.getByRole("button", { name: "Undo" })).toHaveCount(
      0,
    );

    // Scorer records 4 runs
    await scorerPage.getByRole("button", { name: "4", exact: true }).click();
    await expect(scorerPage.getByText("4/0", { exact: true })).toBeVisible();
    await expect(viewerPage.getByText("4/0", { exact: true })).toBeVisible({
      timeout: 10_000,
    });

    // Scorer records 1-run wide
    await scorerPage.getByRole("button", { name: "Extras" }).click();
    await scorerPage.getByRole("button", { name: "Submit Extra" }).click();
    await expect(scorerPage.getByText("5/0", { exact: true })).toBeVisible();
    await expect(viewerPage.getByText("5/0", { exact: true })).toBeVisible({
      timeout: 10_000,
    });

    // Scorer clicks Undo -> rebuilds to 4/0
    await scorerPage.getByRole("button", { name: "Undo" }).click();
    await expect(scorerPage.getByText("4/0", { exact: true })).toBeVisible();
    await expect(viewerPage.getByText("4/0", { exact: true })).toBeVisible({
      timeout: 10_000,
    });

    // 1st innings all-out (1 of 2 batters dismissed, 0 left) -> auto INNINGS_BREAK
    await scorerPage.getByRole("button", { name: "Wicket" }).click();
    await scorerPage.getByRole("button", { name: "Submit Wicket" }).click();
    await expect(scorerPage.getByText("INNINGS_BREAK")).toBeVisible();

    // Start 2nd innings chase via lifecycle page, then all-out ends the game automatically
    await scorerPage
      .getByRole("link", { name: /Manage Match Lifecycle/i })
      .click();
    await scorerPage
      .getByRole("button", { name: "Start Second Innings (Chase)" })
      .click();
    await scorerPage.goto(`/matches/${match.id}/score`);
    await expect(scorerPage.getByText("0/0", { exact: true })).toBeVisible();
    await scorerPage.getByLabel(/^Striker/i).selectOption(b1);
    await scorerPage.getByLabel(/^Non-striker/i).selectOption(b2);
    await scorerPage.getByLabel(/^Bowler/i).selectOption(p1);

    await scorerPage.getByRole("button", { name: "Wicket" }).click();
    await scorerPage.getByRole("button", { name: "Submit Wicket" }).click();

    await expect(scorerPage.getByText("COMPLETED")).toBeVisible();
    await expect(scorerPage.getByText(/won by 4 runs/i)).toBeVisible();
    await expect(viewerPage.getByText(/won by 4 runs/i)).toBeVisible({
      timeout: 10_000,
    });

    // Verify Player Legacy profile renders real completed stats & scorecard link
    await scorerPage.goto(`/players/${p1}`);
    await expect(
      scorerPage.getByRole("heading", { name: `E2E Striker ${suffix}` }),
    ).toBeVisible();
    await expect(
      scorerPage.getByRole("link", { name: "View Scorecard" }),
    ).toHaveAttribute("href", `/live/${match.matchCode}`);

    await scorerContext.close();
    await viewerContext.close();
  });
});
