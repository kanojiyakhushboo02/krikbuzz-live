const test = require("node:test");
const assert = require("node:assert/strict");
const chatRateLimit = require("../src/middleware/chatRateLimit");

function invoke(userId) {
  const response = {
    code: 200,
    body: null,
    headers: {},
    set(name, value) { this.headers[name] = value; return this; },
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; }
  };
  let continued = false;
  chatRateLimit({ user: { id: userId } }, response, () => { continued = true; });
  return { ...response, continued };
}

test("chat limiter enforces five messages in any rolling ten-second window", (t) => {
  const originalNow = Date.now;
  let now = 9_000;
  Date.now = () => now;
  t.after(() => { Date.now = originalNow; });

  for (let index = 0; index < 5; index += 1) {
    assert.equal(invoke("rolling-window-user").continued, true);
  }
  now = 11_000;
  const limited = invoke("rolling-window-user");
  assert.equal(limited.code, 429);
  assert.equal(limited.continued, false);
  assert.equal(limited.headers["Retry-After"], "8");

  now = 19_001;
  assert.equal(invoke("rolling-window-user").continued, true);
});
