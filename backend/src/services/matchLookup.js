const Match = require("../models/Match");

const isValidMatchId = (id) => id === "demo" || /^[a-f\d]{24}$/i.test(id);

function findMatch(publicId) {
  if (publicId === "demo") return Match.findOne({ $or: [{ matchId: "demo" }, { publicId: "demo" }] });
  if (!/^[a-f\d]{24}$/i.test(publicId)) return null;
  return Match.findById(publicId);
}

function getPublicMatchId(match) {
  return match.matchId || match.publicId || String(match._id);
}

module.exports = { findMatch, getPublicMatchId, isValidMatchId };
