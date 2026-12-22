const test = require("node:test");
const assert = require("node:assert/strict");
const {
  MAX_OVERS_PER_INNINGS,
  applyBall,
  formatOvers,
  getRunsBucket,
  isLegalDelivery,
  scorePrediction
} = require("../src/services/scoreboard");

test("scoreboard adds batter runs and extras while counting only legal deliveries", () => {
  const score = { runs: 9, wickets: 1, legalBalls: 5 };
  assert.deepEqual(applyBall(score, { runs: 2, extras: 0, wicket: true }), {
    runs: 11,
    wickets: 2,
    legalBalls: 6
  });
  assert.deepEqual(applyBall(score, { runs: 0, extras: 1, extraType: "wide", wicket: false }), {
    runs: 10,
    wickets: 1,
    legalBalls: 5
  });
  assert.deepEqual(applyBall(score, { runs: 1, extras: 1, extraType: "no-ball", wicket: false }), {
    runs: 11,
    wickets: 1,
    legalBalls: 5
  });
  assert.deepEqual(applyBall(score, { runs: 0, extras: 1, extraType: "bye", wicket: false }), {
    runs: 10,
    wickets: 1,
    legalBalls: 6
  });
  assert.equal(MAX_OVERS_PER_INNINGS, 20);
  assert.equal(isLegalDelivery({ extraType: "wide" }), false);
  assert.equal(isLegalDelivery({ extraType: "no-ball" }), false);
  assert.equal(isLegalDelivery({ extraType: "leg-bye" }), true);
  assert.equal(formatOvers(14), "2.2");
});

test("over bucket predictions award 10 for exact and 3 for adjacent buckets", () => {
  assert.equal(getRunsBucket(5), "0-5");
  assert.equal(getRunsBucket(10), "6-10");
  assert.equal(getRunsBucket(11), "11+");
  assert.equal(scorePrediction({ bucket: "6-10" }, 8), 10);
  assert.equal(scorePrediction({ bucket: "0-5" }, 8), 3);
  assert.equal(scorePrediction({ bucket: "11+" }, 8), 3);
  assert.equal(scorePrediction({ bucket: "11+" }, 5), 0);
});
