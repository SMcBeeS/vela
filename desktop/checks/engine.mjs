import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import WebTorrent from 'webtorrent';
import { Engine, hashOf } from '../engine.mjs';

const hash = 'abcdef0123'.repeat(4);
test('only a v1 hash reaches the client', async () => {
  assert.equal(hashOf(hash.toUpperCase()), hash);
  assert.equal(hashOf('magnet:?xt=urn:btih:' + hash + '&xs=http://localhost&tr=udp://localhost'), hash);
  assert.equal(hashOf('magnet:?xt=urn:btih:' + 'A'.repeat(32)), '0'.repeat(40));
  const engine = new Engine('', () => assert.fail('unexpected client'));
  for (const input of [null, [], {}, 'file:///tmp', 'magnet:?xt=urn:btih:bad', hash + 'x', 'https://example.org']) {
    assert.equal(hashOf(input), undefined);
    assert.match((await engine.start(input)).error, /Invalid/);
  }
  for (const index of [null, false, -1, '1', 1.2, Infinity])
    assert.match((await engine.start(hash, index)).error, /Invalid/);
  assert.equal(engine.current, undefined);
});

test('no peers and early cancellation release a real client', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'vela-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const engine = new Engine(join(dir, 'cache'), () => new WebTorrent({
    dht: false, tracker: false, lsd: false, natUpnp: false, natPmp: false, utp: false,
  }), 100);
  assert.match((await engine.start(hash)).error, /No peers/);
  await engine.cleanup;
  assert.equal(existsSync(engine.path), false);
  const pending = engine.start(hash);
  await engine.stop();
  assert.ok((await pending).error);
  assert.equal(engine.current, null);
});

test('media capabilities only expose the chosen bytes and expire on stop', async () => {
  const engine = new Engine('');
  const file = {
    name: 'sample.mp4', length: 6,
    stream: ({ start, end }) => new Blob(['abcdef'.slice(start, end + 1)]).stream(),
  };
  engine.current = { files: [file] };
  assert.ok(engine.choose('0').error);
  const { url } = engine.choose(0);
  const serve = range => engine.serve(new Request(url, { headers: { range } }));
  assert.equal(engine.serve(new Request(url + 'x')).status, 404);
  assert.equal(await serve('bytes=0-0').text(), 'a');
  assert.equal(await serve('bytes=2-4').text(), 'cde');
  assert.equal(await serve('bytes=4-').text(), 'ef');
  assert.equal(await serve('bytes=-3').text(), 'def');
  assert.equal(serve('bytes=1-100').headers.get('Content-Range'), 'bytes 1-5/6');
  assert.equal(serve('bytes=1-').status, 206);
  for (const range of ['bytes=-', 'bytes=6-', 'bytes=5-2', 'bytes=1-2,4-5'])
    assert.equal(serve(range).status, 416);
  await engine.stop();
  assert.equal(serve('bytes=0-').status, 404);
});
