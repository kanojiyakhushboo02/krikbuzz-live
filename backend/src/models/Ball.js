const mongoose = require("mongoose");

const ballSchema = new mongoose.Schema(
  {
    matchId: { type: mongoose.Schema.Types.ObjectId, ref: "Match", required: true, index: true },
    sequence: { type: Number, required: true },
    seq: { type: Number, min: 1 },
    innings: { type: Number, required: true },
    cycle: { type: Number, default: 1, required: true },
    over: { type: Number, required: true },
    ball: { type: Number, required: true },
    batterName: { type: String, default: "Unknown batter", maxlength: 60 },
    bowlerName: { type: String, default: "Unknown bowler", maxlength: 60 },
    batsman: { type: String, default: "Unknown batter", maxlength: 60 },
    bowler: { type: String, default: "Unknown bowler", maxlength: 60 },
    runs: { type: Number, required: true, min: 0, max: 11 },
    batterRuns: { type: Number, required: true, min: 0, max: 6 },
    extras: { type: Number, default: 0, min: 0, max: 5 },
    extraType: { type: String, enum: ["none", "wide", "no-ball", "bye", "leg-bye"], default: "none" },
    isLegal: { type: Boolean, default: true },
    wicket: { type: Boolean, default: false },
    wicketType: { type: String, default: "" },
    wicketType: { type: String, default: "" },
    commentary: { type: String, default: "" },
    scoreboard: { type: mongoose.Schema.Types.Mixed, default: null }
  },
  { timestamps: true }
);

ballSchema.index({ matchId: 1, sequence: 1 }, { unique: true });
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model("Ball", ballSchema);
