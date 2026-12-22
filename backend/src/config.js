const dotenv = require("dotenv");

dotenv.config();

function positiveInteger(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

module.exports = {
  port: positiveInteger(process.env.PORT, 4000),
  mongoUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/krikbuzz_live",
  jwtSecret: process.env.JWT_SECRET || "",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "12h",
  adminEmail: process.env.ADMIN_EMAIL || "",
  adminPassword: process.env.ADMIN_PASSWORD || "",
  adminBootstrapToken: process.env.ADMIN_BOOTSTRAP_TOKEN || "",
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:5173,http://10.134.91.37:5173",
  simulatorEnabled: process.env.SIMULATOR_ENABLED !== "false",
  simulatorIntervalMs: Math.min(3000, positiveInteger(process.env.SIMULATOR_INTERVAL_MS, 2500)),
  moderationEnabled: process.env.MODERATION_ENABLED !== "false",
  moderationTimeoutMs: positiveInteger(process.env.MODERATION_TIMEOUT_MS, 4000),
  googleApiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_GENAI_API_KEY || "",
  googleModel: process.env.GOOGLE_GENAI_MODEL || "gemini-2.5-flash",
  googleTimeoutMs: positiveInteger(process.env.GOOGLE_GENAI_TIMEOUT_MS, 4000)
};
