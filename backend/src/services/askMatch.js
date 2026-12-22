const ASK_REFUSAL_TEXT = "I cannot answer that accurately because the required information is not available in the current match data.";
const { getBatterRuns, getTotalRuns } = require("./scoreboard");

const allowedWords = new Set([
  "who", "who's", "what", "what's", "which", "how", "many", "is", "are", "was", "were",
  "the", "a", "an", "current", "match",   "top", "scorer", "scorers", "scoring", "highest", "fallen", "down", "lost", "individual",
  "score", "scored", "run", "runs", "rate", "wicket", "wickets", "batter", "batters",
  "batsman", "batsmen", "batting", "bowler", "bowlers", "bowling", "at", "strike", "now",
  "in", "of", "for", "last", "over", "do", "does", "they", "need", "needs", "required",
  "to", "win", "target", "team", "teams", "innings", "most", "leading", "please", "tell",
  "me", "give", "show", "can", "you", "has", "have", "made", "about", "scoreboard",
  "players", "standing", "status", "result", "winner", "home", "away", "playing", "highest",
  "total", "highestscore", "whats"
]);

function answerMatchQuestion(question, match, balls, scoreboard) {
  const q = question.toLowerCase().trim();
  const words = q.match(/[a-z]+(?:'[a-z]+)?/g) || [];
  if (!words.length || words.some((word) => !allowedWords.has(word))) {
    return { answer: ASK_REFUSAL_TEXT };
  }

  const intents = [];
  if (/\b(top scorer|top scorers|top run scorer|top-scoring|most runs|leading scorer|highest scorer|highest run scorer)\b/.test(q)) intents.push("topScorer");
  if (/\b(highest individual score|highest individual|highest score by (?:a )?(?:batter|player))\b/.test(q)) intents.push("highestIndividualScore");
  if (/\b(highest score|highest total|highest innings score)\b/.test(q)) intents.push("highestScore");
  if (/\b(run rate|scoring rate)\b/.test(q)) intents.push("runRate");
  if (/\b(current batter|current batsman|who'?s? batting|who is batting|batter now|batsman now)\b/.test(q)) intents.push("currentBatter");
  if (/\b(current bowler|who'?s? bowling|who is bowling|bowler now|bowling now)\b/.test(q)) intents.push("currentBowler");
  if (/\b(last over runs|runs (?:are )?(?:in|from|off) (?:the )?last over)\b/.test(q)) intents.push("lastOverRuns");
  if (/\b(required to win|required runs?|runs? required|runs? needed to win|need(?:s)? (?:\d+ )?runs? to win|need to win|target)\b/.test(q)) intents.push("requiredToWin");
  if (/\b(wickets?|how many wickets)\b/.test(q)) intents.push("wickets");
  if (/\b(current score|scoreboard|what is the score|what's the score|match score)\b/.test(q)) intents.push("score");
  if (/\b(status)\b/.test(q)) intents.push("status");
  if (/\b(result|winner)\b/.test(q)) intents.push("result");
  if (/\b(teams?|home|away|playing)\b/.test(q) && !intents.includes("topScorer")) intents.push("teams");
  if (intents.length === 0) return { answer: ASK_REFUSAL_TEXT };

  const currentInningsBalls = balls.filter((ball) => ball.innings === match.innings);
  const latestBall = currentInningsBalls.reduce((latest, ball) =>
    !latest || ball.sequence > latest.sequence ? ball : latest, null);
  const answers = [];

  for (const intent of intents) {
    if (intent === "topScorer") {
      const matchBatters = new Map();
      for (const ball of balls) {
        const name = ball.batterName || "Unknown batter";
        matchBatters.set(name, (matchBatters.get(name) || 0) + getBatterRuns(ball));
      }
      if (!matchBatters.size) return { answer: ASK_REFUSAL_TEXT };
      const topRuns = Math.max(...matchBatters.values());
      const top = [...matchBatters.entries()].filter(([, batterRuns]) => batterRuns === topRuns);
      answers.push(`${top.length > 1 ? "Top scorers" : "Top scorer"}: ${top.map(([name, batterRuns]) => `${name} (${batterRuns})`).join(", ")}.`);
    } else if (intent === "highestIndividualScore") {
      const individualRuns = new Map();
      for (const ball of balls) {
        const name = ball.batterName || "Unknown batter";
        individualRuns.set(name, (individualRuns.get(name) || 0) + getBatterRuns(ball));
      }
      if (!individualRuns.size) return { answer: ASK_REFUSAL_TEXT };
      const highest = Math.max(...individualRuns.values());
      const players = [...individualRuns.entries()]
        .filter(([, runs]) => runs === highest)
        .map(([name, runs]) => `${name} (${runs})`);
      answers.push(`Highest individual score: ${players.join(", ")}.`);
    } else if (intent === "highestScore") {
      const scoredInnings = scoreboard.inningsTotals.filter((innings) =>
        balls.some((ball) => ball.innings === innings.innings));
      if (!scoredInnings.length) return { answer: ASK_REFUSAL_TEXT };
      const highest = Math.max(...scoredInnings.map((innings) => innings.runs));
      const owners = scoredInnings.filter((innings) => innings.runs === highest).map((innings) =>
        `${innings.innings === 1 ? match.homeTeam : match.awayTeam} (${innings.runs})`);
      answers.push(`Highest innings score: ${owners.join(", ")}.`);
    } else if (intent === "runRate") {
      if (scoreboard.score.legalBalls === 0) return { answer: ASK_REFUSAL_TEXT };
      answers.push(`Current run rate: ${scoreboard.runRate}.`);
    } else if (intent === "currentBatter") {
      if (!latestBall || !latestBall.batterName || latestBall.wicket) return { answer: ASK_REFUSAL_TEXT };
      answers.push(`Current batter: ${latestBall.batterName}.`);
    } else if (intent === "currentBowler") {
      if (!latestBall || !latestBall.bowlerName) return { answer: ASK_REFUSAL_TEXT };
      const currentOverBalls = currentInningsBalls.filter((ball) => ball.over === latestBall.over);
      const legalBalls = currentOverBalls.filter((ball) => {
        const type = ball.extraType || (ball.extras ? "wide" : "none");
        return type !== "wide" && type !== "no-ball";
      }).length;
      if (legalBalls >= 6 && match.status !== "completed") return { answer: ASK_REFUSAL_TEXT };
      answers.push(`Current bowler: ${latestBall.bowlerName}.`);
    } else if (intent === "lastOverRuns") {
      if (!currentInningsBalls.length) return { answer: ASK_REFUSAL_TEXT };
      const byOver = new Map();
      for (const ball of currentInningsBalls) {
        const current = byOver.get(ball.over) || { runs: 0, legalBalls: 0 };
        current.runs += getTotalRuns(ball);
        const type = ball.extraType || (ball.extras ? "wide" : "none");
        if (type !== "wide" && type !== "no-ball") current.legalBalls += 1;
        byOver.set(ball.over, current);
      }
      const completedOvers = [...byOver.entries()].filter(([, over]) => over.legalBalls >= 6);
      const selected = completedOvers.length
        ? completedOvers[completedOvers.length - 1]
        : [...byOver.entries()].at(-1);
      answers.push(`Last over (${selected[0]}) runs: ${selected[1].runs}.`);
    } else if (intent === "requiredToWin") {
      if (match.innings !== 2 || !balls.some((ball) => ball.innings === 1)) return { answer: ASK_REFUSAL_TEXT };
      const firstInningsRuns = balls
        .filter((ball) => ball.innings === 1)
        .reduce((sum, ball) => sum + getTotalRuns(ball), 0);
      const required = Math.max(0, firstInningsRuns + 1 - scoreboard.score.runs);
      answers.push(`Runs required to win: ${required}.`);
    } else if (intent === "wickets") {
      answers.push(`Wickets lost: ${scoreboard.score.wickets}.`);
    } else if (intent === "score") {
      answers.push(`Current score: ${scoreboard.score.runs}/${scoreboard.score.wickets} in ${scoreboard.score.overs} overs.`);
    } else if (intent === "status") {
      answers.push(`Match status: ${match.status}.`);
    } else if (intent === "result") {
      if (match.status !== "completed" || !match.result) return { answer: ASK_REFUSAL_TEXT };
      answers.push(`Match result: ${match.result}.`);
    } else if (intent === "teams") {
      answers.push(`Teams: ${match.homeTeam} (home) and ${match.awayTeam} (away).`);
    }
  }

  return { answer: answers.join(" ") };
}

module.exports = { ASK_REFUSAL_TEXT, answerMatchQuestion };
