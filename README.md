<h1 align="center"><img src="assets/vela.svg" width="35" alt=""> Vela</h1>

<p align="center">A responsive streaming interface prototype for movies, TV shows, and anime, built with vanilla JavaScript.</p>

<p align="center">
  <strong><a href="https://vela-phi-five.vercel.app/">▶ Live Demo</a></strong>
  &nbsp; · &nbsp;
  <a href="docs/screenshots/mobile-details.png">Mobile view</a>
</p>

[![Vela on desktop with Dune: Part Two featured above Continue Watching and Trending Now](docs/screenshots/home.png)](https://vela-phi-five.vercel.app/)

## Try it

Press <kbd>/</kbd> and search for `shogun`. Open **Shōgun**, save it to **My List**, and choose an episode. Skip ahead, close the player, and refresh the page to pick up where you left off in **Continue Watching**.

- **Browse** 30 sample titles across Movies, TV Shows, and Anime. Swipe the featured banner on a phone or use the arrow buttons on desktop.
- **Find a title** by name or genre. Filter a collection by genre and sort by rating, release year, or title.
- **Try the player** with <kbd>Space</kbd> to pause, <kbd>←</kbd> and <kbd>→</kbd> to seek ten seconds, and <kbd>Esc</kbd> to close.

Vela runs as a static site. The player uses still artwork and a simulated clock. There is no video stream, account system, or backend. Ratings, runtimes, episode lists, and notifications are sample data. Some shows include only a selection of seasons.

## Run locally

[Download the ZIP](https://github.com/SMcBeeS/vela/archive/refs/heads/main.zip) and extract it, or clone the repository.

```sh
git clone https://github.com/SMcBeeS/vela.git
cd vela
```

Open [`index.html`](index.html) in a modern browser with the file tree intact. All assets are bundled, so the app runs offline without installing packages or building anything.

In Codex Cloud, managed Chromium blocks direct `file://` access. From the repository root, start a local HTTP server:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/` in Chromium.

Saved titles, progress, and profile preferences stay in the current browser under `vela.demo.1` in `localStorage`. The live demo and a local copy have separate histories. If storage is unavailable, changes last for the current session.

## Project layout

| File | Purpose |
| --- | --- |
| [`index.html`](index.html) | Page shell, navigation, and dialogs |
| [`styles.css`](styles.css) | Layout, responsive breakpoints, and reduced motion |
| [`catalog.js`](catalog.js) | Sample titles, seasons, asset paths, and curated rows |
| [`app.js`](app.js) | Hash routing, search, local state, and player controls |
| [`icons.js`](icons.js) | Inline SVG paths for interface icons |
| [`assets/`](assets/) | Posters, backdrops, logos, font, and third-party notices |

Vercel serves the repository root using the **Other** preset. Merges to `main` automatically update the live demo.

## Artwork and credits

[Artwork notes](ARTWORK.md) include the catalog sources and the image generation prompt for the Dune banner. Catalog artwork comes from [The Movie Database](https://www.themoviedb.org/). This project is not endorsed or certified by TMDB. Artwork and trademarks belong to their respective owners. Review permissions or substitute licensed artwork before public distribution.

- [DM Sans](https://fonts.google.com/specimen/DM+Sans) · [SIL Open Font License](assets/OFL.txt)
- [Lucide](https://lucide.dev/) · [Icon license notices](assets/LUCIDE-LICENSE.txt)

