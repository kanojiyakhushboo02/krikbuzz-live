const WebSocket = require("ws");
const { performance } = require("node:perf_hooks");

const endpoint = process.argv[2];
const count = Number(process.argv[3] || 50);
if (!endpoint || !Number.isInteger(count) || count < 1 || count > 1000) {
  console.error("Usage: npm run load -- ws://localhost:4000/ws?matchId=demo&since=0 [client-count]");
  process.exit(1);
}

let connected = 0;
let replayed = 0;
let failed = 0;
let finished = false;
let readyAt;
let firstLiveAfterReadyAt;
const clients = [];
const liveEvents = new Map();
const replayReady = new Set();
const timeoutHandle = setTimeout(() => finish("timeout"), 20_000);

function finish(reason, event) {
  if (finished) return;
  finished = true;
  clearTimeout(timeoutHandle);
  for (const client of clients) client.close();
  const arrivals = event ? [...event.arrivals.values()] : [];
  const firstArrival = arrivals.length ? Math.min(...arrivals) : null;
  const lastArrival = arrivals.length ? Math.max(...arrivals) : null;
  console.log(JSON.stringify({
    reason,
    target: count,
    connected,
    replayed,
    failed,
    liveSequence: event ? event.sequence : null,
    timeToFirstLiveEventMs: readyAt !== undefined && firstLiveAfterReadyAt !== undefined
      ? Number((firstLiveAfterReadyAt - readyAt).toFixed(2))
      : null,
    fanoutSpreadMs: firstArrival !== null && lastArrival !== null
      ? Number((lastArrival - firstArrival).toFixed(2))
      : null
  }));
  process.exitCode = reason === "complete" && connected === count && replayed === count && failed === 0 ? 0 : 1;
}

function receiveLiveEvent(clientIndex, event) {
  if (!Number.isSafeInteger(event.seq) || event.seq < 1 ||
    event.type !== "ball" || typeof event.matchId !== "string" ||
    !event.score || !Number.isFinite(event.score.runs) ||
    !Number.isFinite(event.score.wickets) || typeof event.score.overs !== "string" ||
    !Number.isFinite(event.score.runRate)) {
    failed += 1;
    finish("invalid-ball-event");
    return;
  }
  if (readyAt !== undefined && firstLiveAfterReadyAt === undefined) {
    firstLiveAfterReadyAt = performance.now();
  }
  let sample = liveEvents.get(event.seq);
  if (!sample) {
    sample = { sequence: event.seq, event, arrivals: new Map() };
    liveEvents.set(event.seq, sample);
  }
  if (!sample.arrivals.has(clientIndex)) {
    sample.arrivals.set(clientIndex, performance.now());
  }
  if (sample.arrivals.size === count) finish("complete", sample);
}

for (let index = 0; index < count; index += 1) {
  const client = new WebSocket(endpoint);
  clients.push(client);
  client.once("open", () => {
    connected += 1;
  });
  client.once("error", () => {
    failed += 1;
    finish("connection-error");
  });
  client.on("message", (payload) => {
    try {
      const event = JSON.parse(payload.toString());
      if (event.type === "replay-complete") {
        replayReady.add(index);
        replayed = replayReady.size;
        if (replayed === count) readyAt = performance.now();
      } else if (event.type === "ball" && replayReady.has(index)) {
        receiveLiveEvent(index, event);
      }
    } catch (error) {
      failed += 1;
      finish("invalid-message");
    }
  });
}
