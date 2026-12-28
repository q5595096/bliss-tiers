# Bliss Tiers

An original, English-language, responsive Minecraft PvP ranking website, designed for GitHub Pages.

## Preview

Extract the ZIP and open `docs/index.html` in a browser. The public website runs without a build step, framework, or server.

## Publish on GitHub Pages

1. Create a GitHub repository named `bliss-tiers` (or use your desired name).
2. Upload the contents of this folder to the repository, keeping the `docs` and `tools` folders.
3. In the repository's **Settings → Pages**, choose **Deploy from a branch**.
4. Choose your default branch (usually `main`) and the `/docs` folder, then save.
5. The Pages settings will show the actual website URL after deployment.

Only the `docs` folder is served by this configuration. Everything committed to a public repository is still visible to anyone, even outside that folder. Do not commit any private information.

## Reveal your gamemodes and update rankings

The initial website contains zero modes, players, testers or results; the empty states are intentional.

1. Open `tools/editor.html` locally.
2. Add **only** gamemodes that are ready for public release, plus tester usernames and manually verified results.
3. Click **Download updated data.js**. Replace `docs/data.js` with that file.
4. Preview `docs/index.html` and commit the updated file to GitHub when you want the new information published.
5. For future updates, open the editor with the latest local `docs/data.js`, or import the latest file through the editor.

The editor does not sign in, store changes online or publish. It is a local tool. Never add unrevealed mode names or sensitive information to a public GitHub repository; a hidden page or CSS is not privacy.

The public data filename and format are intentionally simple. Example (made-up values for illustration, not present in the shipped site):

```js
window.BLISS_DATA = {
  "season": "Season 1",
  "discordUrl": "",
  "gamemodes": [
    {"id":"example","name":"Example mode","description":"Example rules.","published":true}
  ],
  "testers": [
    {"name":"ExampleTester","region":"EU","role":"Tester"}
  ],
  "results": [
    {"player":"ExamplePlayer","mode":"example","tier":"HT3","region":"EU","date":"2026-12-28","tester":"ExampleTester"}
  ]
};
```

The Discord link remains hidden until a valid HTTPS Discord URL is supplied. No automatic Discord queue or bot is included. Only publish information that the players and testers have agreed may be publicly displayed.

## Ranking rules (provisional)

Latest verified tier per player per published mode contributes to their overall points. Ties are displayed alphabetically. Regions are derived from the latest verified result. A new provisional ranking scale is included:

| Tier | Points |
| --- | ---: |
| HT1 | 60 |
| LT1 | 45 |
| HT2 | 30 |
| LT2 | 20 |
| HT3 | 12 |
| LT3 | 8 |
| HT4 | 5 |
| LT4 | 4 |
| HT5 | 2 |
| LT5 | 1 |

If a test must be corrected, remove the old result and add the corrected one. Distinct test dates are used for each player and mode. Public points are not cumulative for repeated tests.

## Included features
- Responsive dashboard with pre-season launch state.
- Leaderboard with search, gamemode, region and tier filters.
- Responsive player ranking cards (default on mobile), a table/cards switch, and expanded player profiles with skin render, overall position, region and gamemode tile breakdown.
- Custom-mode reveal page populated only with published modes.
- Test feed and tester roster.
- Tier guide and optional Discord invite.
- Local editor to export updated public data.

## Not included in this static version
Secure staff login, live dashboards, player/tester authentication, online result submissions, automatic Discord sync and a shared database need a backend. The local editor is not a secure online admin panel. No passwords, API keys, personal data or unrevealed modes belong in the repository.

Bliss Tiers is independent and unaffiliated with Mojang Studios or Microsoft.

## Player profiles

The rankings page is the default landing page. It loads current public Minecraft avatars from MCHeads and looks up registered players using PlayerDB's documented API. Profiles link to NameMC without scraping it. Browser-cache entries retain a known UUID for subsequent name changes, and optional `profiles` mappings in `data.js` pin verified UUIDs globally. This synchronization only affects the displayed username and avatar; test results, regions and tier points remain reviewable records. Initial username / UUID lookups can fail if a username has already changed before verification. When a lookup fails, the recorded name and an initials fallback are preserved. Third-party caches can delay skin refreshes.
