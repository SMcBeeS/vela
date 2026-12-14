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
};
const shelves = {
  trending: ['Trending Now', trending],
  movies: ['Popular Movies', popular],
  anime: ['Anime Picks', anime],
  tv: ['Binge-Worthy TV', series],
};
const storeKey = 'vela.demo.1';
const initial = {
  list: [],
  name: 'Alex',
  avatar: 'jjk',
  seen: false,
  history: [
    ['jjk', 2, 9, 0.65],
    ['interstellar', 1, 1, 0.38],
    ['shogun', 1, 5, 0.78],
    ['stranger', 4, 4, 0.48],
    ['arcane', 1, 6, 0.28],
    ['batman', 1, 1, 0.25],
  ].map(([id, s, e, p]) => ({ id, s, e, time: Math.round(catalog[id].minutes * 60 * p) })),
};
let state = initial,
  slide = 0,
  route,
  genre = '',
  sort = 'featured',
  playing = null,
  menuTrigger,
  toastTimer;
try {
  state = JSON.parse(localStorage.getItem(storeKey)) || initial;
} catch {}
function save() {
  try {
    localStorage.setItem(storeKey, JSON.stringify(state));
  } catch {}
}
const resume = (id) => state.history.find((x) => x.id === id);
const safe = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const duration = (m) =>
  m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : '') : m + 'm';
const lengthText = (t) =>
  t.seasons.length
    ? t.seasons.length + ' Season' + (t.seasons.length > 1 ? 's' : '')
    : duration(t.minutes);
const episode = (x) => `S${x.s} E${x.e}`;
function icon(n, size = 22) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${['Star', 'Play', 'Pause'].includes(n) ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${paths[n]}</svg>`;
}
function btn(action, label, symbol, cls = '', id = '', size = 22) {
  return `<button type="button" class="icon ${cls}" data-do="${action}" data-id="${id}" aria-label="${safe(label)}" title="${safe(label)}">${icon(symbol, size)}</button>`;
}
function avatar(id) {
  return `<span class="avatar ${id}"><img src="${catalog[id].wide}" alt=""></span>`;
}
function header() {
  $('nav').innerHTML = Object.entries(categories)
    .map(
      ([key, name]) => `<a href="#${key}" ${route === key ? 'aria-current="page"' : ''}>${name}</a>`
    )
    .join('');
  $('.tools').innerHTML =
    btn('search', 'Search', 'Search', '', '', 24) +
    btn('notifications', 'Notifications', 'Bell', state.seen ? '' : 'unread') +
    `<button class="profile" data-do="profile" aria-label="Profile options">${avatar(state.avatar)}${icon('ChevronDown', 16)}</button>`;
  setHeader();
}
function setHeader() {
  $('header').classList.toggle('solid', route !== 'home' || window.scrollY > 30);
}
function notice(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}
function meta(t) {
  return `<div class="metadata"><strong>${icon('Star', 17)}${t.rating.toFixed(1)}</strong><i></i>${t.year}<i></i>${lengthText(t)}<i></i><span>${t.genres}</span><b>${t.age}</b></div>`;
}
function listLabel(id) {
  return state.list.includes(id) ? icon('Check', 21) + 'In My List' : icon('Plus', 22) + 'My List';
}
function actions(t, full = false) {
  const started = resume(t.id);
  return `<div class="actions">
    <button class="primary" data-do="watch" data-id="${t.id}">${icon('Play', 19)}${started ? 'Resume' : 'Watch Now'}</button>
    <button class="secondary" data-do="save" data-id="${t.id}" aria-pressed="${state.list.includes(t.id)}">${listLabel(t.id)}</button>
    ${full ? '' : btn('detail', 'More information', 'Info', 'info', t.id, 24)}
  </div>`;
}
function titleArt(t) {
  if (t.id !== 'dune')
    return `<img class="title-logo" src="assets/${t.id}-logo.png" alt="${t.name}">`;
  return `<span class="dune-title"><svg viewBox="0 0 440 72" role="img" aria-label="Dune: Part Two">
    <path d="M1 3h33a33 33 0 0 1 0 66H1M120 0v36a33 33 0 0 0 66 0V0M240 72V36a33 33 0 0 1 66 0v36M436 3h-34a33 33 0 0 0 0 66h34" fill="none" stroke="currentColor" stroke-width="5.5"/>
    <circle cx="402" cy="36" r="4.5" fill="currentColor"/>
  </svg><span aria-hidden="true">PART TWO</span></span>`;
}
function hero() {
  const t = catalog[featured[slide]];
  return `<section class="hero ${t.id}" aria-label="Featured titles">
    <img class="hero-art" src="${t.wide}" alt="" fetchpriority="high">
    <div class="copy">
      <h1>${titleArt(t)}</h1>
      ${meta(t)}
      <p>${t.description}</p>
      ${actions(t)}
    </div>
    <div class="slides">
      ${btn('prev', 'Previous feature', 'ChevronLeft', 'round')}
      <div class="dots">${featured.map((id, i) => `<button aria-label="Show ${catalog[id].name}" data-do="slide" data-id="${i}" aria-pressed="${i === slide}"></button>`).join('')}</div>
      ${btn('next', 'Next feature', 'ChevronRight', 'round')}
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
function watching(x) {
  const t = catalog[x.id],
    left = Math.ceil(t.minutes - x.time / 60);
  return `<article class="watch-card">
    <button class="still" data-do="watch" data-id="${t.id}" aria-label="Resume ${t.name}">
      <img class="${t.id}" src="${t.wide}" alt="">
      <span class="watch-caption">
        <span class="mini-play">${icon('Play', 15)}</span>
        <span class="watch-text"><strong>${t.name}</strong><small>${t.seasons.length ? episode(x) + ' <em>•</em> ' : ''}${duration(left)} left</small></span>
      </span>
      <span class="track"><span style="width:${(100 * x.time) / (t.minutes * 60)}%"></span></span>
    </button>
    ${btn('options', t.name + ' options', 'Ellipsis', 'options', t.id, 20)}
  </article>`;
}
function poster(id) {
  const t = catalog[id];
  return `<article class="tile">
    <button data-do="detail" data-id="${id}" aria-label="${t.name}">
      <span class="poster"><img loading="lazy" src="${t.poster}" alt=""></span>
      <strong>${t.name}</strong><small>${t.year} <em>•</em> ${t.type}</small>
    </button>
  </article>`;
}
function shelf(key) {
  const cont = key === 'continue',
    [title, items] = cont ? ['Continue Watching', state.history] : shelves[key];
  if (!items.length) return '';
  return `<section class="shelf">
    <div class="shelf-heading"><h2>${title}</h2><a href="#${key === 'movies' || key === 'anime' || key === 'tv' ? key : 'all-' + key}">View all ${icon('ChevronRight', 17)}</a></div>
    <div class="slider">
      <div class="strip ${cont ? 'watching' : ''}">${items.map(cont ? watching : poster).join('')}</div>
      ${btn('back', 'Scroll left', 'ChevronLeft', 'row-arrow left') + btn('forward', 'Scroll right', 'ChevronRight', 'row-arrow right')}
    </div>
  </section>`;
}
function home() {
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
function empty(heading, sub, symbol) {
  return `<div class="empty">${icon(symbol, 40)}<h2>${heading}</h2><p>${sub}</p><a href="#home" class="primary">Browse Home</a></div>`;
}
const normalize = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^\p{L}\d]+/gu, '');
function collection() {
  const search = route === 'search',
    cont = route === 'all-continue';
  const label =
    categories[route] || (cont ? 'Continue Watching' : search ? 'Search' : 'Trending Now');
  const items =
    route === 'list'
      ? state.list
      : search
        ? titles.map((t) => t.id)
        : cont
          ? []
          : shelves[route === 'all-trending' ? 'trending' : route][1];
  const genres = [...new Set(items.flatMap((id) => catalog[id].genres.split(', ')))].sort();
  main.innerHTML = `<section class="page">
    <div class="page-top">${btn('home', 'Back to home', 'ArrowLeft', 'round')}<h1>${label}</h1></div>
    ${search ? `<label class="searchbox">${icon('Search', 25)}<input aria-label="Search titles or genres" placeholder="Search titles or genres" type="search" autocomplete="off"></label>` : ''}
    ${
      items.length
        ? `<div class="filters"><h2 id="results"></h2>
      <select id="genre" aria-label="Filter by genre"><option value="">All genres</option>${genres.map((g) => `<option>${g}</option>`).join('')}</select>
      <select id="sort" aria-label="Sort titles"><option value="featured">${route === 'list' ? 'Recently saved' : 'Featured'}</option><option value="rating">Top rated</option><option value="year">Newest</option><option value="name">A–Z</option></select></div>`
        : ''
    }
    <div id="grid" class="grid ${cont ? 'watching' : ''}"></div></section>`;
  if (cont) {
    $('#grid').innerHTML =
      state.history.map(watching).join('') ||
      empty('You’re all caught up', 'Titles you start will appear here.', 'Clock3');
    return;
  }
  if (!items.length) {
    $('#grid').innerHTML = empty(
      'Your list is empty',
      'Use + My List on a title to save it here.',
      'Bookmark'
    );
    return;
  }
  const input = $('.searchbox input');
  function update() {
    genre = $('#genre').value;
    sort = $('#sort').value;
    const query = normalize(input?.value || '');
    let filtered = items
      .map((id) => catalog[id])
      .filter(
        (t) =>
          (!genre || t.genres.includes(genre)) &&
          normalize([t.name, t.genres, t.type, t.year].join(' ')).includes(query)
      );
    if (sort !== 'featured')
      filtered.sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : b[sort] - a[sort]));
    $('#results').textContent =
      search && !query && !genre
        ? 'Explore all'
        : filtered.length + (filtered.length === 1 ? ' title' : ' titles');
    $('#grid').innerHTML =
      filtered.map((t) => poster(t.id)).join('') ||
      empty('No titles found', 'Try another title or choose a different genre.', 'Search');
  }
  $('#genre').value = genres.includes(genre) ? genre : '';
  $('#sort').value = sort;
  $('#genre').onchange = $('#sort').onchange = update;
  if (input) {
    input.oninput = update;
    input.focus();
  }
  update();
}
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
function toggleList(id) {
  const remove = state.list.includes(id);
  state.list = remove ? state.list.filter((x) => x !== id) : [id, ...state.list];
  save();
  if (route === 'list') collection();
  $$(`.actions [data-do="save"][data-id="${id}"]`).forEach((b) => {
    b.innerHTML = listLabel(id);
    b.setAttribute('aria-pressed', String(!remove));
  });
  if (!details.open) notice(remove ? 'Removed from My List' : 'Added to My List');
}
function showDetails(id) {
  const t = catalog[id],
    current = resume(id);
  details.innerHTML = `<div class="detail-art"><img src="${t.wide}" alt=""></div>
    ${btn('close', 'Close details', 'X', 'close')}
    <div class="detail-body"><h2>${t.name}</h2>${meta(t)}${actions(t, true)}<p>${t.description}</p>
    ${current ? `<div class="resume-label">${t.seasons.length ? episode(current) + ' · ' : ''}${duration(Math.ceil(t.minutes - current.time / 60))} left <button data-do="restart" data-id="${id}">Start over</button></div>` : ''}
    ${t.seasons.length ? `<div class="episodes"><h3>Episodes</h3><select aria-label="Season" id="season">${t.seasons.map((_, i) => `<option value="${i + 1}">Season ${i + 1}</option>`).join('')}</select></div><div id="episode-grid"></div>` : ''}</div>`;
  if (t.seasons.length) {
    const picker = $('#season');
    picker.value = current?.s || 1;
    picker.onchange = () => {
      const s = Number(picker.value);
      $('#episode-grid').innerHTML = Array.from(
        { length: t.seasons[s - 1] },
        (_, i) =>
          `<button class="${current?.s === s && current?.e === i + 1 ? 'active' : ''}" data-do="episode" data-id="${id}" data-s="${s}" data-e="${i + 1}">${icon('Play', 13)} Episode ${i + 1}</button>`
      ).join('');
    };
    picker.onchange();
  }
  details.showModal();
  details.scrollTop = 0;
}
// Playback is a local UI simulation. No media or account services are contacted.
function remember() {
  if (!playing) return;
  const { id, s, e, time, total } = playing;
  state.history = state.history.filter((item) => item.id !== id);
  if (time < total) state.history.unshift({ id, s, e, time: Math.floor(time) });
  save();
}
function clock(seconds) {
  const h = Math.floor(seconds / 3600),
    m = Math.floor(seconds / 60) % 60,
    s = Math.floor(seconds % 60);
  return (h ? h + ':' : '') + [m, s].map((v) => String(v).padStart(2, '0')).join(':');
}
function syncPlayer() {
  const x = playing;
  $('#timeline').value = x.time;
  $('#timeline').style.setProperty('--done', (100 * x.time) / x.total + '%');
  $('#timestamp').textContent = clock(x.time) + ' / ' + clock(x.total);
  const playBtn = $('[data-do="play"]', viewer),
    label = x.paused ? 'Play' : 'Pause';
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
function watch(id, s, e, restart = false) {
  const t = catalog[id],
    x = resume(id);
  s = s || x?.s || 1;
  e = e || x?.e || 1;
  const time = !restart && s === x?.s && e === x?.e ? x.time : 0;
  const next = t.seasons[s - 1] > e || t.seasons.length > s;
  playing = { id, s, e, time, total: t.minutes * 60, paused: false, speed: 1 };
  details.close();
  viewer.innerHTML = `<img class="screen" alt="" src="${t.wide}">
    <div class="player-top">${btn('exit', 'Exit player', 'ArrowLeft', 'round')}
      <div><h2>${t.name}</h2>${t.seasons.length ? `<small>Season ${s} · Episode ${e}</small>` : ''}</div>
      <span>Player preview</span>
    </div>
    <div class="transport">${btn('rewind', 'Back 10 seconds', 'RotateCcw', '', id, 25)}
      ${btn('play', 'Pause', 'Pause', 'big-play', id, 29)}
      ${btn('skip', 'Forward 10 seconds', 'RotateCw', '', id, 25)}</div>
    <div class="controls">
      <input type="range" id="timeline" min="0" max="${playing.total}" aria-label="Seek">
      <div>${btn('mute', 'Mute', 'Volume2')}<input type="range" id="volume" min="0" max="100" value="75" aria-label="Volume">
        <small id="timestamp"></small>
        <select id="speed" aria-label="Playback speed">${[0.5, 1, 1.25, 1.5, 2].map((v) => `<option value="${v}" ${v === 1 ? 'selected' : ''}>${v}×</option>`).join('')}</select>
        ${next ? btn('following', 'Next episode', 'SkipForward') : ''}
        ${document.fullscreenEnabled ? btn('fullscreen', 'Toggle fullscreen', document.fullscreenElement ? 'Minimize' : 'Maximize') : ''}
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
setInterval(() => {
  if (playing && !playing.paused) seek(playing.time + playing.speed / 2);
}, 500);
setInterval(remember, 5000);
window.addEventListener('pagehide', remember);
viewer.onclose = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  remember();
  playing = null;
  viewer.innerHTML = '';
  if (route === 'home') home();
  else if (route === 'all-continue') collection();
};
function navigate() {
  const key = location.hash.slice(1);
  route =
    Object.hasOwn(categories, key) || ['search', 'all-continue', 'all-trending'].includes(key)
      ? key
      : 'home';
  sort = 'featured';
  genre = '';
  if (viewer.open) viewer.close();
  details.close();
  closePopup();
  window.scrollTo(0, 0);
  header();
  route === 'home' ? home() : collection();
  document.title =
    'Vela — ' +
    (categories[route] ||
      { 'all-trending': 'Trending Now', 'all-continue': 'Continue Watching', search: 'Search' }[
        route
      ]);
}
function go(page) {
  if (page === route) navigate();
  else location.hash = page;
}
function handleAction(button) {
  const { do: action, id, s, e } = button.dataset;
  if (!['notifications', 'profile', 'options'].includes(action)) closePopup();
  switch (action) {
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
      toggleList(id);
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
      save();
      route === 'home' ? home() : collection();
      notice('Removed from Continue Watching');
      break;
    case 'notifications':
      state.seen = true;
      save();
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
        `<h3>${safe(state.name)}</h3>` +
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
      details.innerHTML = `<form class="edit">${btn('close', 'Close profile', 'X', 'close')}<h2>Edit profile</h2><label>Display name<input required maxlength="24" value="${safe(state.name)}" name="user"></label>
        <fieldset><legend>Choose an avatar</legend>${['jjk', 'shogun', 'arcane', 'interstellar'].map((key) => `<label><input type="radio" name="avatar" value="${key}" aria-label="${catalog[key].name}" ${state.avatar === key ? 'checked' : ''}>${avatar(key)}</label>`).join('')}</fieldset>
        <button class="primary">Save changes</button></form>`;
      $('.edit').onsubmit = (ev) => {
        ev.preventDefault();
        const data = new FormData(ev.target);
        state.name = data.get('user').trim() || state.name;
        state.avatar = data.get('avatar');
        save();
        header();
        details.close();
        notice('Profile updated');
      };
      details.showModal();
      break;
    case 'close':
      details.close();
      break;
    case 'watch':
    case 'restart':
    case 'episode':
      watch(id, +s, +e, action === 'restart');
      break;
    case 'exit':
      viewer.close();
      break;
    case 'following': {
      const x = playing,
        first = x.e === catalog[x.id].seasons[x.s - 1];
      watch(x.id, first ? x.s + 1 : x.s, first ? 1 : x.e + 1, true);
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
    home();
  }
});
document.addEventListener('fullscreenchange', () => {
  if (viewer.open)
    $('[data-do="fullscreen"]').innerHTML = icon(
      document.fullscreenElement ? 'Minimize' : 'Maximize'
    );
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && menuTrigger) {
    menuTrigger.focus();
    closePopup();
    return;
  }
  if (ev.target.matches('input, select')) {
    if (ev.key === 'Escape' && route === 'search' && !details.open) go('home');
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
    go('search');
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
    setHeader();
    closePopup();
  },
  { passive: true }
);
window.addEventListener('resize', () => {
  closePopup();
  $$('.strip').forEach((r) => r.onscroll());
});
window.addEventListener('hashchange', navigate);
navigate();
