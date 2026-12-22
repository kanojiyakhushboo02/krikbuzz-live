const subscribers = new Map();

function subscribe(matchId, listener) {
  let listeners = subscribers.get(matchId);
  if (!listeners) {
    listeners = new Set();
    subscribers.set(matchId, listeners);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) subscribers.delete(matchId);
  };
}

function publish(matchId, event) {
  const listeners = subscribers.get(matchId);
  if (!listeners) return;
  for (const listener of listeners) {
    try {
      listener(event);
    } catch (error) {
      // One disconnected client must not disrupt delivery to other subscribers.
    }
  }
}

function getSubscriberCount(matchId) {
  return subscribers.get(matchId)?.size || 0;
}

module.exports = { subscribe, publish, getSubscriberCount };
