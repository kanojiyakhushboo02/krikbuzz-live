const express = require("express");
const Match = require("../models/Match");
const Ball = require("../models/Ball");
const Prediction = require("../models/Prediction");
const ChatMessage = require("../models/ChatMessage");
const Commentary = require("../models/Commentary");
const { authenticate, requireAdmin, requireFan } = require("../middleware/auth");
const chatRateLimit = require("../middleware/chatRateLimit");
const { moderateMessage, validateMessage } = require("../services/moderation");
const { getLeaderboard } = require("../services/leaderboard");
const { appendBall, withMatchLock } = require("../services/matchEngine");
const { PREDICTION_BUCKETS } = require("../services/scoreboard");
const { findMatch, getPublicMatchId, isValidMatchId } = require("../services/matchLookup");
const { getSubscriberCount, publish } = require("../services/liveHub");
const { buildDerivedScoreboard, getCycleBalls, getDerivedScoreboard } = require("../services/derivedScoreboard");
const { answerMatchQuestion } = require("../services/askMatch");
const config = require("../config");

const router = express.Router();

router.get("/", async (req, res, next) => {
  try {
    const matches = await Match.find().sort({ updatedAt: -1 }).limit(100).lean();
    return res.json({ matches });
  } catch (error) {
    return next(error);
  }
});

router.get("/:matchId/balls", async (req, res, next) => {
  try {
    const { matchId } = req.params;
    if (!isValidMatchId(matchId)) return res.status(400).json({ error: "Invalid match ID." });
    const sinceText = req.query.since === undefined ? "0" : String(req.query.since);
    const since = Number(sinceText);
    if (!/^\d+$/.test(sinceText) || !Number.isSafeInteger(since) || since < 0) {
      return res.status(400).json({ error: "since must be a non-negative integer sequence." });
    }
    const limitText = req.query.limit === undefined ? "10000" : String(req.query.limit);
    const limit = Number(limitText);
    if (!/^\d+$/.test(limitText) || !Number.isInteger(limit) || limit < 1 || limit > 10000) {
      return res.status(400).json({ error: "limit must be an integer from 1 to 10000." });
    }
    const match = await findMatch(matchId);
    if (!match) return res.status(404).json({ error: "Match not found." });
    const fetched = await Ball.find({ matchId: match._id, sequence: { $gt: since } })
      .sort({ sequence: 1 })
      .limit(limit + 1)
      .lean();
    const hasMore = fetched.length > limit;
    const balls = fetched.slice(0, limit);
    return res.json({
      matchId: getPublicMatchId(match),
      since,
      nextSince: balls.length ? balls[balls.length - 1].sequence : since,
      hasMore,
      balls: balls.map((ball) => ({ ...ball, seq: ball.sequence, matchId: getPublicMatchId(match) }))
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/:matchId", async (req, res, next) => {
  try {
    if (!isValidMatchId(req.params.matchId)) return res.status(400).json({ error: "Invalid match ID." });
    const match = await findMatch(req.params.matchId);
    if (!match) return res.status(404).json({ error: "Match not found." });
    const currentOver = Math.floor(match.score.legalBalls / 6) + 1;
    const [recentBalls, recentCommentary, nextOverStarted] = await Promise.all([
      Ball.find({ matchId: match._id }).sort({ sequence: -1 }).limit(12).lean(),
      Commentary.find({ matchId: match._id }).sort({ sequence: -1 }).limit(12).lean(),
      Ball.exists({ matchId: match._id, cycle: match.cycle, innings: match.innings, over: currentOver })
    ]);
    const scoreboard = await getDerivedScoreboard(match);
    return res.json({
      matchId: getPublicMatchId(match),
      match,
      scoreboard,
      nextOverStarted: Boolean(nextOverStarted),
      recentBalls: recentBalls.reverse(),
      commentary: recentCommentary.reverse()
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/:matchId/admin", authenticate, requireAdmin, async (req, res, next) => {
  try {
    if (!isValidMatchId(req.params.matchId)) return res.status(400).json({ error: "Invalid match ID." });
    const match = await findMatch(req.params.matchId);
    if (!match) return res.status(404).json({ error: "Match not found." });
    const [scoreboard, recentBalls] = await Promise.all([
      getDerivedScoreboard(match),
      Ball.find({ matchId: match._id }).sort({ sequence: -1 }).limit(20).lean()
    ]);
    const simulatorEnabled = config.simulatorEnabled && getPublicMatchId(match) === "demo";
    const simulatorStatus = !simulatorEnabled ? "disabled"
      : match.status === "completed" ? "completed"
        : match.simulatorPaused ? "paused"
          : match.status === "live" ? "running" : "stopped";
    return res.json({
      matchId: getPublicMatchId(match),
      simulator: {
        status: simulatorStatus,
        enabled: simulatorEnabled,
        paused: match.simulatorPaused,
        intervalMs: config.simulatorIntervalMs
      },
      connectedClients: getSubscriberCount(String(match._id)),
      matchStats: { ...scoreboard, deliveryCount: match.sequence },
      recentBalls: recentBalls.reverse().map((ball) => ({
        ...ball,
        matchId: getPublicMatchId(match),
        seq: ball.sequence
      }))
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/:matchId/predictions", authenticate, requireFan, async (req, res, next) => {
  try {
    if (!isValidMatchId(req.params.matchId)) return res.status(400).json({ error: "Invalid match ID." });
    const match = await findMatch(req.params.matchId);
    if (!match) return res.status(404).json({ error: "Match not found." });
    const predictions = await Prediction.find({
      matchId: match._id,
      userId: req.user.id,
      cycle: match.cycle
    }).sort({ innings: 1, over: 1 }).limit(100).lean();
    return res.json({
      predictions: predictions.map((prediction) => ({
        ...prediction,
        status: prediction.points === null ? "pending" : "scored"
      }))
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/:matchId/predictions", authenticate, requireFan, async (req, res, next) => {
  try {
    const { matchId } = req.params;
    if (!isValidMatchId(matchId)) return res.status(400).json({ error: "Invalid match ID." });
    const { innings, over, bucket } = req.body;
    if (!Number.isInteger(innings) || innings < 1 || innings > 2 ||
      !Number.isInteger(over) || over < 1 || over > 20 ||
      !PREDICTION_BUCKETS.includes(bucket)) {
      return res.status(400).json({ error: "Provide innings (1-2), over (1-20), and bucket 0-5, 6-10, or 11+." });
    }
    const match = await findMatch(matchId);
    if (!match) return res.status(404).json({ error: "Match not found." });
    const result = await withMatchLock(String(match._id), async () => {
      const current = await Match.findById(match._id);
      if (!current || current.status !== "live") {
        return { status: 409, error: "Predictions are closed for this match." };
      }
      const nextOver = Math.floor(current.score.legalBalls / 6) + 1;
      if (innings !== current.innings || over !== nextOver) {
        return { status: 409, error: "Predict only the next over in the current innings." };
      }
      if (await Ball.exists({ matchId: current._id, cycle: current.cycle, innings, over })) {
        return { status: 409, error: "Predictions lock when the over's first delivery is recorded." };
      }
      try {
        const prediction = await Prediction.create({
          matchId: current._id,
          userId: req.user.id,
          cycle: current.cycle,
          innings,
          over,
          bucket
        });
        return { prediction };
      } catch (error) {
        if (error.code === 11000) return { status: 409, error: "You already predicted this over." };
        throw error;
      }
    });
    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.status(201).json({ prediction: result.prediction });
  } catch (error) {
    return next(error);
  }
});

router.get("/:matchId/leaderboard", async (req, res, next) => {
  try {
    if (!isValidMatchId(req.params.matchId)) return res.status(400).json({ error: "Invalid match ID." });
    const match = await findMatch(req.params.matchId);
    if (!match) return res.status(404).json({ error: "Match not found." });
    return res.json({ leaderboard: await getLeaderboard(String(match._id)) });
  } catch (error) {
    return next(error);
  }
});

router.get("/:matchId/chat", async (req, res, next) => {
  try {
    if (!isValidMatchId(req.params.matchId)) return res.status(400).json({ error: "Invalid match ID." });
    const match = await findMatch(req.params.matchId);
    if (!match) return res.status(404).json({ error: "Match not found." });
    const messages = await ChatMessage.find({ matchId: match._id })
      .sort({ createdAt: -1 }).limit(50).lean();
    return res.json({
      messages: messages.reverse().map((message) => ({
        ...message,
        text: message.text || message.message || ""
      }))
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/:matchId/chat", authenticate, chatRateLimit, async (req, res, next) => {
  try {
    if (!isValidMatchId(req.params.matchId)) return res.status(400).json({ error: "Invalid match ID." });
    const match = await findMatch(req.params.matchId);
    if (!match) return res.status(404).json({ error: "Match not found." });
    const body = req.body || {};
    const text = body.text === undefined ? body.message : body.text;
    const validationError = validateMessage(text);
    if (validationError) return res.status(400).json({ error: validationError });
    let moderation;
    try {
      moderation = await moderateMessage(
        text,
        { available: config.moderationEnabled }
      );
    } catch (error) {
      return res.status(503).json({ error: "Message moderation is unavailable; message was not accepted." });
    }
    if (!moderation.allowed) {
      return res.status(422).json({ error: "Message violates community guidelines" });
    }
    const message = await ChatMessage.create({
      matchId: match._id,
      userId: req.user.id,
      displayName: req.user.displayName,
      text: moderation.message,
      moderationStatus: "approved"
    });
    publish(String(match._id), {
      type: "chat",
      matchId: getPublicMatchId(match),
      text: message.text,
      userId: String(message.userId),
      displayName: message.displayName,
      createdAt: message.createdAt
    });
    return res.status(201).json({ message });
  } catch (error) {
    return next(error);
  }
});

async function askMatch(req, res, next) {
  try {
    if (!isValidMatchId(req.params.matchId)) return res.status(400).json({ error: "Invalid match ID." });
    const body = req.body || {};
    const question = typeof body.question === "string"
      ? body.question.trim()
      : typeof req.query.question === "string" ? req.query.question.trim() : "";
    if (!question || question.length > 300) return res.status(400).json({ error: "Provide a question of 1-300 characters." });
    const match = await findMatch(req.params.matchId);
    if (!match) return res.status(404).json({ error: "Match not found." });
    const balls = await getCycleBalls(match);
    const scoreboard = buildDerivedScoreboard(
      typeof match.toObject === "function" ? match.toObject() : match,
      balls.filter((ball) => ball.innings === match.innings),
      balls
    );
    const { answer } = answerMatchQuestion(question, match, balls, scoreboard);
    return res.json({
      answer,
      groundedIn: { matchId: getPublicMatchId(match), sequence: match.sequence },
      scoreboard
    });
  } catch (error) {
    return next(error);
  }
}

router.post("/:matchId/ask", authenticate, askMatch);

router.post("/:matchId/simulate", authenticate, requireAdmin, async (req, res, next) => {
  try {
    if (!isValidMatchId(req.params.matchId)) return res.status(400).json({ error: "Invalid match ID." });
    const match = await findMatch(req.params.matchId);
    if (!match) return res.status(404).json({ error: "Match not found." });
    const body = req.body || {};
    const requestedAction = body.action || "step";
    const action = requestedAction === "start" ? "resume" : requestedAction;
    if (action === "pause" || action === "resume") {
      const updated = await withMatchLock(String(match._id), async () => {
        const current = await Match.findById(match._id);
        if (!current) return null;
        if (action === "resume" && current.status === "completed") {
          const error = new Error("Completed matches cannot be resumed.");
          error.status = 409;
          throw error;
        }
        current.simulatorPaused = action === "pause";
        await current.save();
        return current;
      });
      if (!updated) return res.status(404).json({ error: "Match not found." });
      return res.json({ message: action === "pause" ? "Simulator paused." : "Simulator resumed.", match: updated });
    }
    if (action !== "step" && action !== "simulate") {
      return res.status(400).json({ error: "action must be pause, resume, step, or simulate." });
    }
    const count = action === "step" ? 1 : (body.count === undefined ? 1 : body.count);
    if (!Number.isInteger(count) || count < 1 || count > 6 ||
      (body.delivery && count !== 1)) {
      return res.status(400).json({ error: "count must be 1-6; a controlled delivery requires count 1." });
    }
    const balls = [];
    for (let index = 0; index < count; index += 1) {
      balls.push(await appendBall(match._id, body.delivery));
    }
    return res.json({ balls });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
