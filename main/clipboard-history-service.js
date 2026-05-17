function createClipboardHistoryService({ clipboard, store, intervalMs = 1000, logger = console }) {
  let timer = null;
  let lastText = '';

  function pollOnce() {
    try {
      const text = clipboard.readText();
      if (typeof text !== 'string' || text.length === 0 || text === lastText) return;

      lastText = text;
      store.upsertClipboardText(text);
    } catch (error) {
      logger.error('Failed to capture clipboard text:', error);
    }
  }

  function start() {
    if (timer) return;
    pollOnce();
    timer = setInterval(pollOnce, intervalMs);
  }

  function stop() {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
  }

  return { start, stop, pollOnce };
}

module.exports = { createClipboardHistoryService };
