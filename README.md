# FC 27 Trades

Phone app that suggests Ultimate Team trades on PS5. Suggestions only: no EA login, no automatic buying.

- `docs/` is the app (GitHub Pages). Trades, coins and watchlist stay in the phone's browser.
- `updater/` runs on GitHub about every 15 minutes, reads [FUTMCP](https://futmcp.com/install)'s free public API and saves the result to the `data` branch. It limits itself to 1,350 of the 1,500 free calls a day.
- `updater/rules.mjs` holds the trading rules.

Tests: `node --test`

Not affiliated with EA. Prices can be late or wrong. Profit is never guaranteed.
