'use strict';

const isRemote = id => /^(movie|tv):[1-9]\d*$/.test(id);

async function requestCatalog(view, options = {}) {
  if (location.protocol === 'file:') return null;
  try {
    const response = await fetch('/api/tmdb?' + new URLSearchParams({ view, ...options }), {
      signal: AbortSignal.timeout(9000),
    });
    if (response.ok) return await response.json();
  } catch {
    // Static hosts can also return an HTML document for an unknown API path.
  }
  return null;
}

function registerTitles(items) {
  const ids = new Set();
  for (const item of items) {
    if (!isRemote(item.id)) continue;
    // A later search result shouldn't discard a previously loaded season list.
    if (!catalog[item.id]?.seasonNumbers.length) catalog[item.id] = item;
    ids.add(item.id);
  }
  return [...ids];
}

const shelfRequests = new Map();
function loadShelf(key) {
  if (!shelfRequests.has(key)) {
    const request = requestCatalog(key).then(items => {
      if (!items?.length) {
        shelfRequests.delete(key);
        return false;
      }
      shelves[key][1] = [...registerTitles(items), ...shelves[key][1]];
      return true;
    });
    shelfRequests.set(key, request);
  }
  return shelfRequests.get(key);
}

async function loadEpisodes(id, picker, grid) {
  const season = picker.value;
  grid.textContent = 'Loading episodes…';
  const episodes = await requestCatalog('season', { id, season });
  if (!grid.isConnected || picker.value !== season) return;
  if (!episodes?.length) {
    grid.textContent = episodes ? 'No episodes listed.' : 'Episode details unavailable.';
    return;
  }
  grid.innerHTML = episodes.map(e =>
    `<article><strong>Episode ${escapeHtml(e.number)} · ${escapeHtml(e.name || 'Untitled')}</strong>
    <p>${escapeHtml(e.description || '')}</p></article>`
  ).join('');
}
