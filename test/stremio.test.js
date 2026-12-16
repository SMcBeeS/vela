const test = require('node:test');
const assert = require('node:assert/strict');
const protocol = require('../stremio');

const spec = {
  id: 'org.example.cinema', name: 'Sample library', version: '1.0.0',
  types: ['movie', 'series'], idPrefixes: ['tt'],
  catalogs: [{ type: 'movie', id: 'staff/picks' }],
  resources: ['catalog', 'meta', { name: 'stream', types: ['series'], idPrefixes: ['part:'] },
    { name: 'subtitles', types: ['series'] }],
};
const provider = { ...protocol.manifest(spec), enabled: true,
  url: 'https://example.org/config/manifest.json?token=private' };

test('install URLs preserve provider configuration and reject insecure links', () => {
  assert.equal(protocol.normalize(' stremio://example.org/config/manifest.json?token=private '), provider.url);
  assert.equal(protocol.normalize(provider.url), provider.url);
  for (const link of ['http://example.org/manifest.json', 'https://name:pw@example.org/manifest.json',
    'stremio://example.org/configure', 'javascript:alert(1)', 'https://example.org/manifest.json#token'])
    assert.throws(() => protocol.normalize(link));
  for (const bad of [{ resources: [] }, { types: 'movie' }, { id: '' }, { catalogs: [{}] },
    { resources: [{ name: 'stream', types: ['movie'], idPrefixes: 'tt' }] },
    { behaviorHints: { configurationRequired: true } }])
    assert.throws(() => protocol.manifest({ ...spec, ...bad }));
});

test('short and long resource filters, catalog exception and disabled provider', () => {
  const supports = (...args) => protocol.supports(provider, ...args);
  assert.ok(supports('catalog', 'movie', 'staff/picks'));
  assert.ok(!supports('catalog', 'movie', 'unlisted'));
  assert.ok(!supports('meta', 'movie', '42'));
  assert.ok(supports('meta', 'series', 'tt123'));
  assert.ok(!supports('stream', 'movie', 'part:3'));
  assert.ok(!supports('stream', 'series', 'tt123'));
  assert.ok(supports('stream', 'series', 'part:3'));
  assert.ok(supports('subtitles', 'series', 'part:3'));
  assert.ok(!protocol.supports({ ...provider, enabled: false }, 'meta', 'movie', 'tt123'));
});

test('CORS transport preserves exact IDs, encodes extras, never logs errors with credentials', async t => {
  const calls = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    calls.push({ url, options });
    if (url.includes('/meta/')) throw new Error(url);
    return { ok: true, json: async () => ({ metas: [], streams: [], subtitles: [] }) };
  });
  await protocol.resource(provider, 'catalog', 'movie', 'staff/picks', { search: 'a & b' });
  await protocol.resource(provider, 'stream', 'series', 'part:03/special ?#');
  await protocol.resource(provider, 'subtitles', 'series', 'part:03', protocol.subtitleExtras({
    videoHash: 'abcd', videoSize: 500, filename: 'a b.mp4', password: 'secret',
  }));
  assert.deepEqual(calls.map(c => new URL(c.url).pathname), [
    '/config/catalog/movie/staff%2Fpicks/search=a%20%26%20b.json',
    '/config/stream/series/part:03%2Fspecial%20%3F%23.json',
    '/config/subtitles/series/part:03/videoHash=abcd&videoSize=500&filename=a%20b.mp4.json',
  ]);
  for (const { url, options } of calls) {
    assert.ok(url.endsWith('?token=private'));
    assert.equal(options.mode, 'cors');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
  }
  await assert.rejects(protocol.resource(provider, 'stream', 'series', '42'), /Unsupported/);
  assert.equal(calls.length, 3);
  await assert.rejects(protocol.resource(provider, 'meta', 'movie', 'tt42'), error =>
    error.message.includes('CORS') && !error.message.includes('private'));
});

test('only direct browser sources can play, and SRT is converted to WebVTT', async t => {
  const url = 'https://example.org/file.mp4';
  assert.equal(protocol.streamProblem({ url }), '');
  for (const stream of [{ url: 'http://example.org/file' }, { infoHash: 'abc' },
    { externalUrl: url }, { ytId: '123' }, { url: 'javascript:alert(0)' },
    { url, behaviorHints: { proxyHeaders: {} } }, { url, behaviorHints: { notWebReady: true } }])
    assert.ok(protocol.streamProblem(stream));
  t.mock.method(global, 'fetch', async () => ({
    ok: true, text: async () => '1\r\n00:00:01,150 --> 00:00:02,250\r\nHello',
  }));
  assert.equal(await protocol.captions('https://example.org/en.srt'),
    'WEBVTT\n\n1\n00:00:01.150 --> 00:00:02.250\nHello');
});

test('a stalled provider is aborted and reports a URL-free timeout', async t => {
  const original = setTimeout;
  t.mock.method(global, 'setTimeout', (callback, delay) => {
    assert.equal(delay, 10000);
    return original(callback, 1);
  });
  t.mock.method(global, 'fetch', (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error(url)));
  }));
  await assert.rejects(protocol.install(provider.url), { message: 'Source timed out.' });
});

test('web keeps torrent and magnet sources visible as desktop only', () => {
  const infoHash = '1234567890'.repeat(4);
  assert.equal(protocol.streamProblem({ infoHash, fileIdx: 0 }), 'Torrent · Desktop only');
  assert.equal(protocol.streamProblem({ url: 'magnet:?xt=urn:btih:' + infoHash }), 'Magnet · Desktop only');
});
