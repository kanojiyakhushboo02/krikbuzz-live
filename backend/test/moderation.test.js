const test = require("node:test");
const assert = require("node:assert/strict");
const { moderateMessage } = require("../src/services/moderation");

test("moderation validates, blocks obvious abuse, and accepts only a safe provider verdict", async () => {
  const safeClassifier = async () => "SAFE";
  assert.deepEqual(await moderateMessage("  Great shot!  ", { classifier: safeClassifier }), {
    allowed: true,
    message: "Great shot!"
  });
  assert.equal((await moderateMessage("go die", { classifier: safeClassifier })).allowed, false);
  assert.equal((await moderateMessage("   ", { classifier: safeClassifier })).allowed, false);
  assert.equal((await moderateMessage("x".repeat(301), { classifier: safeClassifier })).allowed, false);
  assert.equal((await moderateMessage("personal attack", {
    classifier: async () => "UNSAFE"
  })).allowed, false);
});

test("moderation fails closed when disabled or the AI classifier is unavailable", async () => {
  await assert.rejects(moderateMessage("A nice shot", { available: false }), /unavailable/);
  await assert.rejects(moderateMessage("A nice shot", {
    classifier: async () => { throw new Error("provider down"); }
  }), /provider down/);
});
