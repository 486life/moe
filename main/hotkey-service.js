function createHotkeyService({ globalShortcut, onHotkey, logger = console }) {
  let currentAccelerator = null;

  function register(accelerator) {
    if (!accelerator) return false;

    if (currentAccelerator) {
      globalShortcut.unregister(currentAccelerator);
    }

    const success = globalShortcut.register(accelerator, onHotkey);
    if (!success) {
      if (currentAccelerator) {
        globalShortcut.register(currentAccelerator, onHotkey);
      }
      logger.error(`Failed to register hotkey: ${accelerator}`);
      return false;
    }

    currentAccelerator = accelerator;
    return true;
  }

  function unregisterAll() {
    globalShortcut.unregisterAll();
    currentAccelerator = null;
  }

  return {
    register,
    unregisterAll,
  };
}

module.exports = {
  createHotkeyService,
};
