const { BrowserWindow, screen } = require('electron');
const path = require('path');

const SEARCH_WINDOW_WIDTH = 680;
const SEARCH_WINDOW_HEIGHT = 520;

function getSearchWindowBounds() {
  const { width: screenWidth, height: screenHeight } = screen.getPrimaryDisplay().workAreaSize;
  return {
    width: SEARCH_WINDOW_WIDTH,
    height: SEARCH_WINDOW_HEIGHT,
    x: Math.round((screenWidth - SEARCH_WINDOW_WIDTH) / 2),
    y: Math.round(screenHeight * 0.3),
  };
}

function createWindowManager() {
  let searchWindow = null;
  let searchVisible = false;
  let manageWindow = null;

  function hideSearch() {
    if (!searchWindow) return;
    searchVisible = false;
    searchWindow.setIgnoreMouseEvents(true, { forward: true });
    searchWindow.webContents.send('search:hidden');
    searchWindow.hide();
  }

  function showSearch() {
    if (!searchWindow) return;
    searchVisible = true;
    searchWindow.setBounds(getSearchWindowBounds());
    searchWindow.setOpacity(0);
    searchWindow.show();
    searchWindow.setIgnoreMouseEvents(false);
    searchWindow.webContents.send('search:focus');
    setTimeout(() => {
      if (searchWindow && searchVisible) searchWindow.setOpacity(1);
    }, 16);
    searchWindow.focus();
  }

  function toggleSearch() {
    if (!searchWindow) return;
    if (searchVisible) {
      hideSearch();
    } else {
      showSearch();
    }
  }

  function createSearchWindow() {
    searchWindow = new BrowserWindow({
      ...getSearchWindowBounds(),
      maxWidth: SEARCH_WINDOW_WIDTH,
      maxHeight: SEARCH_WINDOW_HEIGHT,
      frame: false,
      transparent: true,
      resizable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      show: false,
      webPreferences: {
        preload: path.join(__dirname, '..', 'preload', 'search-preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    searchWindow.loadFile(path.join(__dirname, '..', 'renderer', 'search', 'index.html'));
    searchWindow.on('ready-to-show', showSearch);
    searchWindow.on('blur', hideSearch);
    searchWindow.on('closed', () => {
      searchWindow = null;
      searchVisible = false;
    });

    return searchWindow;
  }

  function createManageWindow() {
    manageWindow = new BrowserWindow({
      width: 900,
      height: 600,
      minWidth: 700,
      minHeight: 500,
      title: 'moe - 管理',
      webPreferences: {
        preload: path.join(__dirname, '..', 'preload', 'manage-preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    manageWindow.loadFile(path.join(__dirname, '..', 'renderer', 'manage', 'index.html'));
    manageWindow.on('closed', () => {
      manageWindow = null;
    });

    return manageWindow;
  }

  function showManageWindow() {
    hideSearch();
    if (!manageWindow) {
      createManageWindow();
    }
    manageWindow.show();
    manageWindow.focus();
  }

  function setSearchClickThrough(through) {
    if (searchWindow) {
      searchWindow.setIgnoreMouseEvents(through, { forward: true });
    }
  }

  return {
    createSearchWindow,
    hideSearch,
    showManageWindow,
    setSearchClickThrough,
    toggleSearch,
  };
}

module.exports = {
  createWindowManager,
};
