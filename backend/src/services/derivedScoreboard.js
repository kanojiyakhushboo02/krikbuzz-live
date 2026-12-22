const { formatOvers, getBatterRuns, getTotalRuns, isLegalDelivery } = require("./scoreboard");
const Ball = require("../models/Ball");

function rounded(value) {
  return Number(value.toFixed(2));
}

function buildDerivedScoreboard(match, balls, allCycleBalls = balls) {
  const batters = new Map();
  const bowlers = new Map();
  const extras = { wides: 0, noBalls: 0, byes: 0, legByes: 0, total: 0 };
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;

  for (const ball of balls) {
    const extraType = ball.extraType || (ball.extras ? "wide" : "none");
    const batterName = ball.batterName || "Unknown batter";
    const bowlerName = ball.bowlerName || "Unknown bowler";
    const batter = batters.get(batterName) || { name: batterName, runs: 0, balls: 0 };
    batter.runs += getBatterRuns(ball);
    if (extraType !== "wide") batter.balls += 1;
    batters.set(batterName, batter);

    const bowler = bowlers.get(bowlerName) || { name: bowlerName, runsConceded: 0, wickets: 0, legalBalls: 0 };
    bowler.runsConceded += getBatterRuns(ball) +
      (extraType === "wide" || extraType === "no-ball" ? (ball.extras || 0) : 0);
    if (ball.wicket) bowler.wickets += 1;
    if (isLegalDelivery({ extraType })) {
      bowler.legalBalls += 1;
      legalBalls += 1;
    }
    bowlers.set(bowlerName, bowler);

    runs += getTotalRuns(ball);
    if (ball.wicket) wickets += 1;
    extras.total += ball.extras || 0;
    if (extraType === "wide") extras.wides += ball.extras || 0;
    if (extraType === "no-ball") extras.noBalls += ball.extras || 0;
    if (extraType === "bye") extras.byes += ball.extras || 0;
    if (extraType === "leg-bye") extras.legByes += ball.extras || 0;
  }

  const batterFigures = [...batters.values()].map((batter) => ({
    ...batter,
    strikeRate: batter.balls ? rounded((batter.runs * 100) / batter.balls) : 0
  }));
  const bowlerFigures = [...bowlers.values()].map((bowler) => ({
    ...bowler,
    overs: formatOvers(bowler.legalBalls),
    economy: bowler.legalBalls ? rounded((bowler.runsConceded * 6) / bowler.legalBalls) : 0
  }));

  const inningsTotals = [1, 2].map((innings) => {
    const deliveries = allCycleBalls.filter((ball) => ball.innings === innings);
    const inningsRuns = deliveries.reduce((sum, ball) => sum + getTotalRuns(ball), 0);
    const inningsWickets = deliveries.reduce((sum, ball) => sum + (ball.wicket ? 1 : 0), 0);
    const inningsLegalBalls = deliveries.reduce((sum, ball) =>
      sum + (ball.isLegal !== undefined
        ? (ball.isLegal ? 1 : 0)
        : (isLegalDelivery({ extraType: ball.extraType || "none" }) ? 1 : 0)), 0);
    return {
      innings,
      runs: inningsRuns,
      wickets: inningsWickets,
      legalBalls: inningsLegalBalls,
      overs: formatOvers(inningsLegalBalls)
    };
  });
  const matchTotalRuns = inningsTotals.reduce((sum, innings) => sum + innings.runs, 0);

  return {
    cycle: match.cycle,
    innings: match.innings,
    score: {
      runs,
      wickets,
      legalBalls,
      overs: formatOvers(legalBalls),
      runRate: legalBalls ? rounded((runs * 6) / legalBalls) : 0
    },
    inningsTotals,
    totalRuns: matchTotalRuns,
    runRate: legalBalls ? rounded((runs * 6) / legalBalls) : 0,
    extras,
    batters: batterFigures,
    bowlers: bowlerFigures
  };
}

async function getCycleBalls(match) {
  const cycleFilter = match.cycle === 1
    ? { $or: [{ cycle: 1 }, { cycle: { $exists: false } }] }
    : { cycle: match.cycle };
  return Ball.find({
    matchId: match._id,
    ...cycleFilter
  }).sort({ sequence: 1 }).lean();
}

async function getDerivedScoreboard(match, innings) {
  const selectedInnings = innings || match.innings;
  const allCycleBalls = await getCycleBalls(match);
  const balls = allCycleBalls.filter((ball) => ball.innings === selectedInnings);
  const matchData = typeof match.toObject === "function" ? match.toObject() : match;
  return buildDerivedScoreboard({ ...matchData, innings: selectedInnings }, balls, allCycleBalls);
}

module.exports = { buildDerivedScoreboard, getCycleBalls, getDerivedScoreboard };
