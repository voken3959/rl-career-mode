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

- **Logos** are saved to `assets/logos/<team-slug>.webp`, which the clubs page already looks for first. Current team logos come from rocketdraft.app (the org badge on each team page); historic logos come from Liquipedia. The run also rewrites `assets/team-logos.js`, the list that `teams.js` reads to show the badge on every screen, and keeps the `TEAM_LOGO_KEYS` name map used for historic teams.

     Latest run: 49 of 72 real teams. The rest are org-less rosters with no published badge on rocketdraft, Liquipedia, BLAST.tv, start.gg, Polymarket or the org's socials, so they keep the Rocket League fallback mark. A file you add by hand is kept and wins.
- **Countries** (`node tools/fetch-pro-data.mjs countries`) are read from each player's rocketdraft page and saved to `assets/pro-countries.json`. Flags then show next to pro names in the Manager, club rosters and the leaderboard.
- **MMR** now comes from live Rocket League skill data, not tracker.gg. `node tools/fetch-pro-mmr.mjs` maps every pro from the BLAST player list to a Steam or Epic account (manual IDs in `tools/pro-mmr-ids.json`), then asks `https://mmr.kmdw.dev` for their 1v1, 2v2 and 3v3 MMR and their Epic name. Results are cached in `tools/.cache-mmr.json` and saved to `assets/pro-mmr.json`. `node tools/apply-mmr-ratings.mjs` rebuilds every overall from that MMR (2v2 weighs most, then 1v1 and 3v3; blend with career stats, capped at 6 points a player), and writes `assets/pro-players.json` and `.js`. Run the fetch first, then the apply script.

- **Automatic updates:** `.github/workflows/update-mmr.yml` runs both scripts every day at 04:17 UTC, and by hand from the Actions tab. It commits the new data to `main`, so Vercel redeploys and the site shows the new MMR without you doing anything. It needs no secrets. The job keeps the old row when a player's fetch fails, and it stops without committing if fewer than 200 rows remain.
- **Fresh dates:** every published MMR row keeps the date of its own real fetch (from the cache entry `.at`). `meta.updated` on the site is the newest real fetch date, not the day the apply script ran, and `meta.rebuiltAt` records the run date. If no player got a fresh fetch, the old dates stay. Without `tools/.cache-mmr.json` (fresh checkout), `apply-mmr-ratings.mjs` reuses the last published rows and their dates, so `--dry` and offline runs stay safe.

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
node tools/build-tournaments.mjs --jobs 2   # parallel event fetches (default 4)
node tools/build-rlcs-history.mjs           # Wikipedia finals
```

- **BLAST.tv public API** (`https://api.blast.tv/v2/...`) is the source for every RLCS event from October 2021 to the present, including events that have not started yet. For each event it reads the stages, the team list and every match with its score. The script computes round-robin and Swiss group records from those results and takes the champion and runner-up from the Grand Final. It does not invent a placement, a score or a prize.
- **Wikipedia** (`en.wikipedia.org` API) is the source for the season finals from 2016 to 2019 (Seasons 1 to 8). It reads the winner, the runner-up, the dates, the venue and the prize pool only when the article states them. Season 9 had no final (cancelled because of COVID-19 in 2020), and RLCS X ended with regional splits and majors with no world final. The output records both seasons in `gaps`, so the file explains the missing years instead of hiding them.
- **2027 events and types:** every event gets a `type` and `typeLabel` (`worlds`, `major`, `international`, `regional`, `open`, `club`; the site reads these first). The builder adds the announced 2027 Club League Opens from its `EXTRA_EVENTS` list (each with its Liquipedia source link) only when BLAST does not list them yet, and skips them automatically once BLAST publishes them. Names are trimmed of tabs and extra spaces. An upcoming event can have an empty team list, in which case the fields stay empty until the source publishes them.
- **The honest gap:** the early regional events (2016 to 2021) are not complete. Liquipedia has them, but it blocks requests from cloud servers (HTTP 429), so this project cannot read it from a runner or CI. The historic file covers the season finals only. Do not fill the gap with guesses.

Outputs:

- `assets/tournaments.json` and `assets/tournaments.js` (`window.RL_TOURNAMENTS`) — the BLAST events with stages, teams, matches and group records.
- `assets/rlcs-history.json` and `assets/rlcs-history.js` (`window.RLCS_HISTORY`) — the early season finals.

BLAST replies are cached in `tools/.cache-tournaments/`. The cache is only a speed-up; `--refresh` ignores it. The history script takes the live Wikipedia reply each run. A missing value stays `null`, an empty string or "Unknown" in the page. The scripts never guess.

**Automatic updates:** `.github/workflows/update-tournaments.yml` runs both scripts every three hours at :17 UTC (and when a builder changes), and by hand from the Actions tab. It commits only the four data files to `main`, so Vercel redeploys with the new events and scores. It needs no secrets. It does not force-push.

## start.gg live scores and upcoming events

`build-startgg.mjs` builds `assets/startgg.json` and `assets/startgg.js` (`window.RL_STARTGG`) for the home page and the tournaments page. It reads the start.gg GraphQL API (`https://api.start.gg/gql/alpha`) and needs a personal token from start.gg Developer Settings in the `STARTGG_TOKEN` environment variable. Never write the token in a file.

```
node tools/build-startgg.mjs         # fetch and write the two files
node tools/build-startgg.mjs --dry   # print what it found, write nothing
```

- **Live sets:** sets in the ACTIVE state (state 2) for Rocket League events that are running or active now. The page shows a live set only when it started in the last 6 hours, and the time is the browser's local time.
- **Upcoming:** Rocket League tournaments that start in the next 14 days and have at least 4 entrants (the window goes back 2 days to catch running events). Multi-game tournaments only count their Rocket League events. Brackets with 1-2 entrants are dropped.
- **No guesses:** a missing score, team count or city stays `null` or empty. The script stops without writing when start.gg fails or returns 0 events.
- **Without the token:** the script prints a note and exits 0, so the workflow leaves the last good data in place.
- **No empty commits:** when live and upcoming are the same as the old file, `generated` keeps the old time and the files do not change.

**Automatic updates:** `.github/workflows/update-startgg.yml` runs every 20 minutes (and by hand from the Actions tab) and commits only `assets/startgg.json` and `assets/startgg.js`. Add the repo secret `STARTGG_TOKEN` in GitHub → Settings → Secrets and variables → Actions. The token expires after 1 year; make a new one in start.gg Developer Settings and update the secret.

## Season leaderboard and Club Points

`build-leaderboard.mjs` builds `assets/rlcs-leaderboard.js` (`window.RLCS_LEADERBOARD`) for the `/season` page. It needs no browser and no secrets.

- The default year is the newest season in `assets/tournaments.json` (2027 today). For 2027 onward it reads the verified Club Championship snapshot `tools/club-points-<year>.json`: 24 invited clubs, with Club Points from the Kick-Off, the Club League and the Club Finale. After the Kick-Off in London (9-13 Dec 2026), Gentle Mates lead with 80 points. The snapshot lists its sources, its data date and the upcoming events; update the snapshot file when more events are played, then rerun the script.
- Older seasons can still be built from the BLAST leaderboard pages with `--year 2026`. Use `--club` to force the Club Points snapshot.
- The build fails loudly when a row has no team, a duplicate team, a missing placement, or points that do not add up. It never fills a missing result. A season with no `cuts` (2027 so far) has an empty `cuts` object.

```
node tools/build-leaderboard.mjs              # current season (Club Points snapshot)
node tools/build-leaderboard.mjs --year 2026  # BLAST leaderboard pages
node tools/build-leaderboard.mjs --club       # force the Club Points snapshot
```

`build-event-extras.mjs` (prize splits) only fetches events that have no split yet, so a scheduled run is quick and a failed page never deletes an earlier split. Use `--refresh` to scan every event again.

## Automatic data updates

| Workflow | When (UTC) | What it rebuilds |
| --- | --- | --- |
| `update-tournaments.yml` | every 3 hours at :17 | tournaments, historic finals |
| `update-mmr.yml` | daily at 04:17 | live MMR, ratings |
| `update-data.yml` | daily at 05:43 | team Elo, season leaderboard, new prize splits |
| `update-data.yml` (pro-db job) | monthly, day 1 at 05:40 | pro database, live MMR, ratings |
| `update-startgg.yml` | every 20 minutes | start.gg live sets and upcoming events (needs `STARTGG_TOKEN`) |

Each workflow runs by hand from the Actions tab too. They need no secrets, validate the generated files before committing, commit only files that really changed, and `git pull --rebase` before pushing. They never force-push.
