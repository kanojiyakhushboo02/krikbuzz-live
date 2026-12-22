const windows = new Map();
const WINDOW_MS = 10_000;
const MAX_MESSAGES = 5;

function chatRateLimit(req, res, next) {
  const key = String(req.user.id);
  const now = Date.now();
  const recent = (windows.get(key) || []).filter((timestamp) => now - timestamp < WINDOW_MS);

  if (recent.length >= MAX_MESSAGES) {
    windows.set(key, recent);
    res.set("Retry-After", String(Math.max(1, Math.ceil((recent[0] + WINDOW_MS - now) / 1000))));
    return res.status(429).json({ error: "Chat rate limit exceeded." });
  }

  recent.push(now);
  windows.set(key, recent);
  if (windows.size > 10_000) {
    for (const [userId, timestamps] of windows) {
      if (!timestamps.some((timestamp) => now - timestamp < WINDOW_MS)) windows.delete(userId);
    }
  }
  return next();
}

module.exports = chatRateLimit;
