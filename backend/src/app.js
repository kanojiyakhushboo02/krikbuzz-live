const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const mongoose = require("mongoose");
const config = require("./config");
const authRoutes = require("./routes/auth");
const adminRoutes = require("./routes/admin");
const matchRoutes = require("./routes/matches");

function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({
    origin: config.corsOrigin.split(",").map((origin) => origin.trim()),
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Admin-Bootstrap-Token"]
  }));
  app.use(express.json({ limit: "32kb", strict: true }));
  app.use("/api/auth", rateLimit({ windowMs: 15 * 60_000, limit: 30, standardHeaders: true, legacyHeaders: false }));
  app.use("/api/admin/provision", rateLimit({ windowMs: 15 * 60_000, limit: 5, standardHeaders: true, legacyHeaders: false }));

  app.get("/health", (req, res) => {
    const connected = mongoose.connection.readyState === 1;
    return res.status(connected ? 200 : 503).json({
      status: connected ? "ok" : "not-ready",
      database: connected ? "connected" : "disconnected"
    });
  });
  app.get("/api/health", (req, res) => res.status(200).json({ status: "ok" }));
  app.use("/api/auth", authRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/matches", matchRoutes);

  app.use((req, res) => res.status(404).json({ error: "Not found." }));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error && error.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON body." });
    if (error && error.name === "ValidationError") return res.status(400).json({ error: "Invalid request data." });
    if (error && error.name === "CastError") return res.status(400).json({ error: "Invalid identifier." });
    const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600 ? error.status : 500;
    if (status >= 500) console.error("Request failed:", error.message);
    return res.status(status).json({ error: status >= 500 ? "Internal server error." : error.message });
  });
  return app;
}

module.exports = { createApp };
