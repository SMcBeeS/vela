const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const handler = require('../api/tmdb');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const key = 'vela.demo.1';
const movie = {
  media_type: 'movie', id: 42, title: 'North <Lights>', release_date: '2024-05-04',
  genre_ids: [18], vote_average: 7.6, poster_path: '/abc.jpg', backdrop_path: '/xyz.jpg',
};
const tv = { media_type: 'tv', id: 42, name: 'Northern Sky', genre_ids: [35], first_air_date: '2018-01-01' };

async function api(query) {
  const res = {
    code: 200,
    status(code) { this.code = code; return this; },
    setHeader() {},
    json(data) { return { status: this.code, ok: this.code === 200, json: async () => data }; },
  };
  return handler({ method: 'GET', query }, res);
}

function mockProvider(t) {
  process.env.TMDB_READ_ACCESS_TOKEN = 'test-only';
  return t.mock.method(global, 'fetch', async (url, options) => {
    const { pathname, searchParams } = new URL(url);
    assert.equal(options.headers.Authorization, 'Bearer test-only');
    assert.equal(searchParams.get('language'), 'en-US');
    const data = {
      '/3/trending/all/week': { results: [movie, tv] },
      '/3/discover/movie': { results: [movie] },
      '/3/discover/tv': { results: [tv] },
      '/3/search/multi': { results: searchParams.get('query') === 'North' ?
        [movie, tv, { id: 3, media_type: 'person' }] : [] },
      '/3/movie/42': { ...movie, runtime: 95, overview: 'Movie synopsis' },
      '/3/tv/42': { ...tv, seasons: [0, 1, 3].map(season_number => ({ season_number, episode_count: 1 })) },
      '/3/tv/42/season/1': { episodes: [{ episode_number: 1, name: 'Pilot' }] },
      '/3/tv/42/season/3': { episodes: [{ episode_number: 7, name: 'Return', overview: 'Welcome back' }] },
    }[pathname];
    return { ok: !!data, json: async () => data };
  });
}

// Run the page scripts in their actual order with browser requests routed to the function.
async function page(t, hash, saved) {
  const { window } = new JSDOM(fs.readFileSync('index.html', 'utf8'), {
    url: 'https://vela.test/#' + hash, runScripts: 'outside-only',
  });
  t.after(() => window.close());
  window.scrollTo = () => {};
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(new window.Event('close'));
  };
  window.fetch = path => api(Object.fromEntries(new URL(path, window.location.href).searchParams));
  if (saved) window.localStorage.setItem(key, saved);
  window.eval([...window.document.scripts].map(script =>
    fs.readFileSync(script.getAttribute('src'), 'utf8')).join('\n'));
  await wait(15);
  const $ = selector => window.document.querySelector(selector);
  $.save = () => window.localStorage.getItem(key);
  return $;
}

test('no credentials and upstream failures preserve previews and legacy progress', async t => {
  delete process.env.TMDB_READ_ACCESS_TOKEN;
  const fetch = t.mock.method(global, 'fetch', async () => { throw Error('private'); });
  assert.equal((await api({ view: 'movies' })).status, 503);
  const legacy = JSON.stringify({
    name: 'Alex', avatar: 'jjk', list: ['shogun'], history: [{ id: 'shogun', s: 1, e: 5, time: 123 }],
  });
  const $ = await page(t, 'home', legacy);
  assert.ok($('[data-do="detail"][data-id="last"]'));
  assert.equal(fetch.mock.callCount(), 0);
  $('.still[data-id="shogun"]').click();
  assert.equal($('#timeline').value, '123');
  $('[data-do="skip"]').click();
  $('[data-do="exit"]').click();
  process.env.TMDB_READ_ACCESS_TOKEN = 'test-only';
  const failed = await api({ view: 'movies' });
  assert.equal(failed.status, 502);
  assert.deepEqual(await failed.json(), { error: 'Catalog unavailable' });
  const home = await page(t, 'home', $.save());
  home('.still[data-id="shogun"]').click();
  assert.equal(home('#timeline').value, '133');
  const list = await page(t, 'list', $.save());
  list('.tile button').click();
  assert.equal(list('#details [data-do="watch"]').textContent, 'Resume');
  list('#details [data-do="watch"]').click();
  assert.equal(list('#timeline').value, '133');
  assert.match(list('#viewer').textContent, /Season 1 · Episode 5/);
  const movies = await page(t, 'movies');
  assert.ok(movies('[data-id="inception"]'));
});

test('home, discover and parameter validation', async t => {
  const fetch = mockProvider(t);
  for (const query of [{view:'details', id:'movie:1/credits'}, {view:'season', id:'movie:1', season:'1'}, {view:'videos'}])
    assert.equal((await api(query)).status, 400);
  assert.equal(fetch.mock.callCount(), 0);
  const $ = await page(t, 'home');
  assert.ok($('[data-id="movie:42"]'));
  assert.ok($('[data-id="tv:42"]'));
  assert.ok($('[data-id="dune"]'));
  const movies = await page(t, 'movies');
  assert.ok(movies('[data-id="movie:42"]'));
  const shows = await page(t, 'tv');
  assert.ok(shows('[data-id="tv:42"]'));
});

test('mixed search, filtering, metadata-only details, seasons and saved snapshots', async t => {
  mockProvider(t);
  const $ = await page(t, 'search');
  const input = $('.searchbox input');
  input.value = 'North';
  input.oninput();
  await wait(350);
  assert.equal($('#results').textContent, '2 titles');
  $('#genre').value = 'Drama';
  $('#genre').onchange();
  assert.equal($('#results').textContent, '1 title');
  $('[data-id="movie:42"]').click();
  await wait(10);
  assert.equal($('#details h2').textContent, movie.title);
  assert.match($('#details').textContent, /Movie synopsis/);
  assert.match($('#details .metadata').textContent, /7.6.*2024.*1h 35m/);
  assert.match($('.detail-art img').src, /xyz.jpg$/);
  assert.match($('.detail-poster').src, /abc.jpg$/);
  assert.equal($('#details [data-do="watch"]'), null);
  $('#details [data-do="save"]').click();
  $('#details .close').click();
  $('#genre').value = '';
  $('#genre').onchange();
  $('[data-id="tv:42"]').click();
  await wait(10);
  assert.match($('.detail-poster').src, /vela.svg$/);
  assert.match($('#episode-list').textContent, /Pilot/);
  assert.equal($('#details [data-do="watch"], #details [data-do="episode"]'), null);
  $('#season').value = '3';
  await $('#season').onchange();
  assert.match($('#episode-list').textContent, /Episode 7 · Return.*Welcome back/s);
  $('#details [data-do="save"]').click();
  $('#details .close').click();
  input.value = 'zzzzzz';
  input.oninput();
  await wait(350);
  assert.match($('#grid').textContent, /No titles found/);
  delete process.env.TMDB_READ_ACCESS_TOKEN;
  const list = await page(t, 'list', $.save());
  assert.ok(list('[data-id="movie:42"]'));
  list('[data-id="tv:42"]').click();
  await wait(10);
  assert.match(list('#details').textContent, /Additional details unavailable/);
  assert.equal(list('#details [data-do="watch"]'), null);
});

test('Vela sidebar, original features and My List survive navigation and reload', async t => {
  delete process.env.TMDB_READ_ACCESS_TOKEN;
  const $ = await page(t, 'home');
  assert.equal($('title').textContent, 'Vela — Home');
  assert.equal($('link[rel=icon]').getAttribute('href'), 'assets/vela.svg');
  assert.equal($('.brand').textContent, 'Vela');
  assert.equal($('nav').children.length, 6);
  assert.ok($('nav a[href="#addons"]'));
  assert.ok($('.banner.dune'));
  assert.ok($('.still[data-id="jjk"]'));
  $('.copy [data-do="save"]').click();
  $('.dots [data-id="1"]').click();
  assert.ok($('.banner.arcane'));
  const list = await page(t, 'list', $.save());
  assert.equal(list('title').textContent, 'Vela — My List');
  assert.ok(list('.tile [data-id="dune"]'));
});

test('keyboard search keeps its focused result when TMDB finishes', async t => {
  mockProvider(t);
  const $ = await page(t, 'search');
  const input = $('.searchbox input');
  const doc = input.ownerDocument;
  const keydown = key => doc.activeElement.dispatchEvent(
    new doc.defaultView.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
  );
  input.value = 'Dune';
  input.oninput();
  assert.match($('#results').textContent, /Searching/);
  assert.equal($('#grid').getAttribute('aria-busy'), 'true');
  keydown('ArrowDown');
  const card = $('#grid [data-id="dune"]');
  assert.equal(doc.activeElement, card);
  await wait(350);
  assert.equal(doc.activeElement, card);
  assert.equal($('#grid').getAttribute('aria-busy'), 'false');
  keydown('ArrowUp');
  assert.equal(doc.activeElement, input);
  keydown('Escape');
  assert.equal(input.value, '');
  input.value = 'North';
  input.oninput();
  assert.equal($('#grid .empty'), null);
  await wait(350);
  keydown('Enter');
  assert.equal($('#details').open, true);
  assert.equal($('#details h2').textContent, movie.title);
});

test('installed catalogs use exact cross-provider IDs and treat remote text as text', async t => {
  const $ = await page(t, 'addons');
  const win = $('main').ownerDocument.defaultView;
  const calls = [];
  const manifest = {
    id: 'test.library', name: '<img onerror="bad">', version: '1.0.0',
    types: ['series'], resources: ['catalog', 'meta'], catalogs: [{ id: 'shelf', type: 'series' }],
  };
  const item = { id: 'show:42', type: 'series', name: 'A <script> title', poster: 'javascript:bad' };
  const responses = {
    'https://streams.test/manifest.json': {
      ...manifest, id: 'test.video', name: 'Test video', catalogs: [],
      resources: [{ name: 'stream', types: ['series'], idPrefixes: ['episode:'] }],
    },
    'https://library.test/manifest.json': manifest,
    'https://library.test/catalog/series/shelf.json': { metas: [item] },
    'https://library.test/meta/series/show:42.json': { meta: { ...item,
      videos: [{ id: 'episode:abc/xyz', season: 4, episode: 7, title: 'Pilot' }] } },
    'https://streams.test/stream/series/episode:abc%2Fxyz.json': {
      streams: [{ infoHash: 'abc' }, { url: 'https://example.org/video.mp4', name: '<svg onload="bad">' }],
    },
  };
  win.fetch = async url => {
    calls.push(url);
    return { ok: !!responses[url], json: async () => responses[url] };
  };
  for (const name of ['streams', 'library']) {
    $('#manifest').value = 'stremio://' + name + '.test/manifest.json';
    $('.install-addon button').click();
    await wait(15);
  }
  assert.equal($('.providers img'), null);
  assert.equal($('.tile img').getAttribute('src'), 'assets/vela.svg');
  $('.tile button').click();
  await wait(20);
  assert.deepEqual(calls, Object.keys(responses));
  assert.equal($('#details h2').textContent, item.name);
  assert.equal($('.streams svg'), null);
  assert.match($('.streams').textContent, /Torrent/);
  assert.equal($('.streams button').textContent, 'Play');
  assert.equal($('#details [data-do="watch"]'), null);
  $('#details [data-do="save"]').click();
  $('#details .close').click();
  const saved = JSON.parse($.save());
  assert.equal(saved.addons.length, 2);
  assert.ok(!$.save().includes('video.mp4'));
  const list = await page(t, 'list', $.save());
  assert.equal(list('.tile strong').textContent, item.name);
  $('.providers .secondary').click();
  await wait(15);
  $('.tile button').click();
  await wait(20);
  assert.match($('.streams').textContent, /No matching/);
  $('#details .close').click();
  $('.remove-addon').click();
  $('.remove-addon').click();
  assert.equal(JSON.parse($.save()).addons.length, 0);
});
