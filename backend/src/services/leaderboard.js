const Prediction = require("../models/Prediction");
const User = require("../models/User");
const mongoose = require("mongoose");

async function getLeaderboard(matchId) {
  const totals = await Prediction.aggregate([
    {
      $match: {
        matchId: new mongoose.Types.ObjectId(matchId),
      }
    },
    {
      $group: {
        _id: "$userId",
        points: { $sum: { $ifNull: ["$points", 0] } },
        predictions: { $sum: 1 },
        correct: { $sum: { $cond: [{ $eq: ["$points", 10] }, 1, 0] } }
      }
    },
    { $sort: { points: -1, predictions: -1, _id: 1 } },
    { $limit: 100 }
  ]);
  if (!totals.length) return [];
  const users = await User.find({ _id: { $in: totals.map((row) => row._id) } }).select("displayName").lean();
  const names = new Map(users.map((user) => [String(user._id), user.displayName]));
  return totals.map((row, index) => ({
    rank: index + 1,
    userId: String(row._id),
    name: names.get(String(row._id)) || "Player",
    displayName: names.get(String(row._id)) || "Player",
    points: row.points,
    totalPoints: row.points,
    predictions: row.predictions,
    totalPredictions: row.predictions,
    correctPredictions: row.correct,
    accuracy: row.predictions ? Number(((row.correct / row.predictions) * 100).toFixed(2)) : 0
  }));
}

module.exports = { getLeaderboard };
