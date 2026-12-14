# Vela

Open **index.html** in a modern browser. Keep the assets folder and source files together. No installation, accounts or network access are needed.

## Using the demo

- Browse the featured titles with the arrow buttons or dots. On a phone, swipe the banner.
- Open **Movies**, **TV Shows** or **Anime** to filter by genre and sort by rating, year or title. Press **/** to search.
- Select a poster to view details, save a title or pick an episode. Use the three-dot menu on a Continue Watching card to remove it from the row.
- The player preview uses still artwork and a simulated clock. Space toggles play and pause. The arrow keys seek ten seconds. Escape closes a dialog.
- My List, viewing progress and profile changes are kept in local browser storage when available. Moving the app to another path or browser may start a new session.

## Source files

- `index.html` contains the application shell.
- `styles.css` defines the layouts and responsive breakpoints.
- `catalog.js` contains the 30 sample titles and curated collections. Ratings, seasons, episode counts, runtimes and notifications are illustrative. Some long-running shows have partial episode lists.
- `app.js` handles navigation, local state and rendering. The player simulates its controls without video or audio. No backend or streaming integration is included.
- `icons.js` contains selected Lucide paths.

## Artwork and credits

Title artwork is sourced from [The Movie Database](https://www.themoviedb.org/) for this local UI prototype. This product is not endorsed or certified by TMDB. Artwork and trademarks belong to their respective owners. Review permissions or substitute your own licensed media before public distribution.

[DM Sans](https://fonts.google.com/specimen/DM+Sans) and [Lucide](https://lucide.dev/) license files are in the assets folder. [Artwork notes](ARTWORK.md) list the source pages and the built-in image generation prompt for the feature banner.

