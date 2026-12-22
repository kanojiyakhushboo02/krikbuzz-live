const WebSocket = require("ws");
const Ball = require("./models/Ball");
const { subscribe } = require("./services/liveHub");
const { findMatch, getPublicMatchId, isValidMatchId } = require("./services/matchLookup");
const config = require("./config");
const { formatOvers, isLegalDelivery } = require("./services/scoreboard");

function isAllowedOrigin(origin) {
  return !origin || config.corsOrigin.split(",").map((value) => value.trim()).includes(origin);
}

function send(socket, value) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(value));
}

function serializeBall(ball, publicMatchId) {
  const scoreboard = ball.scoreboard || {};
  const score = scoreboard.score || {};
  const legalBalls = score.legalBalls || 0;
  const isLegal = ball.isLegal !== undefined
    ? ball.isLegal
    : isLegalDelivery({ extraType: ball.extraType || "none" });
  return {
    type: "ball",
    matchId: publicMatchId,
    seq: ball.seq ?? ball.sequence,
    innings: ball.innings,
    over: ball.over,
    ball: ball.ball,
    batsman: ball.batterName || ball.batsman,
    bowler: ball.bowlerName || ball.bowler,
    runs: ball.runs,
    batterRuns: ball.batterRuns ?? ball.runs,
    extras: ball.extras,
    extraType: ball.extraType,
    wicket: ball.wicket,
    isLegal,
    nextOverStarted: Math.floor(legalBalls / 6) + 1 === ball.over,
    commentary: ball.commentary,
    score: {
      runs: score.runs ?? ball.runs,
      wickets: score.wickets ?? (ball.wicket ? 1 : 0),
      overs: score.overs || formatOvers(legalBalls),
      runRate: scoreboard.runRate || 0
    },
    scoreboard
  };
}

function attachWebSocketServer(server) {
  const sockets = new WebSocket.Server({ noServer: true, maxPayload: 1024 });

  server.on("upgrade", (request, socket, head) => {
    let url;
    try {
      url = new URL(request.url, "http://localhost");
    } catch (error) {
      socket.destroy();
      return;
    }
    if (url.pathname !== "/ws") {
      socket.destroy();
      return;
    }
    const matchId = url.searchParams.get("matchId") || "";
    const sinceText = url.searchParams.get("since") || "0";
    const since = Number(sinceText);
    if (!isValidMatchId(matchId) || !/^\d+$/.test(sinceText) ||
      !Number.isSafeInteger(since) || since < 0 || !isAllowedOrigin(request.headers.origin)) {
      socket.write("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }

    sockets.handleUpgrade(request, socket, head, (client) => {
      sockets.emit("connection", client, request, matchId, since);
    });
  });

  sockets.on("connection", (client, request, matchId, since) => {
    (async () => {
      let unsubscribe = () => {};
      try {
        const match = await findMatch(matchId);
        if (!match) {
          client.close(1008, "Match not found");
          return;
        }
        const internalId = String(match._id);
        const publicMatchId = getPublicMatchId(match);
        let replaying = true;
        let latestSent = since;
        const pending = [];
        const maxPending = 5000;
        unsubscribe = subscribe(internalId, (event) => {
          if (replaying) {
            if (pending.length >= maxPending) {
              client.close(1013, "Replay buffer exceeded");
              return;
            }
            pending.push(event);
          } else if (Number.isSafeInteger(event.seq) && event.seq > latestSent) {
            send(client, event);
            latestSent = event.seq;
          } else if (event.type !== "ball") {
            send(client, event);
          }
        });
        client.on("close", unsubscribe);
        client.on("error", unsubscribe);

        const history = await Ball.find({ matchId: match._id, sequence: { $gt: since } })
          .sort({ sequence: 1 })
          .limit(10_001)
          .lean();
        if (history.length > 10_000) {
          client.close(1013, "Replay window too large; reconnect with a newer sequence");
          return;
        }
        for (const ball of history) {
          if (client.readyState !== WebSocket.OPEN) return;
          send(client, serializeBall(ball, publicMatchId));
          latestSent = Math.max(latestSent, ball.sequence);
        }
        pending.sort((a, b) => (a.seq || 0) - (b.seq || 0));
        for (const event of pending) {
          if (client.readyState !== WebSocket.OPEN) return;
          const sequence = event.seq;
          if (event.type === "ball" && sequence <= latestSent) continue;
          send(client, event);
          if (event.type === "ball") latestSent = sequence;
        }
        replaying = false;
        pending.length = 0;
        send(client, { type: "replay-complete", data: { latestSequence: latestSent } });
      } catch (error) {
        unsubscribe();
        send(client, { type: "error", data: { message: "Unable to replay match events." } });
        client.close(1011, "Replay failed");
      }
    })();
  });

  return sockets;
}

module.exports = { attachWebSocketServer };
