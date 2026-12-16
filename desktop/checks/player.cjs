// Run with Electron. All discovery and remote HTTPS traffic is replaced locally.
const { app, session } = require('electron');
const launch = require('../window.cjs');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const { mkdtempSync, writeFileSync, existsSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { setTimeout: delay } = require('node:timers/promises');

const root = mkdtempSync(join(tmpdir(), 'vela-check-'));
app.setPath('userData', root);
let seed, engine, torrent;
const options = { dht: false, tracker: false, webSeeds: false, lsd: false, natUpnp: false, natPmp: false, utp: false };

async function run() {
  await app.whenReady();
  const { default: WebTorrent } = await import('webtorrent');
  const paths = ['0.txt', '1.webm', '2.webm', '3.mp4'].map(name => join(root, name));
  writeFileSync(paths[0], 'No video');
  writeFileSync(paths[3], Buffer.alloc(65536));
  for (const i of [1, 2]) {
    execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24',
      '-t', String(i === 1 ? 4 : 32), '-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8',
      '-b:v', '1300k', '-g', '24', paths[i]]);
  }
  seed = new WebTorrent(options);
  const { infoHash } = await new Promise(resolve => seed.seed(paths, { name: 'Original', announce: [], path: join(root, 'seed') }, resolve));
  const meta = { id: 'local1', type: 'movie', name: 'Motion test', description: 'Locally seeded video' };
  const responses = {
    '/manifest.json': { id: 'local.check', name: 'Local', version: '1.0.0', types: ['movie'],
      resources: ['catalog', 'meta', 'stream', 'subtitles'], catalogs: [{ id: 'films', type: 'movie' }] },
    '/catalog/movie/films.json': { metas: [meta] },
    '/meta/movie/local1.json': { meta },
    '/stream/movie/local1.json': { streams: [
      { name: 'Indexed', infoHash, fileIdx: 2 },
      { name: 'Choose', url: 'magnet:?xt=urn:btih:' + infoHash },
      { name: 'Invalid', infoHash, fileIdx: 0 },
      { name: 'Undecodable', infoHash, fileIdx: 3 },
    ] },
    '/subtitles/movie/local1.json': { subtitles: [{ lang: 'English', url: 'https://fixture.invalid/en.vtt' }] },
  };
  session.defaultSession.protocol.handle('https', req => {
    const url = new URL(req.url);
    if (url.host !== 'fixture.invalid') return new Response(null, { status: 403 });
    const headers = { 'Access-Control-Allow-Origin': '*' };
    if (url.pathname === '/en.vtt') return new Response('WEBVTT\n\n00:00:00.000 --> 00:00:30.000\nMotion\n', { headers });
    return Response.json(responses[url.pathname] || {}, { headers });
  });
  const result = await launch(() => {
    const client = new WebTorrent({ ...options, downloadLimit: 420000 });
    client.on('add', item => {
      torrent = item;
      item.once('infoHash', () => item.addPeer('127.0.0.1:' + seed.torrentPort));
    });
    return client;
  });
  engine = result.engine;
  const contents = result.contents;
  const js = code => contents.executeJavaScript(code, true);
  const wait = async code => {
    for (let i = 0; i < 300; i++) {
      if (await js(code)) return;
      await delay(75);
    }
    throw new Error(code + ' timed out: ' + await js('document.body.innerText.slice(-400)'));
  };
  const click = async (selector, index = 0) => {
    const target = 'document.querySelectorAll(' + JSON.stringify(selector) + ')[' + index + ']';
    await wait('!!' + target);
    await js(target + '.click()');
  };
  await click('nav a[href="#addons"]');
  await js('document.querySelector("#manifest").value="https://fixture.invalid/manifest.json"');
  await click('.install-addon button');
  await click('.tile button');
  await wait('document.querySelectorAll(".streams button").length === 4');
  assert.ok(!engine.current && !torrent);
  await click('.streams button', 0);
  const video = 'document.querySelector("video")';
  await wait(video + '?.currentTime > 0.1');
  assert.equal(engine.current.file.name, '2.webm');
  assert.ok(torrent.downloaded < engine.current.file.length);
  console.log('Indexed playback before completion:', torrent.downloaded, '/', engine.current.file.length);
  await wait('document.querySelector(".stream-bar select").options.length > 1');
  await js('const captions = document.querySelector(".stream-bar select"); captions.selectedIndex=1; captions.onchange()');
  await wait(video + '.textTracks[0]?.activeCues?.length');
  await js(video + '.currentTime=21');
  await wait(video + '.currentTime > 21.1 && !' + video + '.seeking');
  console.log('Captions and seek passed');
  const first = engine.current.url;
  await click('#viewer [data-do=exit]');
  await wait('!document.querySelector("video")');
  await engine.cleanup;
  assert.equal(existsSync(engine.path), false);
  assert.equal(engine.serve(new Request(first)).status, 404);
  await new Promise(resolve => {
    contents.once('did-finish-load', resolve);
    contents.reload();
  });
  await click('nav a[href="#home"]');
  await click('.still[data-id^="addon:"]');
  await click('.streams button', 1);
  await wait('document.querySelectorAll(".torrent-choice button").length === 3');
  assert.equal(torrent.downloaded, 0);
  await click('.torrent-choice button', 1);
  await wait(video + '?.currentTime > 21.1 && !' + video + '.seeking && !' + video + '.paused');
  assert.equal(engine.current.file.name, '2.webm');
  console.log('Magnet choice and resume passed');
  await click('#viewer [data-do=exit]');
  await wait('!document.querySelector("video")');
  await click('.still[data-id^="addon:"]');
  await click('.streams button', 2);
  await wait('document.querySelector(".torrent-choice")?.innerText.includes("missing")');
  await engine.cleanup;
  assert.equal(existsSync(engine.path), false);
  console.log('Exact invalid file index and cleanup passed');
  await click('#viewer [data-do=exit]');
  await wait('!document.querySelector(".torrent-choice")');
  await click('.still[data-id^="addon:"]');
  await click('.streams button', 3);
  await wait('document.querySelector(".stream-message")?.innerText.includes("unsupported")');
  await engine.cleanup;
  assert.equal(existsSync(engine.path), false);
  console.log('Undecodable media released');
  await click('#viewer [data-do=exit]');
  await wait('!document.querySelector("video")');
  await click('.still[data-id^="addon:"]');
  await click('.streams button', 1);
  await wait('!!document.querySelector(".torrent-choice button")');
  await click('#viewer [data-do=exit]');
  await wait('!document.querySelector(".torrent-choice")');
  await engine.cleanup;
  assert.equal(engine.current, null);
  assert.equal(existsSync(engine.path), false);
  console.log('Cancelled file picker released');
}

run().then(() => finish(0), error => { console.error(error); return finish(1); });
async function finish(code) {
  await engine?.stop();
  if (seed) await new Promise(resolve => seed.destroy(resolve));
  try { rmSync(root, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  app.exit(code);
}
