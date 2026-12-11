# Pro data scripts

## Pro player database

`build-pro-db.mjs` builds the real player database for the RLCS 2027 rosters. It uses plain HTTPS, spaces its requests and caches replies in `tools/.cache-pro-db`. It needs no browser.

```
node tools/build-pro-db.mjs
```

It writes two files:

- `assets/pro-players.json` — the data: career stats from BLAST.tv, season team history and overalls from Rocket Draft, nationalities and birth dates, plus a derived role, role tags and the six game attributes.
- `assets/pro-players.js` — the same data as `window.PRO_PLAYERS`. The game loads this file before `career-core.js`, so the data is ready when a career starts.

The current build covers 72 teams and 218 players (216 starters and 2 subs): 167 have BLAST stats and 216 have researched history; 2 use estimated history.

A player with no public stats keeps `stats: null`, a flat attribute line at his overall and the role "All-Round". A player with fewer than 200 career games also stays "All-Round", because a short sample cannot prove a specialist role. When a season row is only a fallback, the JSON marks it `estimated: true` (2 players: `gear`, `mizu`). The game shows "est." next to those rows and "No public match stats" in the player profile. The script does not guess a missing value.

## Pro data script

`fetch-pro-data.mjs` fills in two things for the 72 real RLCS 2027 teams. Run it on your own computer (Node 18+), from the project folder:

```
node tools/fetch-pro-data.mjs          # logos and MMR
node tools/fetch-pro-data.mjs logos    # team logos only
node tools/fetch-pro-data.mjs mmr      # player MMR only
```

- **Logos** are saved to `assets/logos/<team-slug>.webp`, which the clubs page already looks for first. They come from rocketdraft.app (the org badge on each team page). The run also rewrites `assets/team-logos.js`, the list that `teams.js` reads to show the badge on every screen.

     Latest run: 49 of 72 real teams. The rest are org-less rosters with no published badge on rocketdraft, Liquipedia, BLAST.tv, start.gg, Polymarket or the org's socials, so they keep the Rocket League fallback mark. A file you add by hand is kept and wins.
- **Countries** (`node tools/fetch-pro-data.mjs countries`) are read from each player's rocketdraft page and saved to `assets/pro-countries.json`. Flags then show next to pro names in the Manager, club rosters and the leaderboard.
- **MMR** now comes from live Rocket League skill data, not tracker.gg. `node tools/fetch-pro-mmr.mjs` maps every pro from the BLAST player list to a Steam or Epic account (manual IDs in `tools/pro-mmr-ids.json`), then asks `https://mmr.kmdw.dev` for their 1v1, 2v2 and 3v3 MMR and their Epic name. Results are cached in `tools/.cache-mmr.json` and saved to `assets/pro-mmr.json`. `node tools/apply-mmr-ratings.mjs` rebuilds every overall from that MMR (2v2 weighs most, then 1v1 and 3v3; blend with career stats, capped at 6 points a player), and writes `assets/pro-players.json` and `.js`. Run the fetch first, then the apply script.

- **Automatic updates:** `.github/workflows/update-mmr.yml` runs both scripts every day at 04:17 UTC, and by hand from the Actions tab. It commits the new data to `main`, so Vercel redeploys and the site shows the new MMR without you doing anything. It needs no secrets. The job keeps the old row when a player's fetch fails, and it stops without committing if fewer than 200 rows remain.

- **Ratings stay stable:** each player has `ovrBase`, the career OVR from before MMR. The daily run computes `0.55 * ovrBase + 0.45 * MMR curve`, so the same MMR gives the same OVR every day. Only real MMR changes move a rating.

- **Coverage:** 206 of 218 pros have a public ranked account. The other 12 have no Steam or Epic account linked on BLAST, Liquipedia or RL Garage. Their `mmr` is `null`, `ratingBasis` is `career`, their OVR stays career-based, and the profile shows **Unknown** for rank, 2v2 MMR and 1v1 / 3v3.

- **The old tracker.gg path** (`fetch-pro-data.mjs mmr` and `tools/mmr-console.js`) still exists as a fallback, but tracker.gg blocks cloud servers with Cloudflare. Prefer the two scripts above.

**MMR runs through your own Chrome**, because tracker.gg blocks plain scripts. One-time setup in the project folder: `npm i playwright` (no browser download needed). Then run the mmr command: a Chrome window opens, and if tracker.gg shows a "verify you are human" box, tick it once. Leave the window alone until it closes itself. Add `--node` to skip Chrome and use plain requests. If tracker.gg still refuses, the script stops and keeps what it already found, so you can run it again later. Names are matched exactly, so a few may match the wrong person; to fix one, add it to `tools/pro-accounts.json`:

```json
{ "zen": { "platform": "epic", "id": "TheirExactEpicName" } }
```

Reload the site afterwards (and commit the new files in `assets/` if you want them on the live site).

## MMR without any script automation

If tracker.gg keeps showing its "verify you are human" loop, use your normal Chrome instead: open https://rocketleague.tracker.network/, press F12, open the Console tab, paste the contents of `tools/mmr-console.js` and press Enter. When it finishes it downloads `pro-mmr.json`; move that file into `assets/`.

## Tournament database

Two scripts build the tournament pages. Both use plain HTTPS and need no browser and no secrets.

```
node tools/build-tournaments.mjs            # cached run
node tools/build-tournaments.mjs --refresh  # ignore the cache and fetch again
node tools/build-rlcs-history.mjs           # Wikipedia finals
```

- **BLAST.tv public API** (`https://api.blast.tv/v2/...`) is the source for every RLCS event from October 2021 to the present, including events that have not started yet. For each event it reads the stages, the team list and every match with its score. The script computes round-robin and Swiss group records from those results and takes the champion and runner-up from the Grand Final. It does not invent a placement, a score or a prize.
- **Wikipedia** (`en.wikipedia.org` API) is the source for the season finals from 2016 to 2019 (Seasons 1 to 8). It reads the winner, the runner-up, the dates, the venue and the prize pool only when the article states them. Season 9 had no final (cancelled in 2020), and RLCS X ended with regional majors and no world final.
- **The honest gap:** the early regional events (2016 to 2021) are not complete. Liquipedia has them, but it blocks requests from cloud servers (HTTP 429), so this project cannot read it from a runner or CI. The historic file covers the season finals only. Do not fill the gap with guesses.

Outputs:

- `assets/tournaments.json` and `assets/tournaments.js` (`window.RL_TOURNAMENTS`) — the BLAST events with stages, teams, matches and group records.
- `assets/rlcs-history.json` and `assets/rlcs-history.js` (`window.RLCS_HISTORY`) — the early season finals.

BLAST replies are cached in `tools/.cache-tournaments/`. The cache is only a speed-up; `--refresh` ignores it. The history script takes the live Wikipedia reply each run. A missing value stays `null`, an empty string or "Unknown" in the page. The scripts never guess.

**Automatic updates:** `.github/workflows/update-tournaments.yml` runs both scripts every day at 05:23 UTC, and by hand from the Actions tab. It commits only the four data files to `main`, so Vercel redeploys with the new events and scores. It needs no secrets. It does not force-push.
