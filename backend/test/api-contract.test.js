const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { createApp } = require("../src/app");

test("health and protected match contracts are mounted", async (t) => {
  const server = http.createServer(createApp());
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  const health = await fetch(`${base}/api/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: "ok" });

  for (const origin of ["http://localhost:5173", "http://10.134.91.37:5173"]) {
    const preflight = await fetch(`${base}/api/health`, {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "GET"
      }
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), origin);
  }

  const me = await fetch(`${base}/api/auth/me`);
  assert.equal(me.status, 401);

  const adminInspection = await fetch(`${base}/api/matches/demo/admin`);
  assert.equal(adminInspection.status, 401);

  const ask = await fetch(`${base}/api/matches/demo/ask`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question: "What is the score?" })
  });
  assert.equal(ask.status, 401);

  const invalidSince = await fetch(`${base}/api/matches/demo/balls?since=invalid`);
  assert.equal(invalidSince.status, 400);
});
