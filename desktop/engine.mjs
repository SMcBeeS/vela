import WebTorrent from 'webtorrent';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

const formats = new Map(Object.entries({
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska',
  mov: 'video/quicktime', ogv: 'video/ogg',
}));
const mime = file => formats.get(file.name.split('.').pop().toLowerCase());
const validIndex = index => Number.isSafeInteger(index) && index >= 0;
const unavailable = { error: 'Torrent unavailable. Check peers or try another source.' };

// Only pass a v1 hash into WebTorrent. Never let an add-on supply a path, web seed,
// explicit peer, metadata URL or tracker endpoint to the main process.
export function hashOf(source) {
  if (typeof source !== 'string' || source.length > 16384) return;
  if (/^[a-f0-9]{40}$/i.test(source)) return source.toLowerCase();
  if (!/^magnet:\?/i.test(source)) return;
  const topics = new URL(source).searchParams.getAll('xt').filter(t => /^urn:btih:/i.test(t));
  if (topics.length !== 1) return;
  const hash = topics[0].slice(9);
  if (/^[a-f0-9]{40}$/i.test(hash)) return hash.toLowerCase();
  if (!/^[a-z2-7]{32}$/i.test(hash)) return;
  const bits = [...hash.toUpperCase()].map(c =>
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('');
  return bits.match(/.{4}/g).map(part => parseInt(part, 2).toString(16)).join('');
}

// Numeric piece names keep untrusted torrent paths off disk. An empty store
// reports cache misses without issuing thousands of filesystem calls at startup.
class Pieces {
  constructor(size, { path }) {
    this.chunkLength = size;
    this.path = path;
    this.present = new Set();
    this.pending = new Set();
  }
  put(index, data, cb) {
    const task = writeFile(join(this.path, String(index)), data);
    this.pending.add(task);
    task.then(() => {
      this.present.add(index);
      cb();
    }, cb).finally(() => this.pending.delete(task));
  }
  get(index, opts, cb) {
    if (typeof opts === 'function') return this.get(index, {}, opts);
    if (!this.present.has(index)) return queueMicrotask(() => cb(new Error('Missing piece')));
    const start = opts?.offset || 0;
    readFile(join(this.path, String(index))).then(data =>
      cb(null, data.subarray(start, start + (opts?.length ?? data.length))), cb);
  }
  close(cb) { Promise.allSettled(this.pending).then(() => cb()); }
}

export class Engine {
  constructor(path, create = () => new WebTorrent({
    tracker: false, webSeeds: false, lsd: false, natUpnp: false, natPmp: false, utp: false,
  }), timeout = 45000) {
    this.path = path;
    this.create = create;
    this.timeout = timeout;
    this.cleanup = Promise.resolve();
  }

  stop() {
    const session = this.current;
    this.current = null;
    clearTimeout(session?.timer);
    session?.resolve?.(unavailable);
    if (session?.directory) {
      this.cleanup = session.directory.then(async () => {
        if (session.client && !session.client.destroyed)
          await new Promise(resolve => session.client.destroy(resolve));
        await rm(this.path, { recursive: true, force: true, maxRetries: 4 });
      });
    }
    return this.cleanup;
  }

  async start(source, index) {
    const hash = hashOf(source);
    if (!hash || (index !== undefined && !validIndex(index))) return { error: 'Invalid torrent link or file index.' };
    const pending = this.stop();
    const session = {};
    this.current = session;
    try {
      await pending;
      if (this.current !== session) return unavailable;
      session.directory = mkdir(this.path, { recursive: true });
      await session.directory;
      if (this.current !== session) return unavailable;
      const client = session.client = this.create();
      return await new Promise(resolve => {
        session.resolve = resolve;
        const fail = (reason = unavailable) => {
          if (this.current !== session) return;
          resolve(reason);
          this.stop().catch(() => {});
        };
        session.timer = setTimeout(() => fail({ error: 'No peers provided metadata. Try another source.' }), this.timeout);
        client.on('error', () => fail());
        const torrent = client.add(hash, { deselect: true, store: Pieces, storeCacheSlots: 0, path: this.path });
        torrent.on('error', () => fail());
        torrent.once('metadata', () => {
          if (!Number.isSafeInteger(torrent.length) || torrent.length <= 0 || torrent.length > 16 * 2 ** 30 ||
              torrent.files.length > 4096 || torrent.pieceLength > 16 * 2 ** 20 ||
              torrent.pieces.length > 262144 || Math.ceil(torrent.length / torrent.pieceLength) !== torrent.pieces.length ||
              torrent.files.some(f => !validIndex(f.length))) {
            fail({ error: 'Invalid torrent or exceeds the 16 GiB session limit.' });
          }
        });
        torrent.once('ready', () => {
          if (this.current !== session) return;
          clearTimeout(session.timer);
          session.files = torrent.files;
          const files = torrent.files.flatMap((file, index) =>
            file.length && mime(file) ? [{ index, name: file.path }] : []);
          if (!files.length || (index !== undefined && !files.some(f => f.index === index)))
            return fail({ error: 'Requested video is missing or unsupported.' });
          if (index === undefined && files.length > 1) {
            session.timer = setTimeout(() => fail(), 300000);
            resolve({ files });
          } else resolve(this.choose(index ?? files[0].index));
        });
      });
    } catch {
      if (this.current === session) await this.stop().catch(() => {});
      return unavailable;
    }
  }

  choose(index) {
    const session = this.current;
    const file = validIndex(index) && session?.files?.[index];
    if (!file?.length || !mime(file) || session.file) return unavailable;
    clearTimeout(session.timer);
    session.file = file;
    session.url = 'vela://app/media/' + randomUUID();
    return { url: session.url };
  }

  serve(request) {
    if (!this.current?.file || this.current.url !== request.url) return new Response(null, { status: 404 });
    const file = this.current.file;
    const length = file.length;
    const headers = {
      'Content-Type': mime(file), 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store',
      'Cross-Origin-Resource-Policy': 'same-origin', 'X-Content-Type-Options': 'nosniff',
    };
    let start = 0, end = length - 1;
    const range = request.headers.get('range');
    if (range !== null) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match) {
        start = match[1] ? Number(match[1]) : Math.max(0, length - Number(match[2]));
        if (match[1] && match[2]) end = Math.min(end, Number(match[2]));
      }
      if (!match || start > end) return new Response(null, {
        status: 416, headers: { 'Content-Range': 'bytes */' + length },
      });
      headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + length;
    }
    headers['Content-Length'] = String(end - start + 1);
    let body = null;
    if (request.method === 'GET') {
      // WebTorrent treats end=0 as missing. Limit a one-byte probe explicitly.
      body = file.stream({ start, end: end || 1 });
      if (!end) body = body.pipeThrough(new TransformStream({
        transform(bytes, controller) { controller.enqueue(bytes.slice(0, 1)); controller.terminate(); },
      }));
    }
    return new Response(body, { headers, status: range ? 206 : 200 });
  }
}
