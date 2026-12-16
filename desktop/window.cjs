const { app, BrowserWindow, ipcMain, protocol, session } = require('electron');
const { join } = require('node:path');
const { readFile, rm } = require('node:fs/promises');
const catalog = require('./ui/api/tmdb.js');

protocol.registerSchemesAsPrivileged([{ scheme: 'vela', privileges: {
  standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true,
} }]);

const origin = 'vela://app/';
const types = {
  html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml',
  jpg: 'image/jpeg', png: 'image/png', woff2: 'font/woff2',
};
async function serve(request, engine) {
  if (!request.url.startsWith(origin) || !['GET', 'HEAD'].includes(request.method))
    return new Response(null, { status: 403 });
  const url = new URL(request.url);
  if (url.pathname.startsWith('/media/')) return engine.serve(request);
  if (url.pathname === '/api/tmdb') {
    return catalog({ method: request.method, query: Object.fromEntries(url.searchParams) }, {
      code: 200, setHeader() {}, status(code) { this.code = code; return this; },
      json(data) { return Response.json(data, { status: this.code }); },
    });
  }
  const name = url.pathname.slice(1) || 'index.html';
  if (/^(?:assets\/[\w-]+\.(?:jpg|png|svg|woff2)|index\.html|styles\.css|[a-z]+\.js)$/.test(name)) {
    try {
      const bytes = await readFile(join(__dirname, 'ui', name));
      return new Response(bytes, { headers: {
        'Content-Type': types[name.split('.').pop()],
        'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; connect-src 'self' https:; media-src 'self' https: blob:; object-src 'none'; frame-src 'none'; base-uri 'none'",
      } });
    } catch {}
  }
  return new Response(null, { status: 404 });
}

async function launch(createClient) {
  await app.whenReady();
  const { Engine } = await import('./engine.mjs');
  const cache = join(app.getPath('userData'), 'torrent-cache');
  await rm(cache, { recursive: true, force: true, maxRetries: 4 });
  const engine = new Engine(cache, createClient);
  protocol.handle('vela', request => serve(request, engine));
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  const win = new BrowserWindow({
    width: 1340, height: 880, backgroundColor: '#101112', autoHideMenuBar: true,
    webPreferences: {
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      preload: join(__dirname, 'preload.cjs'),
    },
  });
  const contents = win.webContents;
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', event => event.preventDefault());
  for (const command of ['start', 'choose', 'stop']) {
    ipcMain.handle('torrent:' + command, async (event, source, index) => {
      if (event.sender !== contents || event.senderFrame !== contents.mainFrame ||
          event.senderFrame.url.split('#')[0] !== origin) return { error: 'Unauthorized' };
      try { return await engine[command](source, index); }
      catch { return { error: 'Torrent session unavailable.' }; }
    });
  }
  const stop = () => engine.stop().catch(() => {});
  contents.on('did-start-navigation', info => {
    if (info.isMainFrame && !info.isSameDocument) stop();
  });
  contents.on('render-process-gone', stop);
  app.once('before-quit', event => {
    event.preventDefault();
    stop().finally(() => app.quit());
  });
  await win.loadURL(origin);
  return { contents, engine };
}

module.exports = launch;
