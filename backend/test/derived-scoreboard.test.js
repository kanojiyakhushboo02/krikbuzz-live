const test = require("node:test");
const assert = require("node:assert/strict");
const { buildDerivedScoreboard } = require("../src/services/derivedScoreboard");

test("derived scoreboard aggregates stored batter, bowling, extras, and innings figures", () => {
  const balls = [
    { innings: 1, runs: 1, extras: 0, extraType: "none", wicket: false, batterName: "Batter A", bowlerName: "Bowler X" },
    { innings: 1, runs: 0, extras: 1, extraType: "wide", wicket: false, batterName: "Batter A", bowlerName: "Bowler X" },
    { innings: 1, runs: 1, extras: 1, extraType: "no-ball", wicket: false, batterName: "Batter A", bowlerName: "Bowler X" },
    { innings: 1, runs: 0, extras: 1, extraType: "bye", wicket: false, batterName: "Batter A", bowlerName: "Bowler X" },
    { innings: 2, runs: 2, extras: 0, extraType: "none", wicket: false, batterName: "Batter B", bowlerName: "Bowler Y" }
  ];
  const scoreboard = buildDerivedScoreboard({ cycle: 1, innings: 1 }, balls.slice(0, 4), balls);

  assert.deepEqual(scoreboard.score, { runs: 5, wickets: 0, legalBalls: 2, overs: "0.2", runRate: 15 });
  assert.equal(scoreboard.totalRuns, 7);
  assert.equal(scoreboard.runRate, 15);
  assert.deepEqual(scoreboard.extras, { wides: 1, noBalls: 1, byes: 1, legByes: 0, total: 3 });
  assert.deepEqual(scoreboard.batters[0], {
    name: "Batter A",
    runs: 2,
    balls: 3,
    strikeRate: 66.67
  });
  assert.equal(scoreboard.bowlers[0].runsConceded, 4);
  assert.equal(scoreboard.bowlers[0].legalBalls, 2);
  assert.equal(scoreboard.bowlers[0].economy, 12);
});
