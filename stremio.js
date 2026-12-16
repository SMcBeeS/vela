'use strict';

// Stremio HTTP transport. Keep configured base paths and queries private to the provider.
const Stremio = (() => {
  const text = value => typeof value === 'string' && value.trim().length > 0;
  const strings = values => Array.isArray(values) && values.every(text);
  const validId = value => text(value) && value !== '.' && value !== '..' &&
    !/[\x00-\x1f\x7f\uD800-\uDFFF]/u.test(value) && value.length <= 2048;
  const invalid = () => { throw new Error('Invalid add-on manifest.'); };

  function https(value) {
    if (!text(value) || !/^https:\/\/[^/]/i.test(value) || /[\\\s]/.test(value)) return '';
    try {
      const url = new URL(value);
      return url.username || url.password ? '' : url.href;
    } catch {
      return '';
    }
  }

  function normalize(value) {
    const href = https(value.trim().replace(/^stremio:\/\//i, 'https://'));
    if (!href || !new URL(href).pathname.endsWith('/manifest.json') || href.includes('#'))
      throw new Error('Enter an HTTPS or stremio:// link ending in /manifest.json.');
    return href;
  }

  function manifest(data) {
    if (!data || !validId(data.id) || !text(data.name) ||
        !text(data.version) || !/^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(data.version) ||
        !strings(data.types) || !Array.isArray(data.resources) || !data.resources.length ||
        !Array.isArray(data.catalogs) ||
        (data.idPrefixes !== undefined && !strings(data.idPrefixes))) invalid();
    if (data.behaviorHints?.configurationRequired)
      throw new Error('Configure this add-on with its provider first, then paste its configured link.');

    const resources = data.resources.map(entry => {
      // Long notation defines independent filters, even when prefixes are omitted.
      const resource = typeof entry === 'string'
        ? { name: entry, types: data.types, idPrefixes: data.idPrefixes } : entry;
      if (!text(resource?.name) || !strings(resource.types) ||
          (resource.idPrefixes !== undefined && !strings(resource.idPrefixes))) invalid();
      const { name, types, idPrefixes } = resource;
      return { name, types, idPrefixes };
    });
    if (!resources.some(r => ['catalog', 'meta', 'stream', 'subtitles'].includes(r.name)))
      throw new Error('This add-on has no resources Vela can use.');

    const catalogs = data.catalogs.map(item => {
      if (!validId(item?.id) || !validId(item.type) ||
          (item.name !== undefined && !text(item.name))) invalid();
      const extra = item.extra ?? [];
      if (!Array.isArray(extra) || !extra.every(e => text(e?.name) &&
          (e.isRequired === undefined || typeof e.isRequired === 'boolean') &&
          (e.options === undefined || strings(e.options)))) invalid();
      return {
        id: item.id, type: item.type, name: item.name || item.id,
        extra: extra.map(e => ({ name: e.name, isRequired: !!e.isRequired, options: e.options }))
      };
    });
    return { id: data.id, name: data.name, version: data.version, resources, catalogs };
  }

  function supports(addon, name, type, id) {
    if (!addon.enabled || !validId(type) || !validId(id)) return false;
    if (name === 'catalog' && !addon.catalogs.some(c => c.type === type && c.id === id)) return false;
    return addon.resources.some(r => r.name === name && r.types.includes(type) &&
      (name === 'catalog' || !r.idPrefixes || r.idPrefixes.some(prefix => id.startsWith(prefix))));
  }

  async function request(url, asText = false) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(url, {
        mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal,
      });
      if (!response.ok || (response.url && !https(response.url))) throw new Error();
      return await (asText ? response.text() : response.json());
    } catch {
      // Never bubble an exception containing a configured URL, API key or signed media link.
      throw new Error(controller.signal.aborted ? 'Source timed out.' :
        'Source unavailable. Check the link and whether the provider allows browser access (CORS).');
    } finally {
      clearTimeout(timeout);
    }
  }

  async function install(value) {
    const url = normalize(value);
    return { ...manifest(await request(url)), url, enabled: true };
  }

  async function resource(addon, name, type, id, extras = {}) {
    if (!['catalog', 'meta', 'stream', 'subtitles'].includes(name) || !supports(addon, name, type, id)) throw new Error('Unsupported resource.');
    const url = new URL(normalize(addon.url));
    // Leave Stremio's customary colon separators readable. Encode slashes, ?, # and %.
    const segment = value => encodeURIComponent(value).replaceAll('%3A', ':');
    const args = Object.entries(extras).map(([key, value]) =>
      encodeURIComponent(key) + '=' + encodeURIComponent(value)).join('&');
    url.pathname = url.pathname.slice(0, -'manifest.json'.length) +
      [name, segment(type), segment(id), ...(args ? [args] : [])].join('/') + '.json';
    const data = await request(url.href);
    if (name === 'meta') {
      if (data?.meta?.id !== id || (data.meta.type && data.meta.type !== type))
        throw new Error('Unexpected title metadata.');
      return data.meta;
    }
    const field = { catalog: 'metas', stream: 'streams', subtitles: 'subtitles' }[name];
    const rows = data?.[field];
    if (!Array.isArray(rows)) throw new Error('Invalid source response.');
    return rows.filter(row => row && typeof row === 'object');
  }

  function torrentKind(stream) {
    if (typeof stream.url === 'string' && /^magnet:/i.test(stream.url)) return 'Magnet';
    return Object.hasOwn(stream, 'infoHash') ? 'Torrent' : '';
  }

  function streamProblem(stream) {
    const kind = torrentKind(stream);
    if (kind) return kind + ' · Desktop only';
    if (stream.externalUrl || stream.ytId) return 'External player required';
    if (stream.behaviorHints?.proxyHeaders) return 'Requires a header proxy';
    if (stream.behaviorHints?.notWebReady) return 'Not browser-ready';
    if (!https(stream.url)) return 'Unsupported · direct HTTPS video required';
    return '';
  }

  function subtitleExtras(hints = {}) {
    const args = {};
    if (!hints) return args;
    if (text(hints.videoHash)) args.videoHash = hints.videoHash;
    if (Number.isSafeInteger(hints.videoSize) && hints.videoSize > 0) args.videoSize = hints.videoSize;
    if (text(hints.filename)) args.filename = hints.filename;
    return args;
  }

  async function captions(value) {
    const url = https(value);
    if (!url) throw new Error('Invalid subtitle URL.');
    const body = (await request(url, true)).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    if (/^WEBVTT(?:\s|$)/.test(body)) return body;
    const timing = /^(\d{2}:\d{2}:\d{2}),(\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}),(\d{3})/gm;
    if (!timing.test(body)) throw new Error('Expected WebVTT or SRT subtitles.');
    return 'WEBVTT\n\n' + body.replace(timing, '$1.$2 --> $3.$4');
  }

  return { normalize, manifest, install, supports, resource, torrentKind, streamProblem, subtitleExtras,
    captions, https, validId, text };
})();

if (typeof module !== 'undefined') module.exports = Stremio;
