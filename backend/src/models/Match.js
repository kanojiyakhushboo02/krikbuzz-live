const mongoose = require("mongoose");

const scoreSchema = new mongoose.Schema(
  {
    runs: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    legalBalls: { type: Number, default: 0 }
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    matchId: { type: String, unique: true, sparse: true, trim: true },
    publicId: { type: String, unique: true, sparse: true, trim: true },
    homeTeam: { type: String, required: true, trim: true, maxlength: 60 },
    awayTeam: { type: String, required: true, trim: true, maxlength: 60 },
    battingTeam: { type: String, default: "" },
    bowlingTeam: { type: String, default: "" },
    status: { type: String, enum: ["scheduled", "live", "completed"], default: "scheduled" },
    simulatorPaused: { type: Boolean, default: false },
    simulatorOwner: { type: String, default: "" },
    simulatorLeaseUntil: { type: Date, default: null },
    innings: { type: Number, default: 1, min: 1, max: 2 },
    score: { type: scoreSchema, default: () => ({}) },
    currentOver: { type: Number, default: 0, min: 0 },
    currentBall: { type: Number, default: 0, min: 0, max: 5 },
    runRate: { type: Number, default: 0, min: 0 },
    totalRuns: { type: Number, default: 0, min: 0 },
    firstInningsRuns: { type: Number, default: 0, min: 0 },
    target: { type: Number, default: null, min: 1 },
    cycle: { type: Number, default: 1, min: 1 },
    sequence: { type: Number, default: 0, min: 0 },
    result: { type: String, default: "" }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Match", matchSchema);
