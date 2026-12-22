const Match = require("../models/Match");
const Commentary = require("../models/Commentary");
const Ball = require("../models/Ball");
const config = require("../config");
const { getPublicMatchId } = require("./matchLookup");

function fallbackText(ball) {
  const batterRuns = ball.batterRuns ?? (ball.runs || 0);
  if (ball.wicket) return `Wicket! ${ball.innings === 1 ? "First" : "Second"} innings at ${ball.over}.${ball.ball}.`;
  if (ball.extraType === "wide") return `Wide; ${ball.extras} extra run${ball.extras === 1 ? "" : "s"} added.`;
  if (ball.extraType === "no-ball") {
    return `No-ball; ${ball.batterRuns ?? ball.runs ?? 0} batter run${(ball.batterRuns ?? ball.runs ?? 0) === 1 ? "" : "s"} and ${ball.extras} extra run${ball.extras === 1 ? "" : "s"}.`;
  }
  if (ball.extraType === "bye" || ball.extraType === "leg-bye") {
    return `${ball.extras} ${ball.extraType === "bye" ? "bye" : "leg-bye"} run${ball.extras === 1 ? "" : "s"}.`;
  }
  if (batterRuns === 4) return "Driven away to the boundary for four.";
  if (batterRuns === 6) return "That's launched over the rope for six!";
  if (batterRuns > 0) return `${batterRuns} run${batterRuns === 1 ? "" : "s"} taken.`;
  if (ball.extras) return `${ball.extras} extra${ball.extras === 1 ? "" : "s"} conceded.`;
  return "A dot ball; the fielding side keeps it tight.";
}

async function generateWithGoogle(ball, match, fallback) {
  if (!config.googleApiKey) return null;
  let timeout;
  try {
    // The provider is loaded and called only when an API key is configured.
    const { GoogleGenAI } = require("@google/genai");
    const ai = new GoogleGenAI({ apiKey: config.googleApiKey });
    const response = await Promise.race([
      ai.models.generateContent({
        model: config.googleModel,
        contents: `Write one short, factual cricket commentary sentence (maximum 24 words). ` +
          `Match: ${match.homeTeam} vs ${match.awayTeam}. Innings ${ball.innings}, ` +
          `over ${ball.over}.${ball.ball}. Batter runs ${ball.batterRuns ?? ball.runs}, ` +
          `extras ${ball.extras}, extra type ${ball.extraType}, wicket ${ball.wicket}. ` +
          `Do not invent player names, statistics, or events.`
      }),
      new Promise((resolve, reject) => {
        timeout = setTimeout(() => reject(new Error("Commentary provider timed out.")), config.googleTimeoutMs);
      })
    ]);
    const text = response.text && response.text.trim();
    return text && text.length <= 240 ? text : null;
  } catch (error) {
    console.warn("AI commentary unavailable; keeping deterministic fallback:", error.message);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function createBallCommentary(ball, match) {
  const fallback = fallbackText(ball);
  const entry = await Commentary.create({
    matchId: match._id,
    sequence: ball.sequence,
    text: fallback,
    source: "fallback"
  });

  if (config.googleApiKey) {
    generateWithGoogle(ball, match, fallback)
      .then(async (text) => {
        if (!text) return;
        const updated = await Commentary.findOneAndUpdate(
          { matchId: match._id, sequence: ball.sequence },
          { text, source: "ai" },
          { new: true }
        ).lean();
        if (updated) {
          await Ball.updateOne(
            { matchId: match._id, sequence: ball.sequence },
            { commentary: text }
          );
          const { publish } = require("./liveHub");
          publish(String(match._id), {
            type: "commentary",
            matchId: getPublicMatchId(match),
            seq: ball.sequence,
            commentary: text
          });
        }
      })
      .catch((error) => {
        console.error("AI commentary update failed; fallback remains stored:", error.message);
      });
  }
  return entry.toObject();
}

module.exports = { createBallCommentary, fallbackText };
