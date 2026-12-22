const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const config = require("../config");
const { authenticate } = require("../middleware/auth");

const router = express.Router();
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validPassword(password) {
  return typeof password === "string" && password.length >= 10 && Buffer.byteLength(password, "utf8") <= 72;
}

function issueToken(user) {
  return jwt.sign(
    { id: String(user._id), role: user.role, displayName: user.displayName },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

router.post("/register", async (req, res, next) => {
  try {
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const displayName = typeof req.body.displayName === "string" ? req.body.displayName.trim() : "";
    const password = req.body.password;
    if (!EMAIL_PATTERN.test(email) || email.length > 254 || !validPassword(password) ||
      displayName.length < 1 || displayName.length > 40) {
      return res.status(400).json({ error: "Provide a valid email, display name, and password (10-72 characters)." });
    }
    if (!config.jwtSecret) return res.status(503).json({ error: "Authentication is not configured." });
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ email, displayName, passwordHash });
    return res.status(201).json({
      token: issueToken(user),
      user: { id: String(user._id), email: user.email, displayName: user.displayName, role: user.role }
    });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: "An account with that email already exists." });
    return next(error);
  }
});

router.post("/signup", async (req, res, next) => {
  try {
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const displayName = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const password = req.body.password;
    if (!EMAIL_PATTERN.test(email) || email.length > 254 || !validPassword(password) ||
      displayName.length < 1 || displayName.length > 40) {
      return res.status(400).json({ error: "Provide a valid name, email, and password (10-72 characters)." });
    }
    if (!config.jwtSecret) return res.status(503).json({ error: "Authentication is not configured." });
    const user = await User.create({
      email,
      displayName,
      passwordHash: await bcrypt.hash(password, 12),
      role: "fan"
    });
    return res.status(201).json({
      token: issueToken(user),
      user: { id: String(user._id), name: user.displayName, email: user.email, role: "fan" }
    });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: "An account with that email already exists." });
    return next(error);
  }
});

router.get("/me", authenticate, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select("displayName email role").lean();
    if (!user) return res.status(401).json({ error: "Authentication required." });
    return res.json({
      user: { id: String(user._id), name: user.displayName, email: user.email, role: user.role }
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = req.body.password;
    if (!EMAIL_PATTERN.test(email) || typeof password !== "string" || Buffer.byteLength(password, "utf8") > 72) {
      return res.status(400).json({ error: "Invalid credentials." });
    }
    const user = await User.findOne({ email }).select("+passwordHash");
    const valid = user && await bcrypt.compare(password, user.passwordHash);
    if (!valid) return res.status(401).json({ error: "Invalid credentials." });
    if (!config.jwtSecret) return res.status(503).json({ error: "Authentication is not configured." });
    return res.json({
      token: issueToken(user),
      user: { id: String(user._id), email: user.email, displayName: user.displayName, role: user.role }
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
