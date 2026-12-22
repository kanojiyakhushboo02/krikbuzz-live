const MAX_OVERS_PER_INNINGS = 20;

function isLegalDelivery(event) {
  return !["wide", "no-ball"].includes(event.extraType);
}

function getBatterRuns(event) {
  return event.batterRuns ?? event.runs ?? 0;
}

function getTotalRuns(event) {
  if (event.totalRuns !== undefined) return event.totalRuns;
  if (event.batterRuns !== undefined) return event.runs;
  return (event.runs || 0) + (event.extras || 0);
}

function applyBall(score, event) {
  const next = {
    runs: score.runs + getTotalRuns(event),
    wickets: score.wickets + (event.wicket ? 1 : 0),
    legalBalls: score.legalBalls + (isLegalDelivery(event) ? 1 : 0)
  };
  return next;
}

function formatOvers(legalBalls) {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

const PREDICTION_BUCKETS = ["0-5", "6-10", "11+"];

function getRunsBucket(runs) {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
}

function scorePrediction(prediction, actualRuns) {
  const predictedIndex = PREDICTION_BUCKETS.indexOf(prediction.bucket);
  const actualIndex = PREDICTION_BUCKETS.indexOf(getRunsBucket(actualRuns));
  if (predictedIndex < 0) return 0;
  const difference = Math.abs(predictedIndex - actualIndex);
  return difference === 0 ? 10 : difference === 1 ? 3 : 0;
}

module.exports = {
  MAX_OVERS_PER_INNINGS,
  PREDICTION_BUCKETS,
  applyBall,
  formatOvers,
  getBatterRuns,
  getRunsBucket,
  getTotalRuns,
  isLegalDelivery,
  scorePrediction
};
