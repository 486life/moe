const { app } = require('electron');

function getAutoStart() {
  return app.getLoginItemSettings().openAtLogin;
}

async function setAutoStart(enabled) {
  if (process.platform === 'win32') {
    app.setLoginItemSettings({
      openAtLogin: !!enabled,
      path: app.getPath('exe'),
    });
    return true;
  }
  app.setLoginItemSettings({ openAtLogin: !!enabled });
  return true;
}

module.exports = { getAutoStart, setAutoStart };
