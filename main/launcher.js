const { shell } = require('electron');
const { exec } = require('child_process');

function launch(item) {
  switch (item.type) {
    case 'url':
      shell.openExternal(item.url);
      break;
    case 'folder':
      shell.openPath(item.url);
      break;
    case 'app':
      exec(`start "" "${item.url}"`, (err) => {
        if (err) console.error('Failed to launch app:', err);
      });
      break;
    default:
      console.error('Unknown item type:', item.type);
  }
}

module.exports = { launch };