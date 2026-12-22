const jwt = require("jsonwebtoken");
const config = require("../config");

function authenticate(req, res, next) {
  const header = req.get("authorization") || "";
  const match = header.match(/^Bearer ([^\s]+)$/i);
  if (!match) return res.status(401).json({ error: "Authentication required." });
  if (!config.jwtSecret) return res.status(503).json({ error: "Authentication is not configured." });
  try {
    req.user = jwt.verify(match[1], config.jwtSecret);
    return next();
  } catch (error) {
    return res.status(401).json({ error: "Invalid or expired token." });
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== "admin") {
    return res.status(403).json({ error: "Administrator access required." });
  }
  return next();
}

function requireFan(req, res, next) {
  if (!req.user || !["fan", "user"].includes(req.user.role)) {
    return res.status(403).json({ error: "Fan access required." });
  }
  return next();
}

module.exports = { authenticate, requireAdmin, requireFan };
