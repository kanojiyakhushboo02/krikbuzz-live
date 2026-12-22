const express = require("express");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Match = require("../models/Match");
const { authenticate, requireAdmin } = require("../middleware/auth");
const { appendBall } = require("../services/matchEngine");
const { findMatch, isValidMatchId } = require("../services/matchLookup");
const config = require("../config");

const router = express.Router();

router.post("/provision", async (req, res, next) => {
  try {
    const supplied = req.get("x-admin-bootstrap-token") || "";
    const suppliedBytes = Buffer.from(supplied);
    const expectedBytes = Buffer.from(config.adminBootstrapToken);
    if (!expectedBytes.length || suppliedBytes.length !== expectedBytes.length ||
      !crypto.timingSafeEqual(suppliedBytes, expectedBytes)) {
      return res.status(403).json({ error: "Admin provisioning is not authorized." });
    }
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const displayName = typeof req.body.displayName === "string" ? req.body.displayName.trim() : "";
    const password = req.body.password;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
    typeof password !== "string" || password.length < 12 || Buffer.byteLength(password, "utf8") > 72 ||
      displayName.length < 1 || displayName.length > 40) {
      return res.status(400).json({ error: "Provide valid admin details and a 12-72 character password." });
    }
    const existing = await User.findOne({ email });
    if (existing) return res.status(409).json({ error: "An account with that email already exists." });
    const user = await User.create({
      email,
      displayName,
      passwordHash: await bcrypt.hash(password, 12),
      role: "admin"
    });
    return res.status(201).json({ id: String(user._id), email: user.email, role: user.role });
  } catch (error) {
    return next(error);
  }
});

router.use(authenticate, requireAdmin);

router.post("/matches", async (req, res, next) => {
  try {
    const { homeTeam, awayTeam } = req.body;
    if (typeof homeTeam !== "string" || typeof awayTeam !== "string" ||
      !homeTeam.trim() || !awayTeam.trim() || homeTeam.trim().length > 60 ||
      awayTeam.trim().length > 60 || homeTeam.trim() === awayTeam.trim()) {
      return res.status(400).json({ error: "Provide distinct homeTeam and awayTeam names (1-60 characters)." });
    }
    const match = await Match.create({
      homeTeam: homeTeam.trim(),
      awayTeam: awayTeam.trim(),
      status: "live"
    });
    return res.status(201).json({ match });
  } catch (error) {
    return next(error);
  }
});

router.post("/matches/:matchId/simulate", async (req, res, next) => {
  try {
    if (!isValidMatchId(req.params.matchId)) return res.status(400).json({ error: "Invalid match ID." });
    const match = await findMatch(req.params.matchId);
    if (!match) return res.status(404).json({ error: "Match not found." });
    return res.json({ ball: await appendBall(match._id) });
  } catch (error) {
    return next(error);
  }
});

router.post("/matches/:matchId/pause", async (req, res, next) => {
  try {
    if (!isValidMatchId(req.params.matchId)) return res.status(400).json({ error: "Invalid match ID." });
    const existing = await findMatch(req.params.matchId);
    if (!existing) return res.status(404).json({ error: "Match not found." });
    const match = await Match.findByIdAndUpdate(existing._id, { simulatorPaused: true }, { new: true });
    if (!match) return res.status(404).json({ error: "Match not found." });
    return res.json({ match });
  } catch (error) {
    return next(error);
  }
});

router.post("/matches/:matchId/resume", async (req, res, next) => {
  try {
    if (!isValidMatchId(req.params.matchId)) return res.status(400).json({ error: "Invalid match ID." });
    const existing = await findMatch(req.params.matchId);
    if (!existing) return res.status(404).json({ error: "Match not found." });
    const match = await Match.findOneAndUpdate(
      { _id: existing._id, status: { $ne: "completed" } },
      { simulatorPaused: false, status: "live" },
      { new: true }
    );
    if (match) return res.json({ match });
    if (!await Match.exists({ _id: existing._id })) return res.status(404).json({ error: "Match not found." });
    return res.status(409).json({ error: "Completed matches cannot be resumed." });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
