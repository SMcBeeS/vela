const { app } = require('electron');
const launch = require('./window.cjs');

if (!app.requestSingleInstanceLock()) app.quit();
else launch().catch(() => {
  console.error('Unable to initialize Vela Desktop.');
  app.quit();
});
