'use strict';
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const main = $('main'),
  details = $('#details'),
  popup = $('#popup'),
  viewer = $('#viewer');
const categories = {
  home: 'Home',
  movies: 'Movies',
  tv: 'TV Shows',
  anime: 'Anime',
  list: 'My List',
  addons: 'Add-ons',
};
const navIcons = { home: 'House', movies: 'Clapperboard', tv: 'Tv', anime: 'Cat', list: 'Bookmark', addons: 'Puzzle' };
const searchInput = $('.searchbox input');
// The navigation is a subset of the routes that can be opened via a URL hash.
const pageTitles = {
  ...categories,
  search: 'Search',
  'all-continue': 'Continue Watching',
  'all-trending': 'Trending Now',
};

const shelves = {
  trending: [pageTitles['all-trending'], trending],
  movies: ['Popular Movies', popular],
  anime: ['Anime Picks', anime],
  tv: ['Binge-Worthy TV', series],
};

// Browser-local state
const STORAGE_KEY = 'vela.demo.1';
const defaultState = {
  list: [],
  name: 'Alex',
  avatar: 'jjk',
  seen: false,
  // The saved history format uses s/e for season/episode and time in seconds.
  history: [
    ['jjk', 2, 9, 0.65],
    ['interstellar', 1, 1, 0.38],
    ['shogun', 1, 5, 0.78],
    ['stranger', 4, 4, 0.48],
    ['arcane', 1, 6, 0.28],
    ['batman', 1, 1, 0.25],
  ].map(([id, s, e, fraction]) => ({
    id,
    s,
    e,
    time: Math.round(catalog[id].minutes * 60 * fraction),
  })),
};

function loadState() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || defaultState;
  } catch {
    // A browser can deny storage access or contain a malformed previous save.
    return defaultState;
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Keep the session usable in memory if storage is blocked or full.
  }
}

const state = loadState();
state.savedTitles ??= {};
registerTitles(Object.values(state.savedTitles));
restoreAddons();
const previewIds = new Set(titles.map(title => title.id));
let slide = 0;
let route;
let navigation = 0;
let genre = '';
let sort = 'featured';
let playing = null;
let menuTrigger;
let toastTimer;

// Keep saved records intact when their preview is no longer bundled.
const visibleHistory = () => state.history.filter(item => previewIds.has(item.id) || catalog[item.id]?.addon);
const findProgress = (id) => state.history.find((x) => x.id === id);

// Display helpers
const escapeHtml = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const formatDuration = (m) =>
  m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : '') : m + 'm';
const formatLength = (title) =>
  title.seasons.length
    ? title.seasons.length + ' Season' + (title.seasons.length > 1 ? 's' : '')
    : formatDuration(title.minutes);
const episodeLabel = (x) => `S${x.s} E${x.e}`;

function icon(n, size = 22) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${['Star', 'Play', 'Pause'].includes(n) ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${paths[n]}</svg>`;
}

function iconButton(action, label, symbol, className = '', id = '', size = 22) {
  return `<button type="button" class="icon ${className}" data-do="${action}" data-id="${id}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${icon(symbol, size)}</button>`;
}

function avatar(id) {
  return `<span class="avatar ${id}"><img src="${catalog[id].wide}" alt=""></span>`;
}

function renderHeader() {
  $('nav').innerHTML = Object.entries(categories).map(([key, name]) =>
    `<a href="#${key}" aria-label="${name}" ${route === key ? 'aria-current="page"' : ''}>
      ${icon(navIcons[key], 24)}<span>${name}</span></a>`
  ).join('');
  $('.account').innerHTML = `<button data-do="profile" aria-label="Profile options">${avatar(state.avatar)}
    <span><strong>${escapeHtml(state.name)}</strong><small>Local profile</small></span></button>`;
  $('.menu-toggle').innerHTML = iconButton('menu', 'Toggle navigation', 'Menu');
  $('.tools').innerHTML =
    iconButton('notifications', 'Notifications', 'Bell', state.seen ? '' : 'unread', '', 20);
  $('.searchbox span').innerHTML = icon('Search', 16);
  if (route !== 'search') {
    searchInput.blur();
    searchInput.value = '';
    searchInput.oninput = null;
  }
  updateHeaderBackground();
}

function updateHeaderBackground() {
  $('header').classList.toggle('solid', route !== 'home' || window.scrollY > 30);
}

function showToast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function meta(title) {
  const fields = [
    title.rating ? `<strong>${icon('Star', 17)}${title.rating.toFixed(1)}</strong>` : '',
    title.year && escapeHtml(title.year),
    title.minutes || title.seasons.length ? formatLength(title) : '',
    title.genres && `<span>${escapeHtml(title.genres)}</span>`,
  ];
  return `<div class="metadata">${fields.filter(Boolean).join('<i></i>')}${title.age ? `<b>${escapeHtml(title.age)}</b>` : ''}</div>`;
}

function listLabel(id) {
  return state.list.includes(id) ? icon('Check', 21) + 'In My List' : icon('Plus', 22) + 'My List';
}

function actions(title, full = false) {
  const started = findProgress(title.id);
  return `<div class="actions">
    ${previewIds.has(title.id) ? `<button class="primary" data-do="watch" data-id="${title.id}">${icon('Play', 19)}${started ? 'Resume' : 'Watch Now'}</button>` : ''}
    <button class="secondary" data-do="save" data-id="${title.id}" aria-pressed="${state.list.includes(title.id)}">${listLabel(title.id)}</button>
    ${full ? '' : iconButton('detail', 'More information', 'Info', 'info', title.id, 24)}
  </div>`;
}

// Featured titles and home shelves
function titleArt(title) {
  if (title.id !== 'dune')
    return `<img class="title-logo" src="assets/${title.id}-logo.png" alt="${title.name}">`;
  return `<span class="dune-title"><svg viewBox="0 0 440 72" role="img" aria-label="Dune: Part Two">
    <path d="M1 3h33a33 33 0 0 1 0 66H1M120 0v36a33 33 0 0 0 66 0V0M240 72V36a33 33 0 0 1 66 0v36M436 3h-34a33 33 0 0 0 0 66h34" fill="none" stroke="currentColor" stroke-width="5.5"/>
    <circle cx="402" cy="36" r="4.5" fill="currentColor"/>
  </svg><span aria-hidden="true">PART TWO</span></span>`;
}

function hero() {
  const title = catalog[featured[slide]];
  return `<section class="hero" aria-label="Featured titles">
    <div class="banner ${title.id}">
      <img class="hero-art" src="${title.wide}" alt="" fetchpriority="high">
      <div class="copy">
        <h1><button data-do="detail" aria-label="${title.name}" data-id="${title.id}">${titleArt(title)}</button></h1>
        <p>${title.description}</p>
        ${meta(title)}
        ${actions(title)}
      </div>
    </div>
    <div class="slides">
      ${iconButton('prev', 'Previous feature', 'ChevronLeft', 'round')}
      <div class="dots">${featured.map((id, i) => `<button aria-label="Show ${catalog[id].name}" data-do="slide" data-id="${i}" aria-pressed="${i === slide}"></button>`).join('')}</div>
      ${iconButton('next', 'Next feature', 'ChevronRight', 'round')}
    </div>
  </section>`;
}

function changeSlide(index) {
  slide = (index + featured.length) % featured.length;
  const active = document.activeElement,
    restore = active.closest('.slides') ? active.dataset : null;
  $('.hero').outerHTML = hero();
  if (restore)
    $(
      `.slides [data-do="${restore.do}"]${restore.id ? '[data-id="' + restore.id + '"]' : ''}`
    ).focus({ preventScroll: true });
}

function progressCard(progress) {
  const title = catalog[progress.id],
    isEpisode = title.addon ? progress.s != null && progress.e != null : title.seasons.length,
    duration = progress.duration || title.minutes * 60,
    remainingMinutes = Math.ceil((duration - progress.time) / 60);
  return `<article class="watch-card">
    <button class="still" data-do="${title.addon ? 'detail' : 'watch'}" data-id="${title.id}" aria-label="Resume ${escapeHtml(title.name)}">
      <img class="${title.id}" src="${artwork(title, true)}" alt="">
      <span class="watch-caption">
        <span class="mini-play">${icon('Play', 15)}</span>
        <span class="watch-text"><strong>${escapeHtml(title.name)}</strong><small>${isEpisode ? episodeLabel(progress) + ' <em>•</em> ' : ''}${formatDuration(remainingMinutes)} left</small></span>
      </span>
      <span class="track"><span style="width:${(100 * progress.time) / duration}%"></span></span>
    </button>
    ${iconButton('options', title.name + ' options', 'Ellipsis', 'options', title.id, 20)}
  </article>`;
}

function artwork(title, landscape = false) {
  if (title.addon && !state.addons.some(a => a.id === title.addon && a.enabled))
    return 'assets/vela.svg';
  const src = landscape ? title.wide || title.poster : title.poster;
  return escapeHtml(src || 'assets/vela.svg');
}

document.addEventListener('error', event => {
  const img = event.target;
  if (img instanceof HTMLImageElement && img.src.startsWith('https://') && img.getAttribute('src') !== 'assets/vela.svg')
    img.src = 'assets/vela.svg';
}, true);

function posterCard(id) {
  const title = catalog[id];
  return `<article class="tile">
    <button data-do="detail" data-id="${id}" aria-label="${escapeHtml(title.name)}">
      <span class="poster"><img loading="lazy" src="${artwork(title)}" alt=""></span>
      <strong>${escapeHtml(title.name)}</strong><small>${title.year ? escapeHtml(title.year) + ' <em>•</em> ' : ''}${escapeHtml(title.type)}${title.addon ? ' · ' + escapeHtml(title.source) : ''}</small>
    </button>
  </article>`;
}

function shelf(key) {
  const isHistory = key === 'continue',
    [title, items] = isHistory ? [pageTitles['all-continue'], visibleHistory()] : shelves[key];
  if (!items.length) return '';
  return `<section class="shelf">
    <div class="shelf-heading"><h2>${title}</h2><a href="#${Object.hasOwn(categories, key) ? key : 'all-' + key}">View all ${icon('ChevronRight', 17)}</a></div>
    <div class="slider">
      <div class="strip ${isHistory ? 'watching' : ''}">${items.map(isHistory ? progressCard : posterCard).join('')}</div>
      ${iconButton('back', 'Scroll left', 'ChevronLeft', 'row-arrow left') + iconButton('forward', 'Scroll right', 'ChevronRight', 'row-arrow right')}
    </div>
  </section>`;
}

function renderHome() {
  main.innerHTML =
    hero() +
    `<div class="shelves">${['continue', 'trending', 'anime', 'movies', 'tv'].map(shelf).join('')}</div>`;
  $$('.strip').forEach((row) => {
    function update() {
      const wrap = row.parentElement;
      $('.left', wrap).disabled = row.scrollLeft < 2;
      $('.right', wrap).disabled = row.scrollLeft + row.clientWidth >= row.scrollWidth - 2;
    }
    update();
    row.onscroll = update;
  });
}

function emptyState(heading, sub, symbol) {
  return `<div class="empty">${icon(symbol, 40)}<h2>${heading}</h2><p>${sub}</p><a href="#home" class="primary">Browse Home</a></div>`;
}
// Ignore accents, punctuation and spacing so a query like shogun matches Shōgun.
const normalizeSearch = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^\p{L}\d]+/gu, '');

function collectionIds(page) {
  switch (page) {
    case 'list':
      return state.list.filter(id => Object.hasOwn(catalog, id));
    case 'search':
      return titles.map((title) => title.id);
    case 'all-continue':
      return []; // History cards use the full progress records.
    case 'all-trending':
      return shelves.trending[1];
    default:
      return shelves[page][1];
  }
}

function renderCollection() {
  const search = route === 'search';
  const isHistory = route === 'all-continue';
  const label = pageTitles[route];
  const items = collectionIds(route);
  let matches = [];
  let searching = false;
  let demoOnly = false;
  const genres = new Set(items.flatMap(id => catalog[id].genres.split(', ')));
  function genreOptions() {
    return [...genres].filter(Boolean).sort().map(g => `<option>${escapeHtml(g)}</option>`).join('');
  }
  main.innerHTML = `<section class="page">
    <div class="page-top">${iconButton('home', 'Back to home', 'ArrowLeft', 'round')}<h1>${label}</h1></div>
    ${
      items.length
        ? `<div class="filters"><h2 id="results" ${search ? 'role="status" aria-atomic="true"' : ''}></h2>
      <select id="genre" aria-label="Filter by genre"><option value="">All genres</option>${genreOptions()}</select>
      <select id="sort" aria-label="Sort titles"><option value="featured">${route === 'list' ? 'Recently saved' : 'Featured'}</option><option value="rating">Top rated</option><option value="year">Newest</option><option value="name">A–Z</option></select></div>`
        : ''
    }
    <div id="grid" class="grid ${isHistory ? 'watching' : ''}"></div></section>`;
  if (isHistory) {
    $('#grid').innerHTML =
      visibleHistory().map(progressCard).join('') ||
      emptyState('You’re all caught up', 'Titles you start will appear here.', 'Clock3');
    return;
  }
  if (!items.length) {
    $('#grid').innerHTML = emptyState(
      'Your list is empty',
      'Use + My List on a title to save it here.',
      'Bookmark'
    );
    return;
  }
  const input = search ? searchInput : null;
  function renderResults(preserveCards = false) {
    genre = $('#genre').value;
    sort = $('#sort').value;
    const query = normalizeSearch(input?.value || '');
    const filtered = [...items, ...matches]
      .map((id) => catalog[id])
      .filter(title => {
        if (genre && !title.genres.split(', ').includes(genre)) return false;
        if (!query || matches.includes(title.id)) return true;
        const fields = [title.name, title.genres, title.type, title.year];
        return normalizeSearch(fields.join(' ')).includes(query);
      });
    // Preserve the curated order unless the user chooses a sort.
    if (sort !== 'featured')
      filtered.sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : b[sort] - a[sort]));
    const count = filtered.length + (filtered.length === 1 ? ' title' : ' titles');
    let summary = search && !query && !genre ? 'Explore all' : count;
    if (searching) summary = filtered.length ? count + ' · Searching…' : 'Searching…';
    if (demoOnly) summary = count + ' · Demo only';
    $('#results').textContent = summary;
    const grid = $('#grid');
    grid.setAttribute('aria-busy', String(searching));
    if (!filtered.length) {
      grid.innerHTML = searching ? '' : emptyState(
        demoOnly ? 'No demo titles found' : 'No titles found',
        'Try another title or choose a different genre.', 'Search'
      );
      return;
    }

    if (!preserveCards || !$('.tile', grid)) {
      grid.innerHTML = filtered.map(title => posterCard(title.id)).join('');
      return;
    }
    // TMDB only adds matches. Keep local cards connected so focus survives
    // the response, even when a card is the return target of an open dialog.
    filtered.forEach((title, index) => {
      const card = grid.children[index];
      if (!card) grid.insertAdjacentHTML('beforeend', posterCard(title.id));
      else if ($('button', card).dataset.id !== title.id)
        card.insertAdjacentHTML('beforebegin', posterCard(title.id));
    });
  }
  $('#genre').value = genres.has(genre) ? genre : '';
  $('#sort').value = sort;
  $('#genre').onchange = $('#sort').onchange = () => renderResults();
  if (input) {
    let timer;
    let revision = 0;
    input.maxLength = 200;
    input.oninput = () => {
      clearTimeout(timer);
      matches = [];
      const q = input.value.trim();
      const request = ++revision;
      searching = !!q;
      demoOnly = false;
      renderResults();
      if (!q) return;
      const visit = navigation;
      timer = setTimeout(async () => {
        if (visit !== navigation) return;
        const results = await requestCatalog('search', { q });
        if (visit !== navigation || request !== revision) return;
        searching = false;
        demoOnly = !results;
        matches = registerTitles(results || []);
        for (const id of matches)
          catalog[id].genres.split(', ').forEach(g => genres.add(g));
        $('#genre').innerHTML = '<option value="">All genres</option>' + genreOptions();
        $('#genre').value = genre;
        renderResults(true);
      }, 300);
    };
    $('#grid').onkeydown = navigateResults;
    input.focus();
    if (input.value) input.oninput();
  }
  renderResults();
}

function navigateResults(event) {
  if (event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
  const grid = $('#grid');
  const buttons = $$('.tile button', grid);
  if (event.target === searchInput) {
    if (!buttons.length || !['ArrowDown', 'Enter'].includes(event.key)) return;
    event.preventDefault();
    buttons[0].focus();
    if (event.key === 'Enter') buttons[0].click();
    return;
  }
  const index = buttons.indexOf(event.target);
  if (index < 0) return;
  const columns = Number(getComputedStyle(grid).getPropertyValue('--cols')) || 1;
  const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns };
  if (event.key === 'Escape' || (event.key === 'ArrowUp' && index < columns)) {
    event.preventDefault();
    searchInput.focus();
  } else if (Object.hasOwn(steps, event.key)) {
    event.preventDefault();
    buttons[index + steps[event.key]]?.focus();
  }
}

// Menus and dialogs
function closePopup() {
  popup.hidden = true;
  if (menuTrigger) menuTrigger.setAttribute('aria-expanded', 'false');
  menuTrigger = null;
}

function showPopup(trigger, html) {
  if (menuTrigger === trigger) {
    closePopup();
    return;
  }
  closePopup();
  menuTrigger = trigger;
  trigger.setAttribute('aria-expanded', 'true');
  popup.innerHTML = html;
  popup.hidden = false;
  const box = trigger.getBoundingClientRect();
  popup.style.right =
    Math.max(12, Math.min(innerWidth - box.right, innerWidth - popup.offsetWidth - 12)) + 'px';
  popup.style.top =
    (box.bottom + popup.offsetHeight + 16 > innerHeight
      ? Math.max(8, box.top - popup.offsetHeight - 8)
      : box.bottom + 10) + 'px';
}

function menuItem(action, id, symbol, text) {
  return `<button data-do="${action}" data-id="${id}">${icon(symbol, 18)}${text}</button>`;
}

function toggleMyList(id) {
  const remove = state.list.includes(id);
  state.list = remove ? state.list.filter((x) => x !== id) : [id, ...state.list];
  if (catalog[id].addon) rememberAddonTitle(id);
  if (isRemote(id)) {
    if (remove) delete state.savedTitles[id];
    else state.savedTitles[id] = catalog[id];
  }
  saveState();
  if (route === 'list') renderCollection();
  $$(`.actions [data-do="save"][data-id="${id}"]`).forEach((b) => {
    b.innerHTML = listLabel(id);
    b.setAttribute('aria-pressed', String(!remove));
  });
  if (!details.open) showToast(remove ? 'Removed from My List' : 'Added to My List');
}

function showProfileEditor() {
  details.innerHTML = `<form class="edit">${iconButton('close', 'Close profile', 'X', 'close')}<h2>Edit profile</h2><label>Display name<input required maxlength="24" value="${escapeHtml(state.name)}" name="user"></label>
        <fieldset><legend>Choose an avatar</legend>${['jjk', 'shogun', 'arcane', 'interstellar'].map((key) => `<label><input type="radio" name="avatar" value="${key}" aria-label="${catalog[key].name}" ${state.avatar === key ? 'checked' : ''}>${avatar(key)}</label>`).join('')}</fieldset>
        <button class="primary">Save changes</button></form>`;
  $('.edit').onsubmit = (ev) => {
    ev.preventDefault();
    const data = new FormData(ev.target);
    state.name = data.get('user').trim() || state.name;
    state.avatar = data.get('avatar');
    saveState();
    renderHeader();
    details.close();
    showToast('Profile updated');
  };
  details.showModal();
}

async function showDetails(id) {
  if (catalog[id].addon) return showAddonDetails(catalog[id]);
  renderDetails(id);
  if (!isRemote(id)) return;
  const body = $('.detail-body', details);
  const title = await requestCatalog('details', { id });
  if (!details.open || !body.isConnected) return;
  if (!title) {
    body.insertAdjacentHTML('beforeend', '<p>Additional details unavailable.</p>');
    return;
  }
  catalog[id] = title;
  if (state.list.includes(id)) {
    state.savedTitles[id] = title;
    saveState();
  }
  renderDetails(id, true);
}

function renderDetails(id, loaded = false) {
  const focusedAction = loaded && details.contains(document.activeElement)
    ? document.activeElement.dataset.do : null;
  const title = catalog[id],
    current = findProgress(id);
  const remote = isRemote(id) || !!title.addon;
  const numbers = remote ? title.seasonNumbers || [] : title.seasons.map((_, i) => i + 1);
  const episodes = numbers.length && (!remote || loaded);
  const episodeContainer = remote
    ? '<div id="episode-list" class="episode-list" aria-live="polite"></div>'
    : '<div id="episode-grid"></div>';
  details.innerHTML = `<div class="detail-art"><img src="${artwork(title, true)}" alt=""></div>
    ${iconButton('close', 'Close details', 'X', 'close')}
    <div class="detail-body">
    ${remote ? `<img class="detail-poster" src="${artwork(title)}" alt="">` : ''}
    <h2>${escapeHtml(title.name)}</h2>${meta(title)}${actions(title, true)}<p>${escapeHtml(title.description || 'No synopsis available.')}</p>
    ${current && !remote ? `<div class="resume-label">${title.seasons.length ? episodeLabel(current) + ' · ' : ''}${formatDuration(Math.ceil(title.minutes - current.time / 60))} left <button data-do="restart" data-id="${id}">Start over</button></div>` : ''}
    ${episodes ? `<div class="episodes"><h3>Episodes</h3><select aria-label="Season" id="season">${numbers.map(n => `<option value="${Number(n)}">${n ? 'Season ' + Number(n) : 'Specials'}</option>`).join('')}</select></div>${episodeContainer}` : ''}</div>`;
  if (episodes) {
    const picker = $('#season');
    picker.value = current?.s || numbers.find(n => n > 0) || 0;
    picker.onchange = () => {
      if (remote) return loadEpisodes(id, picker, $('#episode-list'));
      const s = Number(picker.value);
      $('#episode-grid').innerHTML = Array.from(
        { length: title.seasons[s - 1] },
        (_, i) =>
          `<button class="${current?.s === s && current?.e === i + 1 ? 'active' : ''}" data-do="episode" data-id="${id}" data-s="${s}" data-e="${i + 1}">${icon('Play', 13)} Episode ${i + 1}</button>`
      ).join('');
    };
    picker.onchange();
  }
  if (!details.open) {
    details.showModal();
    details.scrollTop = 0;
  } else if (focusedAction) {
    $(`[data-do="${focusedAction}"]`, details)?.focus({ preventScroll: true });
  }
}

// Playback is a local UI simulation. No media or account services are contacted.
function saveProgress() {
  if (!playing) return;
  const { id, s, e, time, total } = playing;
  state.history = state.history.filter((item) => item.id !== id);
  if (time < total) state.history.unshift({ id, s, e, time: Math.floor(time) });
  saveState();
}

function formatTimestamp(seconds) {
  const h = Math.floor(seconds / 3600),
    m = Math.floor(seconds / 60) % 60,
    s = Math.floor(seconds % 60);
  return (h ? h + ':' : '') + [m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

function syncPlayer() {
  const playback = playing;
  $('#timeline').value = playback.time;
  $('#timeline').style.setProperty('--done', (100 * playback.time) / playback.total + '%');
  $('#timestamp').textContent =
    formatTimestamp(playback.time) + ' / ' + formatTimestamp(playback.total);
  const playBtn = $('[data-do="play"]', viewer),
    label = playback.paused ? 'Play' : 'Pause';
  if (playBtn.title !== label) {
    playBtn.title = label;
    playBtn.setAttribute('aria-label', label);
    playBtn.innerHTML = icon(label, 29);
  }
}

function seek(time) {
  playing.time = Math.max(0, Math.min(playing.total, time));
  if (playing.time === playing.total) playing.paused = true;
  syncPlayer();
}

function openPlayer(id, s, e, restart = false) {
  if (!previewIds.has(id)) return;
  const title = catalog[id];
  const progress = findProgress(id);
  s = s || progress?.s || 1;
  e = e || progress?.e || 1;
  // Resume only the episode associated with this title’s saved position.
  const time = !restart && s === progress?.s && e === progress?.e ? progress.time : 0;
  const hasNextEpisode = title.seasons[s - 1] > e || title.seasons.length > s;
  playing = { id, s, e, time, total: title.minutes * 60, paused: false, speed: 1 };
  details.close();
  viewer.innerHTML = `<img class="screen" alt="" src="${title.wide}">
    <div class="player-top">${iconButton('exit', 'Exit player', 'ArrowLeft', 'round')}
      <div><h2>${title.name}</h2>${title.seasons.length ? `<small>Season ${s} · Episode ${e}</small>` : ''}</div>
      <span>Player preview</span>
    </div>
    <div class="transport">${iconButton('rewind', 'Back 10 seconds', 'RotateCcw', '', id, 25)}
      ${iconButton('play', 'Pause', 'Pause', 'big-play', id, 29)}
      ${iconButton('skip', 'Forward 10 seconds', 'RotateCw', '', id, 25)}</div>
    <div class="controls">
      <input type="range" id="timeline" min="0" max="${playing.total}" aria-label="Seek">
      <div>${iconButton('mute', 'Mute', 'Volume2')}<input type="range" id="volume" min="0" max="100" value="75" aria-label="Volume">
        <small id="timestamp"></small>
        <select id="speed" aria-label="Playback speed">${[0.5, 1, 1.25, 1.5, 2].map((v) => `<option value="${v}" ${v === 1 ? 'selected' : ''}>${v}×</option>`).join('')}</select>
        ${hasNextEpisode ? iconButton('following', 'Next episode', 'SkipForward') : ''}
        ${document.fullscreenEnabled ? iconButton('fullscreen', 'Toggle fullscreen', document.fullscreenElement ? 'Minimize' : 'Maximize') : ''}
      </div>
    </div>`;
  $('#timeline').oninput = (e) => seek(+e.target.value);
  $('#speed').onchange = (e) => (playing.speed = +e.target.value);
  $('#volume').oninput = (e) => {
    const muted = +e.target.value === 0,
      b = $('[data-do="mute"]');
    b.innerHTML = icon(muted ? 'VolumeX' : 'Volume2');
    b.title = muted ? 'Unmute' : 'Mute';
    b.setAttribute('aria-label', b.title);
  };
  syncPlayer();
  if (!viewer.open) viewer.showModal();
  $('[data-do="play"]', viewer).focus();
}
const tickMs = 500;
setInterval(() => {
  if (playing && !playing.paused) seek(playing.time + (playing.speed * tickMs) / 1000);
}, tickMs);
setInterval(saveProgress, 5000);
window.addEventListener('pagehide', saveProgress);
viewer.onclose = () => {
  stopStream?.();
  if (document.fullscreenElement) document.exitFullscreen();
  saveProgress();
  playing = null;
  viewer.innerHTML = '';
  if (route === 'home') renderHome();
  else if (route === 'all-continue') renderCollection();
};

// Hash navigation and event handling
function renderRoute() {
  const key = location.hash.slice(1);
  route = Object.hasOwn(pageTitles, key) ? key : 'home';
  sort = 'featured';
  genre = '';
  if (viewer.open) viewer.close();
  details.close();
  closePopup();
  window.scrollTo(0, 0);
  document.body.classList.remove('drawer');
  const visit = ++navigation;
  renderHeader();
  if (route === 'addons') renderAddons();
  else if (route === 'home') renderHome();
  else renderCollection();
  document.title = 'Vela — ' + pageTitles[route];

  const keyToLoad = route === 'all-trending' ? 'trending' : route;
  const keys = route === 'home' ? Object.keys(shelves) : Object.hasOwn(shelves, keyToLoad) ? [keyToLoad] : [];
  Promise.all(keys.map(loadShelf)).then(results => {
    if (visit !== navigation || !results.some(Boolean)) return;
    if (route === 'home') renderHome();
    else renderCollection();
  });
}

function go(page) {
  if (page === route) renderRoute();
  else location.hash = page;
}

// The same data-do actions serve clicks and keyboard shortcuts after a re-render.
function handleAction(button) {
  const { do: action, id, s, e } = button.dataset;
  if (!['notifications', 'profile', 'options'].includes(action)) closePopup();
  switch (action) {
    case 'menu':
      document.body.classList.toggle('drawer');
      break;
    case 'home':
    case 'search':
      go(action);
      break;
    case 'next':
      changeSlide(slide + 1);
      break;
    case 'prev':
      changeSlide(slide - 1);
      break;
    case 'slide':
      changeSlide(+id);
      break;
    case 'forward':
    case 'back': {
      const row = $('.strip', button.parentElement);
      row.scrollBy({
        left:
          (action === 'back' ? -1 : 1) * (row.clientWidth + parseFloat(getComputedStyle(row).gap)),
        behavior: 'smooth',
      });
      break;
    }
    case 'detail':
      showDetails(id);
      break;
    case 'save':
      toggleMyList(id);
      break;
    case 'options':
      showPopup(
        button,
        menuItem('detail', id, 'Info', 'Title details') +
          menuItem(
            'save',
            id,
            state.list.includes(id) ? 'Check' : 'Plus',
            state.list.includes(id) ? 'Remove from My List' : 'Add to My List'
          ) +
          menuItem('remove', id, 'X', 'Remove from row')
      );
      break;
    case 'remove':
      state.history = state.history.filter((x) => x.id !== id);
      if (catalog[id].addon) rememberAddonTitle(id);
      saveState();
      route === 'home' ? renderHome() : renderCollection();
      showToast('Removed from Continue Watching');
      break;
    case 'notifications':
      state.seen = true;
      saveState();
      button.classList.remove('unread');
      showPopup(
        button,
        `<h3>Notifications</h3>` +
          ['demon', 'last', 'wild']
            .map(
              (key) =>
                `<button class="news" data-do="detail" data-id="${key}"><img src="${catalog[key].wide}" alt=""><span><small>${key === 'last' ? 'New season' : 'Recommended for you'}</small>${catalog[key].name}</span></button>`
            )
            .join('')
      );
      break;
    case 'profile':
      showPopup(
        button,
        `<h3>${escapeHtml(state.name)}</h3>` +
          menuItem('edit', '', 'Pencil', 'Edit profile') +
          menuItem('library', '', 'Bookmark', 'My List') +
          menuItem('history', '', 'Clock3', 'Continue Watching')
      );
      break;
    case 'history':
      go('all-continue');
      break;
    case 'library':
      go('list');
      break;
    case 'edit':
      showProfileEditor();
      break;
    case 'close':
      details.close();
      break;
    case 'watch':
    case 'restart':
    case 'episode':
      openPlayer(id, +s, +e, action === 'restart');
      break;
    case 'exit':
      viewer.close();
      break;
    case 'following': {
      const x = playing,
        first = x.e === catalog[x.id].seasons[x.s - 1];
      openPlayer(x.id, first ? x.s + 1 : x.s, first ? 1 : x.e + 1, true);
      break;
    }
    case 'play':
      if (playing.time >= playing.total) playing.time = 0;
      playing.paused = !playing.paused;
      syncPlayer();
      break;
    case 'rewind':
    case 'skip':
      seek(playing.time + (action === 'skip' ? 10 : -10));
      break;
    case 'mute': {
      const vol = $('#volume');
      if (+vol.value) {
        vol.dataset.previous = vol.value;
        vol.value = 0;
      } else vol.value = vol.dataset.previous || 75;
      vol.dispatchEvent(new Event('input'));
      break;
    }
    case 'fullscreen':
      (document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
      ).catch(() => {});
      break;
  }
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-do]');
  // Only pointer-triggered title dialogs use motion. Escape and keyboard clicks are instant.
  if (b?.dataset.do === 'detail' || details.contains(b) || ev.target === details) {
    const titleAction = b?.dataset.do === 'detail' ||
      (!$('.edit', details) && (b?.dataset.do === 'close' || ev.target === details));
    details.classList.toggle('pointer-motion', titleAction && ev.detail > 0);
  } else if (b?.dataset.do === 'edit') {
    details.classList.remove('pointer-motion');
  }
  if (b) handleAction(b);
  else if (!popup.contains(ev.target)) closePopup();
  if (ev.target === details) {
    const r = details.getBoundingClientRect();
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom)
      details.close();
  }
  if (ev.target.closest('a[href="#home"]') && route === 'home') {
    slide = 0;
    window.scrollTo(0, 0);
    renderHome();
  }
});
document.addEventListener('fullscreenchange', () => {
  if (viewer.open && playing)
    $('[data-do="fullscreen"]', viewer).innerHTML = icon(
      document.fullscreenElement ? 'Minimize' : 'Maximize'
    );
});
document.addEventListener('keydown', (ev) => {
  if (details.open) details.classList.remove('pointer-motion');
  if (ev.key === 'Escape') document.body.classList.remove('drawer');
  if (ev.key === 'Escape' && menuTrigger) {
    menuTrigger.focus();
    closePopup();
    return;
  }
  if (ev.target === searchInput && route === 'search' && !ev.isComposing) {
    navigateResults(ev);
    if (ev.key === 'Escape' && searchInput.value) {
      ev.preventDefault();
      searchInput.value = '';
      searchInput.oninput();
      return;
    }
  }
  if (ev.target.matches('input, select')) {
    if (ev.key === 'Escape' && !ev.isComposing && route === 'search' && !details.open) go('home');
    return;
  }
  if (ev.target.closest('.dots') && ['ArrowLeft', 'ArrowRight'].includes(ev.key)) {
    ev.preventDefault();
    changeSlide(slide + (ev.key === 'ArrowRight' ? 1 : -1));
    $('.dots [aria-pressed="true"]').focus({ preventScroll: true });
    return;
  }
  if (playing && [' ', 'ArrowLeft', 'ArrowRight'].includes(ev.key)) {
    ev.preventDefault();
    handleAction(
      $(
        `[data-do="${ev.key === ' ' ? 'play' : ev.key === 'ArrowLeft' ? 'rewind' : 'skip'}"]`,
        viewer
      )
    );
    return;
  }
  if (!details.open && !viewer.open && ev.key === '/' && !ev.ctrlKey) {
    ev.preventDefault();
    if (route === 'search') searchInput.focus();
    else go('search');
  }
});
let startX;
main.addEventListener(
  'touchstart',
  (ev) => {
    startX = ev.target.closest('.hero') ? ev.touches[0].clientX : null;
  },
  { passive: true }
);
main.addEventListener(
  'touchend',
  (ev) => {
    if (startX === null || !$('.hero')) return;
    const change = startX - ev.changedTouches[0].clientX;
    if (Math.abs(change) > 65) changeSlide(slide + Math.sign(change));
  },
  { passive: true }
);
window.addEventListener(
  'scroll',
  () => {
    updateHeaderBackground();
    closePopup();
  },
  { passive: true }
);
window.addEventListener('resize', () => {
  closePopup();
  $$('.strip').forEach((r) => r.onscroll());
});
searchInput.addEventListener('focus', () => {
  if (route !== 'search') go('search');
});
document.addEventListener('click', ev => {
  if (!ev.target.closest('aside, [data-do="menu"]') || ev.target.closest('nav a'))
    document.body.classList.remove('drawer');
});
window.addEventListener('hashchange', renderRoute);
renderRoute();
