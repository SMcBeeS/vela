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

Vela works offline with its demo catalog. The preview player uses still artwork and a simulated clock. The bundled titles have sample metadata and some shows include only selected seasons. An optional Vercel function adds TMDB metadata. Only the original demo titles have preview controls.

## Run locally

[Download the ZIP](https://github.com/SMcBeeS/vela/archive/refs/heads/main.zip) and extract it, or clone the repository.

```sh
git clone https://github.com/SMcBeeS/vela.git
cd vela
```

Open [`index.html`](index.html) in a modern browser with the file tree intact. All demo assets are bundled, so the app runs offline without installing packages or building anything.

In Codex Cloud, managed Chromium blocks direct `file://` access. For demo-only use, start a local HTTP server from the repository root. Do not run a static file server in a directory containing secrets such as `.env.local`.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/` in Chromium.

Saved titles, progress, and profile preferences stay in the current browser under `vela.demo.1` in `localStorage`. The live demo and a local copy have separate histories. If storage is unavailable, changes last for the current session.

## Stremio-compatible add-ons

Open **Add-ons** in the sidebar. Paste an HTTPS link ending in `/manifest.json` or the equivalent `stremio://` link, then select **Install**. Use a configured manifest if the provider requires setup. Vela accepts one configuration per manifest ID. Disable a provider temporarily or remove it to replace its configuration.

- Choose a source under **Catalogs**. Vela loads one response at a time and offers search, genre and required catalog fields when declared. There is no automatic pagination.
- Open a title and choose a video or episode if listed. Vela uses the [Stremio HTTP protocol](https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/protocol.md). Matching metadata, stream and subtitle providers can be separate add-ons. Install a compatible metadata provider if a series catalog has no episode details. Demo and TMDB entries keep their own IDs and playback rules.
- Select **Play** for a direct HTTPS stream. The browser must support its container and codecs. Use the subtitle selector for UTF-8 WebVTT or SRT. Vela uses the [SDK subtitle handler](https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/api/requests/defineSubtitlesHandler.md) with the exact video ID and optional video hash, size and filename hints.
- **Continue Watching** remembers the video and position. Choose **Resume** with an available stream. Removing a provider retains saved titles and history. The provider must be enabled to play its titles.

Only install trusted add-ons. Manifest URLs (including any configuration secrets) are stored in plaintext in this browser's local storage. Requests go directly to providers, which may receive title and video IDs, catalog filters and subtitle hints. Use links you are authorized to use. Vela does not log these URLs, but browser developer tools and provider logs can expose them. Serve the app over HTTP locally or HTTPS in production. Providers must allow CORS for JSON, media and captions.

The website labels torrent and magnet sources **Desktop only**. Codecs the browser cannot decode need transcoding or a compatible player. Sources requiring proxy headers, external players and embedded services are unsupported. Vela does not run a proxy, enginefs, tracking events or Stremio account sync.

## Windows desktop

Use Node.js 24 and npm. From the repository root, run the following commands in PowerShell.

```powershell
cd desktop
npm ci
npm start
```

To build the unsigned Windows x64 folder, run `npm run build:win` from `desktop`. Keep the full `desktop/dist/Vela-win32-x64` folder together and launch `Vela.exe`. Start and build stage the shared UI from the checkout. Desktop dependencies are separate from the website. The desktop main process uses the same optional TMDB handler and reads `TMDB_READ_ACCESS_TOKEN` from the environment at launch. No token is bundled. Installed providers, My List and progress use local storage in the desktop profile, independently of your browser.

Choose **Play** or **Resume** on a torrent or magnet to start local WebTorrent. Use only authorized media. **Peers can see your IP and your client may upload downloaded pieces.** The client uses public DHT discovery for v1 hashes, including BTIH magnets. It ignores supplied trackers, web seeds and peer URLs. Private or tracker-only swarms and v2-only torrents are unsupported. A supplied zero-based `fileIdx` must identify a video. Without it, select a file when several MP4, M4V, WebM, MKV, MOV or OGV candidates exist. Playback depends on Electron codec support. There is no transcoding.

The main process serves byte ranges through a random, session-only `vela://app/media/` URL. No HTTP server or cloud service is involved. One session can cache up to 16 GiB under the desktop profile. Larger torrents, more than 4096 files, more than 262144 pieces or pieces larger than 16 MiB are rejected. Exit the player to stop sharing and clear the cache. Reload, app shutdown and the next launch also clear it. Metadata and buffering time out after 45 seconds. The file picker expires after five minutes.

From `desktop`, run `npm test` for validation, timeout and byte-range checks. With FFmpeg (including libvpx) on PATH, run `npm run test:player` to generate original videos and exercise the shared UI against a controlled add-on in Electron. It connects to a local seed with external discovery disabled. Run the web tests separately from the repository root.

## Optional TMDB catalog

1. Get an **API Read Access Token** from [TMDB API settings](https://www.themoviedb.org/settings/api). Use the raw token without a Bearer prefix.
2. For local use, copy [.env.example](.env.example) to `.env.local` in the repository root. Set `TMDB_READ_ACCESS_TOKEN` there. Run `npx vercel dev` from the root and open the URL it prints. Restart after changing the token. Opening the HTML directly or using a static server runs demo mode.
3. For deployment, go to **Vercel → Vela project → Settings → Environment Variables**. Add `TMDB_READ_ACCESS_TOKEN` for Production and any desired Preview environments, then redeploy. Keep the token out of browser scripts and public variables. Never commit local env files.

Home adds weekly trending titles. Movies, TV Shows and Anime use TMDB Discover (Anime uses Japanese-language animated TV). These views and title search show the first results page alongside matching demo entries. Genre and sort controls apply to the loaded titles. Metadata follows Vela’s English interface. A demo preview and a TMDB listing for the same title can appear separately. Saved TMDB entries use `movie:<id>` or `tv:<id>` and keep a local metadata snapshot. Missing credentials or service failures leave the demo available.

Run `npm ci` and `npm test` with Node.js 22 or later for DOM and function tests using mocked responses. No token is required.

## Project layout

| File | Purpose |
| --- | --- |
| [`index.html`](index.html) | Page shell, navigation, and dialogs |
| [`styles.css`](styles.css) | Layout, responsive breakpoints, and reduced motion |
| [`catalog.js`](catalog.js) | Sample titles, seasons, asset paths, and curated rows |
| [`api/tmdb.js`](api/tmdb.js) | Server-side TMDB requests and mapping to Vela titles |
| [`tmdb.js`](tmdb.js) | Catalog loading, shelf merging and episode lists |
| [`stremio.js`](stremio.js) | Manifest validation and Stremio HTTP resources |
| [`addons.js`](addons.js) | Local add-on management, catalogs, streams and subtitles |
| [`app.js`](app.js) | Hash routing, search, local state, and player controls |
| [`icons.js`](icons.js) | Inline SVG paths for interface icons |
| [`assets/`](assets/) | Posters, backdrops, logos, font, and third-party notices |

Vercel serves the repository root using the **Other** preset. Merges to `main` automatically update the live demo.

## Artwork and credits

[Artwork notes](ARTWORK.md) include the catalog sources and the image generation prompt for the Dune banner. Catalog artwork comes from [The Movie Database](https://www.themoviedb.org/). This product uses the TMDB API but is not endorsed or certified by TMDB. Artwork and trademarks belong to their respective owners. Review permissions or substitute licensed artwork before public distribution.

- [DM Sans](https://fonts.google.com/specimen/DM+Sans) · [SIL Open Font License](assets/OFL.txt)
- [Lucide](https://lucide.dev/) · [Icon license notices](assets/LUCIDE-LICENSE.txt)

