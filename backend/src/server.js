const http = require("node:http");
const crypto = require("node:crypto");
const mongoose = require("mongoose");
const config = require("./config");
const { createApp } = require("./app");
const { attachWebSocketServer } = require("./ws");
const { appendBall, createDemoMatch, startNextDemoCycle } = require("./services/matchEngine");
const Match = require("./models/Match");
const Prediction = require("./models/Prediction");
const User = require("./models/User");
const bcrypt = require("bcryptjs");

async function provisionAdminFromEnvironment() {
  if (!config.adminEmail && !config.adminPassword) return;
  const email = config.adminEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    config.adminPassword.length < 12 || Buffer.byteLength(config.adminPassword, "utf8") > 72) {
    throw new Error("ADMIN_EMAIL must be valid and ADMIN_PASSWORD must be 12-72 bytes.");
  }
  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== "admin") {
      throw new Error("ADMIN_EMAIL already belongs to a non-admin account.");
    }
    return;
  }
  try {
    await User.create({
      email,
      displayName: "Administrator",
      passwordHash: await bcrypt.hash(config.adminPassword, 12),
      role: "admin"
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const concurrentlyCreated = await User.findOne({ email }).select("role").lean();
    if (!concurrentlyCreated || concurrentlyCreated.role !== "admin") throw error;
  }
}

async function claimSimulatorLease(matchId, owner) {
  const now = new Date();
  return Match.findOneAndUpdate(
    {
      _id: matchId,
      simulatorPaused: false,
      $or: [
        { simulatorOwner: owner },
        { simulatorLeaseUntil: { $lte: now } },
        { simulatorLeaseUntil: null }
      ]
    },
    {
      $set: {
        simulatorOwner: owner,
        simulatorLeaseUntil: new Date(now.getTime() + (config.simulatorIntervalMs * 2) + 1000)
      }
    },
    { new: true }
  ).select("status simulatorPaused");
}

async function preparePredictionIndexes() {
  await Prediction.init();
  const indexes = await Prediction.collection.indexes();
  const legacyIndex = indexes.find((index) => index.unique &&
    Object.keys(index.key).length === 2 &&
    index.key.matchId === 1 && index.key.userId === 1);
  if (legacyIndex) await Prediction.collection.dropIndex(legacyIndex.name);
}

async function start() {
  if (!config.jwtSecret || config.jwtSecret.length < 32) {
    throw new Error("JWT_SECRET must be configured with at least 32 characters.");
  }
  await mongoose.connect(config.mongoUri);
  await preparePredictionIndexes();
  await provisionAdminFromEnvironment();
  const app = createApp();
  const server = http.createServer(app);
  const wsServer = attachWebSocketServer(server);
  const demoMatch = await createDemoMatch();

  let timer;
  let simulatorTickRunning = false;
  const simulatorOwner = crypto.randomBytes(16).toString("hex");
  if (config.simulatorEnabled) {
    timer = setInterval(async () => {
      if (simulatorTickRunning) return;
      simulatorTickRunning = true;
      try {
        const match = await claimSimulatorLease(demoMatch._id, simulatorOwner);
        if (match && match.status === "completed") {
          await startNextDemoCycle(match._id);
        } else if (match && match.status === "live" && !match.simulatorPaused) {
          await appendBall(match._id);
        }
      } catch (error) {
        console.error("Simulator tick failed:", error.message);
      } finally {
        simulatorTickRunning = false;
      }
    }, config.simulatorIntervalMs);
    timer.unref();
  }

  await new Promise((resolve) => server.listen(config.port, resolve));
  console.log(`Krikbuzz Live API listening on port ${config.port}`);

  const shutdown = async () => {
    if (timer) clearInterval(timer);
    wsServer.close();
    server.close();
    await Match.updateOne(
      { _id: demoMatch._id, simulatorOwner },
      { $set: { simulatorOwner: "", simulatorLeaseUntil: null } }
    );
    await mongoose.disconnect();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start().catch((error) => {
  console.error("Backend startup failed:", error.message);
  process.exitCode = 1;
});
