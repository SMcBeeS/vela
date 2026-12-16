'use strict';

// List endpoints return genre IDs, while details include names.
const genres = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime',
  99: 'Documentary', 18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History',
  27: 'Horror', 10402: 'Music', 9648: 'Mystery', 10749: 'Romance', 878: 'Sci-Fi',
  10770: 'TV Movie', 53: 'Thriller', 10752: 'War', 37: 'Western',
  10759: 'Action, Adventure', 10762: 'Kids', 10763: 'News', 10764: 'Reality',
  10765: 'Sci-Fi, Fantasy', 10766: 'Soap', 10767: 'Talk', 10768: 'War & Politics',
};

function image(path, size) {
  return /^\/[\w-]+\.(jpg|png|webp)$/.test(path) ? 'https://image.tmdb.org/t/p/' + size + path : '';
}

function title(item, type) {
  if (!['movie', 'tv'].includes(type) || !Number.isSafeInteger(item.id) || item.id <= 0 || item.adult)
    return null;
  const ids = item.genre_ids || item.genres?.map(g => g.id) || [];
  const seasons = (item.seasons || []).filter(s => Number.isInteger(s.season_number));
  return {
    id: type + ':' + item.id,
    name: item.title || item.name || item.original_title || item.original_name || 'Untitled',
    type: type === 'movie' ? 'Movie' : 'TV Show',
    year: Number((item.release_date || item.first_air_date || '').slice(0, 4)) || null,
    rating: item.vote_average || null,
    genres: [...new Set(ids.map(id => genres[id]).filter(Boolean).flatMap(g => g.split(', ')))].join(', '),
    minutes: item.runtime || null,
    description: item.overview || '',
    poster: image(item.poster_path, 'w500'),
    wide: image(item.backdrop_path, 'w1280'),
    seasons: seasons.map(s => s.episode_count),
    seasonNumbers: seasons.map(s => s.season_number),
  };
}

const collections = {
  trending: 'trending/all/week',
  movies: 'discover/movie',
  tv: 'discover/tv',
  anime: 'discover/tv',
  search: 'search/multi',
};

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' });
  const { view, q, id, season } = req.query;
  const params = new URLSearchParams({ language: 'en-US' });
  let path;
  if (typeof view === 'string' && Object.hasOwn(collections, view)) {
    path = collections[view];
    if (view === 'search') {
      if (typeof q !== 'string' || !q.trim() || q.length > 200)
        return res.status(400).json({ error: 'Invalid search' });
      params.set('query', q.trim());
    }
    if (view === 'anime') {
      params.set('with_genres', '16');
      params.set('with_original_language', 'ja');
    }
  } else if (typeof id === 'string' && /^(movie|tv):[1-9]\d{0,14}$/.test(id)) {
    if (view === 'details') path = id.replace(':', '/');
    if (view === 'season' && id.startsWith('tv:') && typeof season === 'string' && /^\d{1,5}$/.test(season))
      path = id.replace(':', '/') + '/season/' + season;
  }
  if (!path) return res.status(400).json({ error: 'Invalid catalog request' });
  const token = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  if (!token) return res.status(503).json({ error: 'Catalog not configured' });

  try {
    const response = await fetch('https://api.themoviedb.org/3/' + path + '?' + params, {
      headers: { Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw new Error();
    const data = await response.json();
    let result;
    if (view === 'season') {
      result = data.episodes.map(e => ({ number: e.episode_number, name: e.name, description: e.overview }));
    } else if (view === 'details') {
      result = title(data, id.split(':')[0]);
      if (result?.id !== id) throw new Error();
    } else {
      const type = path.startsWith('discover/') ? path.split('/')[1] : null;
      result = data.results.map(item => title(item, type || item.media_type)).filter(Boolean);
    }
    if (view !== 'search') res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=3600');
    return res.json(result);
  } catch {
    return res.status(502).json({ error: 'Catalog unavailable' });
  }
};
