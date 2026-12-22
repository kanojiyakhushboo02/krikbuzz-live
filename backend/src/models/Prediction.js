const mongoose = require("mongoose");

const predictionSchema = new mongoose.Schema(
  {
    matchId: { type: mongoose.Schema.Types.ObjectId, ref: "Match", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    cycle: { type: Number, required: true, default: 1 },
    innings: { type: Number, required: true, min: 1, max: 2 },
    over: { type: Number, required: true, min: 1, max: 20 },
    bucket: { type: String, enum: ["0-5", "6-10", "11+"], required: true },
    points: { type: Number, default: null },
    status: { type: String, enum: ["pending", "scored"], default: "pending" }
  },
  { timestamps: true }
);

predictionSchema.index({ matchId: 1, userId: 1, cycle: 1, innings: 1, over: 1 }, { unique: true });

module.exports = mongoose.model("Prediction", predictionSchema);
