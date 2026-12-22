const Match = require("../models/Match");
const Ball = require("../models/Ball");
const Prediction = require("../models/Prediction");
const { MAX_OVERS_PER_INNINGS, applyBall, isLegalDelivery, scorePrediction } = require("./scoreboard");
const { publish } = require("./liveHub");
const { createBallCommentary, fallbackText } = require("./commentary");
const { getPublicMatchId } = require("./matchLookup");
const { getDerivedScoreboard } = require("./derivedScoreboard");

const queues = new Map();
const LEGAL_BALLS_PER_INNINGS = MAX_OVERS_PER_INNINGS * 6;
const DEMO_SQUADS = {
  "Harbor Hawks": ["Maya Sen", "Aarav Rao", "Ishaan Mehta", "Neel Shah", "Kabir Nair"],
  "Valley Vipers": ["Riya Das", "Dev Patel", "Arjun Bose", "Tara Iyer", "Samir Khan"]
};

function serialize(matchId, operation) {
  const previous = queues.get(matchId) || Promise.resolve();
  const current = previous.catch(() => {}).then(operation);
  queues.set(matchId, current);
  const cleanup = () => {
    if (queues.get(matchId) === current) queues.delete(matchId);
  };
  current.then(cleanup, cleanup);
  return current;
}

function withMatchLock(matchId, operation) {
  return serialize(String(matchId), operation);
}

function validateDelivery(delivery) {
  if (!delivery || typeof delivery !== "object" || Array.isArray(delivery)) {
    const error = new Error("Delivery must be an object.");
    error.status = 400;
    throw error;
  }
  const normalized = {
    runs: delivery.runs,
    extras: delivery.extras === undefined ? 0 : delivery.extras,
    extraType: delivery.extraType || "none",
    wicket: delivery.wicket === undefined ? false : delivery.wicket,
    wicketType: delivery.wicketType || "",
    batterName: delivery.batterName,
    bowlerName: delivery.bowlerName
  };
  if (!Number.isInteger(normalized.runs) || normalized.runs < 0 || normalized.runs > 6 ||
    !Number.isInteger(normalized.extras) || normalized.extras < 0 || normalized.extras > 5 ||
    !["none", "wide", "no-ball", "bye", "leg-bye"].includes(normalized.extraType) ||
    typeof normalized.wicket !== "boolean" ||
    (normalized.wicketType && (!normalized.wicket || typeof normalized.wicketType !== "string" ||
      normalized.wicketType.length > 40)) ||
    (normalized.batterName !== undefined && (typeof normalized.batterName !== "string" ||
      !normalized.batterName.trim() || normalized.batterName.trim().length > 60)) ||
    (normalized.bowlerName !== undefined && (typeof normalized.bowlerName !== "string" ||
      !normalized.bowlerName.trim() || normalized.bowlerName.trim().length > 60)) ||
    (normalized.extraType === "none" && normalized.extras !== 0) ||
    (normalized.extraType !== "none" && normalized.extras < 1) ||
    (normalized.extraType === "wide" && normalized.runs !== 0) ||
    (["bye", "leg-bye"].includes(normalized.extraType) && normalized.runs !== 0)) {
    const error = new Error("Invalid runs, extras, extraType, or wicket value.");
    error.status = 400;
    throw error;
  }
  return normalized;
}

function getPlayerNames(match, innings, wickets, over) {
  const battingTeam = innings === 1 ? match.homeTeam : match.awayTeam;
  const bowlingTeam = innings === 1 ? match.awayTeam : match.homeTeam;
  const batters = DEMO_SQUADS[battingTeam] || [`${battingTeam} Batter`];
  const bowlers = DEMO_SQUADS[bowlingTeam] || [`${bowlingTeam} Bowler`];
  return {
    batterName: batters[Math.min(wickets, batters.length - 1)],
    bowlerName: bowlers[(over - 1) % bowlers.length]
  };
}

function updateMatchSummary(match) {
  match.battingTeam = match.innings === 1 ? match.homeTeam : match.awayTeam;
  match.bowlingTeam = match.innings === 1 ? match.awayTeam : match.homeTeam;
  match.currentOver = Math.floor(match.score.legalBalls / 6);
  match.currentBall = match.score.legalBalls % 6;
  match.runRate = match.score.legalBalls
    ? Number(((match.score.runs * 6) / match.score.legalBalls).toFixed(2))
    : 0;
  match.target = match.innings === 2 ? match.firstInningsRuns + 1 : null;
}

function simulatedDelivery() {
  const roll = Math.random();
  if (roll < 0.045) return { runs: 0, extras: 1, extraType: "wide", wicket: false };
  if (roll < 0.08) return { runs: Math.random() < 0.5 ? 0 : 1, extras: 1, extraType: "no-ball", wicket: false };
  if (roll < 0.12) return { runs: 0, extras: 0, extraType: "none", wicket: true };
  if (roll < 0.39) return { runs: 0, extras: 0, extraType: "none", wicket: false };
  if (roll < 0.62) return { runs: 1, extras: 0, extraType: "none", wicket: false };
  if (roll < 0.73) return { runs: 2, extras: 0, extraType: "none", wicket: false };
  if (roll < 0.82) return { runs: 3, extras: 0, extraType: "none", wicket: false };
  if (roll < 0.94) return { runs: 4, extras: 0, extraType: "none", wicket: false };
  return { runs: 6, extras: 0, extraType: "none", wicket: false };
}

async function settleOver(matchId, cycle, innings, over) {
  const cycleFilter = cycle === 1 ? { $or: [{ cycle: 1 }, { cycle: { $exists: false } }] } : { cycle };
  const [aggregate] = await Ball.aggregate([
    { $match: { matchId, ...cycleFilter, innings, over } },
    {
      $group: {
        _id: null,
        runs: {
          $sum: {
            $cond: [
              { $ne: [{ $ifNull: ["$batterRuns", null] }, null] },
              "$runs",
              { $add: ["$runs", "$extras"] }
            ]
          }
        }
      }
    }
  ]);
  const actualRuns = aggregate ? aggregate.runs : 0;
  const predictions = await Prediction.find({ matchId, cycle, innings, over, points: null }).lean();
  if (predictions.length) {
    await Prediction.bulkWrite(predictions.map((prediction) => ({
      updateOne: {
        filter: { _id: prediction._id, points: null },
        update: { $set: { points: scorePrediction(prediction, actualRuns), status: "scored" } }
      }
    })));
  }
}

function inningsResult(match) {
  if (match.score.runs === match.firstInningsRuns) return "Match tied";
  return `${match.score.runs > match.firstInningsRuns ? match.awayTeam : match.homeTeam} won`;
}

async function appendBall(matchId, requestedDelivery) {
  return serialize(String(matchId), async () => {
    const match = await Match.findById(matchId);
    if (!match) {
      const error = new Error("Match not found.");
      error.status = 404;
      throw error;
    }
    if (match.status !== "live") {
      const error = new Error("Only live matches can receive deliveries.");
      error.status = 409;
      throw error;
    }
    const delivery = requestedDelivery ? validateDelivery(requestedDelivery) : simulatedDelivery();
    const updated = await Match.findByIdAndUpdate(match._id, { $inc: { sequence: 1 } }, { new: true });
    const currentScore = match.score.toObject ? match.score.toObject() : match.score;
    const over = Math.floor(currentScore.legalBalls / 6) + 1;
    const ballNumber = (currentScore.legalBalls % 6) + 1;
    const nextScore = applyBall(currentScore, delivery);
    const assigned = getPlayerNames(match, match.innings, currentScore.wickets, over);
    const batterName = delivery.batterName ? delivery.batterName.trim() : assigned.batterName;
    const bowlerName = delivery.bowlerName ? delivery.bowlerName.trim() : assigned.bowlerName;
    const ball = await Ball.create({
      matchId: match._id,
      sequence: updated.sequence,
      seq: updated.sequence,
      cycle: match.cycle,
      innings: match.innings,
      over,
      ball: ballNumber,
      ...delivery,
      runs: delivery.runs + delivery.extras,
      batterRuns: delivery.runs,
      batterName,
      bowlerName,
      batsman: batterName,
      bowler: bowlerName,
      isLegal: isLegalDelivery(delivery),
      commentary: fallbackText({ ...delivery, innings: match.innings, over, ball: ballNumber })
    });

    match.sequence = updated.sequence;
    match.score = nextScore;
    match.totalRuns += delivery.runs + delivery.extras;
    const inningsComplete = nextScore.legalBalls >= LEGAL_BALLS_PER_INNINGS || nextScore.wickets >= 10;
    const overComplete = inningsComplete ||
      (isLegalDelivery(delivery) && nextScore.legalBalls > 0 && nextScore.legalBalls % 6 === 0);

    if (overComplete) await settleOver(match._id, match.cycle, match.innings, over);

    if (inningsComplete && match.innings === 1) {
      match.firstInningsRuns = match.score.runs;
      match.innings = 2;
      match.score = { runs: 0, wickets: 0, legalBalls: 0 };
    } else if (inningsComplete && match.innings === 2) {
      match.status = "completed";
      match.result = inningsResult(match);
    }
    updateMatchSummary(match);
    await match.save();

    const publicMatchId = getPublicMatchId(match);
    const scoreboard = await getDerivedScoreboard(match, ball.innings);
    await Ball.updateOne({ _id: ball._id }, { $set: { scoreboard } });
    const event = {
      type: "ball",
      matchId: publicMatchId,
      seq: ball.sequence,
      cycle: ball.cycle,
      innings: ball.innings,
      over: ball.over,
      ball: ball.ball,
      batterName: ball.batterName,
      bowlerName: ball.bowlerName,
      runs: ball.runs,
      batterRuns: ball.batterRuns,
      extras: ball.extras,
      extraType: ball.extraType,
      wicket: ball.wicket,
      wicketType: ball.wicketType,
      isLegal: ball.isLegal,
      commentary: ball.commentary,
      score: {
        runs: scoreboard.score.runs,
        wickets: scoreboard.score.wickets,
        overs: scoreboard.score.overs,
        runRate: scoreboard.runRate,
        legalBalls: scoreboard.score.legalBalls
      },
      currentInnings: match.innings,
      nextOverStarted: match.innings === ball.innings &&
        Math.floor(nextScore.legalBalls / 6) + 1 === over,
      totalRuns: match.totalRuns,
      status: match.status,
      result: match.result,
      scoreboard
    };
    publish(String(match._id), event);

    createBallCommentary(ball, match).catch((error) => {
      console.error("Commentary persistence failed:", error.message);
    });
    return event;
  });
}

async function createDemoMatch() {
  let match = await Match.findOne({ $or: [{ matchId: "demo" }, { publicId: "demo" }] });
  if (!match) {
    match = await Match.findOne({ homeTeam: "Harbor Hawks", awayTeam: "Valley Vipers" });
  }
  if (!match) {
    match = new Match({
      matchId: "demo",
      publicId: "demo",
      homeTeam: "Harbor Hawks",
      awayTeam: "Valley Vipers",
      status: "live"
    });
  } else {
    match.matchId = "demo";
    match.publicId = "demo";
    if (match.status === "completed") {
      match.status = "live";
      match.simulatorPaused = false;
      match.innings = 1;
      match.score = { runs: 0, wickets: 0, legalBalls: 0 };
      match.totalRuns = 0;
      match.firstInningsRuns = 0;
      match.result = "";
      match.cycle += 1;
    }
    updateMatchSummary(match);
  }
  await match.save();
  return match;
}

async function startNextDemoCycle(matchId) {
  return serialize(String(matchId), async () => {
    const match = await Match.findById(matchId);
    if (!match || match.status !== "completed") return match;
    match.cycle += 1;
    match.status = "live";
    match.simulatorPaused = false;
    match.innings = 1;
    match.score = { runs: 0, wickets: 0, legalBalls: 0 };
    match.totalRuns = 0;
    match.firstInningsRuns = 0;
    match.result = "";
    updateMatchSummary(match);
    await match.save();
    publish(String(match._id), {
      type: "match-cycle",
      matchId: getPublicMatchId(match),
      cycle: match.cycle,
      innings: match.innings,
      status: match.status
    });
    return match;
  });
}

module.exports = {
  appendBall,
  createDemoMatch,
  startNextDemoCycle,
  withMatchLock
};
