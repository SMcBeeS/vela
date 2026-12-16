'use strict';

// The catalog provider owns this namespace. Resource requests only use the original IDs.
function addonId(provider, type, id) {
  return 'addon:' + [provider, type, id].map(encodeURIComponent).join(':');
}

function addonTitle(provider, type, item, previous = {}) {
  const { text, https } = Stremio;
  const year = String(item.releaseInfo || item.year || '').match(/^\d{4}/);
  const rating = Number(item.imdbRating);
  return {
    id: addonId(provider.id, type, item.id),
    addon: provider.id, source: provider.name, mediaType: type, mediaId: item.id,
    type: type === 'series' ? 'TV Show' : type === 'movie' ? 'Movie' : type,
    name: text(item.name) ? item.name : previous.name || 'Untitled',
    year: year ? Number(year[0]) : previous.year,
    rating: rating > 0 && rating <= 10 ? rating : previous.rating,
    genres: Array.isArray(item.genres) ? item.genres.filter(text).join(', ') : previous.genres || '',
    description: text(item.description) ? item.description : previous.description || '',
    poster: https(item.poster) || previous.poster || '',
    wide: https(item.background) || previous.wide || '',
    seasons: [],
  };
}

function restoreAddons() {
  state.addons ??= [];
  for (const title of Object.values(state.savedTitles)) {
    if (title?.addon && title.id === addonId(title.addon, title.mediaType, title.mediaId))
      catalog[title.id] = title;
  }
}

function rememberAddonTitle(id) {
  if (state.list.includes(id) || findProgress(id)) state.savedTitles[id] = catalog[id];
  else delete state.savedTitles[id];
}

function renderAddons() {
  main.innerHTML = `<section class="page addons">
    <div class="page-top">${iconButton('home', 'Back to home', 'ArrowLeft', 'round')}<h1>Add-ons</h1></div>
    <form class="install-addon">
      <label for="manifest">Stremio manifest link</label>
      <div><input id="manifest" type="url" required autocomplete="off" spellcheck="false"
        placeholder="https://…/manifest.json or stremio://…">
        <button class="primary">${icon('Plus',18)} Install</button></div>
      <p>Only install trusted providers. Links are saved in this browser. Enabled providers can receive matching title and video IDs.</p>
      <output role="status"></output>
    </form>
    <div class="providers"></div><div class="addon-browse"></div>
  </section>`;
  const form = $('.install-addon');
  form.onsubmit = async event => {
    event.preventDefault();
    const output = $('output', form);
    const button = $('button', form);
    const field = $('input', form);
    if (button.disabled) return;
    button.disabled = true;
    field.readOnly = true;
    output.textContent = 'Checking manifest…';
    try {
      const addon = await Stremio.install(field.value);
      if (!form.isConnected) return;
      const existing = state.addons.find(a => a.id === addon.id);
      if (existing) {
        output.textContent = 'Already installed. Remove the existing add-on before changing its configuration.';
        return;
      }
      state.addons.push(addon);
      saveState();
      field.value = '';
      output.textContent = addon.name + ' installed.';
      renderProviders(addon.id);
    } catch (error) {
      output.textContent = error.message;
    } finally {
      button.disabled = false;
      field.readOnly = false;
    }
  };
  renderProviders();
}

function renderProviders(preferred) {
  const list = $('.providers');
  list.innerHTML = state.addons.length ? '<h2>Installed</h2>' :
    '<p>No add-ons installed. Paste a manifest link above to get started.</p>';
  for (const provider of state.addons) {
    const row = document.createElement('article');
    const capabilities = [...new Set(provider.resources.map(r => r.name))].join(' · ');
    row.innerHTML = `<div><strong>${escapeHtml(provider.name)}</strong> <small>v${escapeHtml(provider.version)}</small>
      <p>${escapeHtml(capabilities)}</p></div>
      <button class="secondary">${provider.enabled ? 'Disable' : 'Enable'}</button>
      <button class="remove-addon">Remove</button>`;
    $('.secondary', row).onclick = () => {
      provider.enabled = !provider.enabled;
      $('.install-addon output').textContent = '';
      saveState();
      renderProviders(provider.id);
    };
    $('.remove-addon', row).onclick = () => {
      // Remove cached artwork links as they can belong to this configuration.
      for (const title of Object.values(catalog)) {
        if (title.addon === provider.id) {
          title.poster = title.wide = '';
          rememberAddonTitle(title.id);
        }
      }
      state.addons = state.addons.filter(a => a !== provider);
      saveState();
      $('.install-addon output').textContent = 'Add-on removed.';
      renderProviders();
    };
    list.append(row);
  }

  const feeds = state.addons.flatMap(provider => provider.catalogs
    .filter(c => Stremio.supports(provider, 'catalog', c.type, c.id))
    .map(feed => ({ provider, feed })));
  const browse = $('.addon-browse');
  browse.replaceChildren();
  if (!feeds.length) {
    if (state.addons.length) browse.textContent = 'No enabled catalogs. Stream and subtitle providers work with matching add-on titles.';
    return;
  }
  browse.innerHTML = `<div class="feed-heading"><h2>Catalogs</h2>
    <select aria-label="Add-on catalog"></select></div><div class="feed"></div>`;
  const picker = $('select', browse);
  feeds.forEach(({ provider, feed }, index) => {
    picker.add(new Option(provider.name + ' · ' + feed.name + ' (' + feed.type + ')', index));
  });
  picker.selectedIndex = Math.max(0, feeds.findIndex(f => f.provider.id === preferred));
  picker.onchange = () => renderFeed(feeds[picker.selectedIndex]);
  picker.onchange();
}

function renderFeed({ provider, feed }) {
  const container = $('.feed');
  container.innerHTML = '<form class="feed-extra"></form><div class="feed-content"></div>';
  const form = $('form', container);
  const fields = feed.extra.filter(e => e.isRequired || e.name === 'search' || e.name === 'genre');
  for (const field of fields) {
    const label = document.createElement('label');
    label.textContent = field.name;
    const input = document.createElement(field.options?.length ? 'select' : 'input');
    if (field.options?.length) {
      if (!field.isRequired) input.add(new Option('All', ''));
      for (const value of field.options) input.add(new Option(value, value));
    }
    input.required = field.isRequired;
    label.append(input);
    form.append(label);
  }
  if (fields.length) form.insertAdjacentHTML('beforeend', '<button class="secondary">Browse</button>');
  async function load() {
    const args = Object.create(null);
    fields.forEach((field, i) => {
      const value = form.elements[i].value.trim();
      if (value) args[field.name] = value;
    });
    const panel = document.createElement('div');
    panel.className = 'feed-content';
    panel.setAttribute('role', 'status');
    panel.textContent = 'Loading catalog…';
    $('.feed-content', container).replaceWith(panel);
    try {
      const items = await Stremio.resource(provider, 'catalog', feed.type, feed.id, args);
      if (!panel.isConnected) return;
      const ids = new Set();
      for (const item of items) {
        if (!Stremio.validId(item.id) || !Stremio.text(item.name)) continue;
        const type = item.type ?? feed.type;
        if (!Stremio.validId(type)) continue;
        const title = addonTitle(provider, type, item);
        catalog[title.id] = title;
        ids.add(title.id);
      }
      panel.innerHTML = ids.size ? `<div class="grid">${[...ids].map(posterCard).join('')}</div>` :
        'No titles found in this catalog.';
    } catch (error) {
      panel.textContent = error.message;
    }
  }
  form.onsubmit = event => { event.preventDefault(); load(); };
  if (form.checkValidity()) load();
}

function matchingProviders(name, type, id) {
  return state.addons.filter(provider => Stremio.supports(provider, name, type, id));
}

async function showAddonDetails(title) {
  const { mediaType: type, mediaId: id } = title;
  renderDetails(title.id);
  const body = $('.detail-body', details);
  const provider = state.addons.find(a => a.id === title.addon && a.enabled);
  if (!provider) {
    body.insertAdjacentHTML('beforeend', '<p>This catalog is disabled or removed.</p>');
    return;
  }
  body.insertAdjacentHTML('beforeend', '<p role="status">Loading sources…</p>');
  const sources = matchingProviders('meta', type, id);
  sources.sort((a, b) => Number(b === provider) - Number(a === provider));
  let item;
  for (const source of sources) {
    try {
      item = await Stremio.resource(source, 'meta', type, id);
      break;
    } catch {
      if (!body.isConnected || !details.open) return;
    }
  }
  if (!body.isConnected || !details.open) return;
  if (item) {
    title = addonTitle(provider, type, item, title);
    catalog[title.id] = title;
    rememberAddonTitle(title.id);
    if (state.savedTitles[title.id]) saveState();
    renderDetails(title.id, true);
  } else {
    $('[role=status]', body).remove();
  }
  const content = $('.detail-body', details);
  const videos = Array.isArray(item?.videos) && type !== 'tv'
    ? item.videos.filter(v => Stremio.validId(v?.id)) : [];
  content.insertAdjacentHTML('beforeend', `<section class="sources">
    <h3>${escapeHtml(provider.name)}</h3><div class="video-picker"></div><div class="streams"></div></section>`);
  const picker = $('.video-picker', content);
  const selectVideo = video => listStreams(title, video, $('.streams', content));
  if (!videos.length) {
    if (type === 'series') picker.textContent = 'Episode metadata is unavailable. Check your metadata providers.';
    else selectVideo({ id, streams: item?.streams });
    return;
  }
  const select = document.createElement('select');
  select.setAttribute('aria-label', 'Episode or video');
  const progress = findProgress(title.id);
  videos.forEach((video, index) => {
    const prefix = Number.isInteger(video.season) && Number.isInteger(video.episode)
      ? 'S' + video.season + ' E' + video.episode + ' · ' : '';
    const label = [video.title, video.name].find(Stremio.text) || 'Video ' + (index + 1);
    select.add(new Option(prefix + label, index));
    if (progress?.videoId === video.id) select.selectedIndex = index;
  });
  picker.append(select);
  select.onchange = () => selectVideo(videos[select.selectedIndex]);
  select.onchange();
}

function listStreams(title, video, container) {
  container.replaceChildren();
  const providers = matchingProviders('stream', title.mediaType, video.id);
  function display(name, streams) {
    const block = document.createElement('div');
    container.append(block);
    block.textContent = name + ' · Loading streams…';
    streams.then(rows => {
      block.textContent = rows.length ? '' : name + ' · No streams available';
      for (const stream of rows) {
        if (!stream || typeof stream !== 'object') continue;
        const kind = Stremio.torrentKind(stream);
        const desktop = kind && window.velaDesktop;
        const problem = desktop ? '' : Stremio.streamProblem(stream);
        const label = [name, stream.name, stream.description || stream.title].filter(Stremio.text).join(' · ');
        const row = document.createElement('div');
        row.className = 'stream-row';
        row.textContent = desktop ? label + ' · ' + kind + ' · P2P (shares your IP)' : label;
        const control = document.createElement(problem ? 'small' : 'button');
        control.textContent = problem || (findProgress(title.id)?.videoId === video.id ? 'Resume' : 'Play');
        if (!problem) {
          control.className = 'primary';
          control.onclick = () => desktop
            ? openTorrent(title, video, stream, kind)
            : playStream(title, video, stream);
        }
        row.append(control);
        block.append(row);
      }
    }).catch(() => { block.textContent = name + ' · Streams unavailable'; });
  }
  if (Array.isArray(video.streams) && video.streams.length)
    display(title.source, Promise.resolve(video.streams));
  for (const provider of providers)
    display(provider.name, Stremio.resource(provider, 'stream', title.mediaType, video.id));
  if (!container.children.length) container.textContent = 'No matching stream provider is enabled.';
}

// Native media controls are independent of the demo clock and keyboard shortcuts.
let stopStream;
function openTorrent(title, video, stream, kind) {
  details.close();
  viewer.classList.add('native-player');
  viewer.innerHTML = '<div class="stream-bar">' +
    iconButton('exit', 'Cancel torrent', 'ArrowLeft', 'round') +
    '<strong></strong></div><div class="torrent-choice"><p role="status"></p></div>';
  $('strong', viewer).textContent = title.name;
  const panel = $('.torrent-choice', viewer);
  const status = $('p', panel);
  status.textContent = 'Finding peers and loading torrent details…';
  viewer.showModal();
  let active = true;
  stopStream = () => {
    active = false;
    window.velaDesktop.stop();
    viewer.classList.remove('native-player');
    stopStream = null;
  };
  async function handle(request) {
    const result = await request.catch(() => ({ error: 'Torrent unavailable.' }));
    if (!active || !viewer.open) return;
    if (result.url) return playStream(title, video, stream, result.url);
    if (!result.files) {
      status.textContent = result.error;
      window.velaDesktop.stop();
      return;
    }
    status.textContent = 'Choose a video file';
    for (const file of result.files) {
      const button = document.createElement('button');
      button.className = 'stream-row';
      button.textContent = file.name;
      button.onclick = () => {
        panel.replaceChildren(status);
        status.textContent = 'Opening video…';
        handle(window.velaDesktop.choose(file.index));
      };
      panel.append(button);
    }
  }
  const source = kind === 'Magnet' ? stream.url : stream.infoHash;
  handle(window.velaDesktop.start(source, stream.fileIdx));
}

function playStream(title, video, stream, localUrl) {
  const url = localUrl || Stremio.https(stream.url);
  if (!url || (!localUrl && Stremio.streamProblem(stream))) return;
  details.close();
  viewer.classList.add('native-player');
  viewer.innerHTML = `<div class="stream-bar">
    ${iconButton('exit', 'Exit player', 'ArrowLeft', 'round')}
    <strong>${escapeHtml(title.name)}</strong>
    <select aria-label="Subtitles"><option value="">Subtitles off</option></select></div>
    <video controls playsinline crossorigin="anonymous"></video>
    <div class="stream-message" role="status"></div>`;
  const media = $('video', viewer);
  const message = $('.stream-message', viewer);
  const select = $('select', viewer);
  const previous = findProgress(title.id);
  function save() {
    if (!Number.isFinite(media.duration) || !media.duration || media.currentTime <= 0) return;
    state.history = state.history.filter(entry => entry.id !== title.id);
    if (!media.ended && media.currentTime < media.duration) {
      state.history.unshift({
        id: title.id, videoId: video.id, time: media.currentTime, duration: media.duration,
        s: Number.isInteger(video.season) ? video.season : null,
        e: Number.isInteger(video.episode) ? video.episode : null,
      });
    }
    rememberAddonTitle(title.id);
    saveState();
  }
  const interval = setInterval(save, 5000);
  window.addEventListener('pagehide', save);
  media.onpause = media.onended = save;
  media.onloadedmetadata = () => {
    if (previous?.videoId === video.id && previous.time < media.duration)
      media.currentTime = previous.time;
  };
  let stalled;
  function failTorrent(reason) {
    clearTimeout(stalled);
    clearTimeout(timer);
    save();
    message.textContent = reason;
    media.onerror = media.onplaying = media.onwaiting = null;
    media.pause();
    media.removeAttribute('src');
    media.load();
    window.velaDesktop.stop();
  }
  if (localUrl) {
    media.onwaiting = () => {
      clearTimeout(stalled);
      message.textContent = 'Buffering from peers…';
      stalled = setTimeout(() => failTorrent('No data from peers. Try another source.'), 45000);
    };
    media.oncanplay = () => clearTimeout(stalled);
    media.onwaiting();
  }
  const timer = setTimeout(() => {
    message.textContent = 'Video is taking too long to load. Check the provider or try another stream.';
  }, 15000);
  media.onplaying = () => {
    clearTimeout(stalled);
    clearTimeout(timer);
    message.textContent = '';
  };
  media.onerror = () => {
    clearTimeout(timer);
    if (localUrl) return failTorrent('Torrent unavailable or unsupported video codec. Try another source.');
    message.textContent = 'Cannot play this source. Check browser format support, CORS or availability.';
  };
  if (!viewer.open) viewer.showModal();
  media.src = url;
  media.play().catch(error => {
    if (error.name === 'NotAllowedError') message.textContent = 'Press Play on the video to start.';
  });
  const releaseCaptions = setupCaptions(media, select, message, title.mediaType, video.id, stream);
  stopStream = () => {
    clearInterval(interval);
    clearTimeout(stalled);
    media.onwaiting = media.oncanplay = media.onplaying = null;
    if (localUrl) window.velaDesktop.stop();
    clearTimeout(timer);
    window.removeEventListener('pagehide', save);
    save();
    media.onpause = media.onended = media.onerror = media.onloadedmetadata = null;
    media.pause();
    media.removeAttribute('src');
    media.load();
    releaseCaptions();
    viewer.classList.remove('native-player');
    stopStream = null;
  };
}

function setupCaptions(media, select, message, type, id, stream) {
  const tracks = [];
  const providers = matchingProviders('subtitles', type, id);
  let blob;
  function clear() {
    $('track', media)?.remove();
    if (blob) URL.revokeObjectURL(blob);
    blob = null;
  }
  function add(rows, name) {
    if (!Array.isArray(rows)) return;
    for (const row of rows) {
      const url = Stremio.https(row?.url);
      if (!url || tracks.some(t => t.url === url)) continue;
      const label = [row.label || row.lang || 'Subtitles', name].filter(Stremio.text).join(' · ');
      tracks.push({ label, url, lang: row.lang });
      select.add(new Option(label, tracks.length));
    }
  }
  add(stream.subtitles);
  const extras = Stremio.subtitleExtras(stream.behaviorHints);
  Promise.allSettled(providers.map(async provider => {
    const rows = await Stremio.resource(provider, 'subtitles', type, id, extras);
    add(rows, provider.name);
  })).then(() => {
    if (tracks.length) return;
    select.disabled = true;
    select.options[0].textContent = 'Subtitles unavailable';
  });
  select.onchange = async () => {
    clear();
    const value = select.value;
    if (message.textContent.startsWith('Subtitles unavailable')) message.textContent = '';
    if (!value) return;
    const entry = tracks[Number(value) - 1];
    try {
      const vtt = await Stremio.captions(entry.url);
      if (!media.isConnected || value !== select.value) return;
      clear();
      const track = document.createElement('track');
      track.kind = 'subtitles';
      track.label = entry.label;
      track.srclang = Stremio.text(entry.lang) ? entry.lang : 'und';
      blob = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
      track.src = blob;
      track.onerror = () => {
        if (!track.isConnected) return;
        message.textContent = 'Subtitles unavailable. Select a different track.';
        select.value = '';
        clear();
      };
      media.append(track);
      track.track.mode = 'showing';
    } catch {
      if (value !== select.value) return;
      select.value = '';
      message.textContent = 'Subtitles unavailable. Choose a CORS-enabled WebVTT or SRT track.';
    }
  };
  return clear;
}
