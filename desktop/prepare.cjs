// Only stage public assets and the existing catalog handler. Never copy .env or the checkout.
const { cpSync, rmSync } = require('node:fs');
const path = require('node:path');
const destination = path.join(__dirname, 'ui');
rmSync(destination, { recursive: true, force: true });
for (const name of ['index.html', 'styles.css', 'assets', 'catalog.js', 'tmdb.js', 'icons.js',
  'stremio.js', 'addons.js', 'app.js', 'api/tmdb.js']) {
  cpSync(path.join(__dirname, '..', name), path.join(destination, name), { recursive: true });
}
