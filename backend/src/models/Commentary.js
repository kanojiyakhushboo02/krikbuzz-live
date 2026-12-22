const mongoose = require("mongoose");

const commentarySchema = new mongoose.Schema(
  {
    matchId: { type: mongoose.Schema.Types.ObjectId, ref: "Match", required: true, index: true },
    sequence: { type: Number, required: true },
    text: { type: String, required: true },
    source: { type: String, enum: ["fallback", "ai"], default: "fallback" }
  },
  { timestamps: true }
);

commentarySchema.index({ matchId: 1, sequence: 1 }, { unique: true });

module.exports = mongoose.model("Commentary", commentarySchema);
