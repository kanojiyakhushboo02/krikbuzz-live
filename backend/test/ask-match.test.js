const test = require("node:test");
const assert = require("node:assert/strict");
const { buildDerivedScoreboard } = require("../src/services/derivedScoreboard");
const { ASK_REFUSAL_TEXT, answerMatchQuestion } = require("../src/services/askMatch");

const match = {
  cycle: 1,
  innings: 2,
  status: "live",
  homeTeam: "Harbor Hawks",
  awayTeam: "Valley Vipers",
  result: ""
};

const balls = [
  { sequence: 1, innings: 1, over: 1, ball: 1, runs: 4, extras: 0, extraType: "none", wicket: false, batterName: "Harbor A", bowlerName: "Valley X" },
  { sequence: 2, innings: 1, over: 1, ball: 2, runs: 6, extras: 0, extraType: "none", wicket: false, batterName: "Harbor B", bowlerName: "Valley X" },
  { sequence: 3, innings: 2, over: 1, ball: 1, runs: 3, extras: 0, extraType: "none", wicket: false, batterName: "Valley A", bowlerName: "Harbor X" },
  { sequence: 4, innings: 2, over: 1, ball: 2, runs: 2, extras: 0, extraType: "none", wicket: false, batterName: "Valley A", bowlerName: "Harbor X" },
  { sequence: 5, innings: 2, over: 1, ball: 3, runs: 0, extras: 1, extraType: "wide", wicket: false, batterName: "Valley B", bowlerName: "Harbor X" },
  { sequence: 6, innings: 2, over: 1, ball: 3, runs: 0, extras: 0, extraType: "none", wicket: true, batterName: "Valley B", bowlerName: "Harbor X" },
  { sequence: 7, innings: 2, over: 1, ball: 4, runs: 0, extras: 0, extraType: "none", wicket: false, batterName: "Valley C", bowlerName: "Harbor X" }
];

function answer(question, sourceBalls = balls, activeMatch = match) {
  const scoreboard = buildDerivedScoreboard(
    activeMatch,
    sourceBalls.filter((ball) => ball.innings === activeMatch.innings),
    sourceBalls
  );
  return answerMatchQuestion(question, activeMatch, sourceBalls, scoreboard).answer;
}

test("Ask Match answers requested verified statistics from stored deliveries", () => {
  assert.match(answer("Who is the top scorer?"), /Harbor B \(6\)/);
  assert.match(answer("How many wickets have fallen?"), /Wickets lost: 1/);
  assert.match(answer("What is the run rate?"), /Current run rate: 9/);
  assert.match(answer("Who is the current batter?"), /Current batter: Valley C/);
  assert.match(answer("Who is bowling now?"), /Current bowler: Harbor X/);
  assert.match(answer("How many runs are in the last over?"), /Last over \(1\) runs: 6/);
  assert.match(answer("How many runs are required to win?"), /Runs required to win: 5/);
  assert.match(answer("What is the highest score?"), /Harbor Hawks \(10\)/);
});

test("Ask Match uses the exact refusal for unsupported or unavailable facts", () => {
  assert.equal(answer("What is the weather?"), ASK_REFUSAL_TEXT);
  assert.equal(answer("Who is the current batter?", [], match), ASK_REFUSAL_TEXT);
  assert.equal(answer("How many runs are required to win?", balls, { ...match, innings: 1 }), ASK_REFUSAL_TEXT);
});
