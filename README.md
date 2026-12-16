<p align="center"><img src="assets/road-to-pro.png" alt="Road To Pro" width="340"></p>

# Road To Pro

Road To Pro is a browser-based Rocket League tournament site. It holds every RLCS event from 2016 to today, with teams, brackets, results, rankings and stats.

## Play it

Open `index.html` in a browser (it is the hub), or serve the folder locally:

```bash
python -m http.server 8000
# then visit http://localhost:8000
```

The home page links the tournament section: events, power rankings, stats, season points, the pro database, the simulator and the teams you follow. The event list lives at `/tournaments`, one event at `/tournament/?id=…`. Every event page has a **Finishes** table: each team gets a band from the round it went out in, such as `Top 16-8`. A team that won a match but left on table points counts in the round of its last match. A team with no decided match gets no band, so the page never guesses.

The pro database lives at `/database`: filter and sort every pro, open a full profile, compare two players, view team squads and export the table as CSV. The old career game pages are still in the repo, but no page links to them.

Each team page at `/team?name=…` shows the roster, honours, record by season and event (series and game W–L, win %, streak), head-to-head and recent results.

No build step, no dependencies, no framework — just HTML, CSS and JavaScript.

## Data and updates

Tournament, match, ranking, leaderboard and pro data comes from public sources (BLAST.tv, Wikipedia, Liquipedia, Rocket Draft, start.gg and the PsyNet MMR relay). A missing value stays empty or "Unknown"; nothing is guessed. Scheduled GitHub Actions workflows refresh the data and commit changes to `main`: tournaments every 3 hours, live MMR daily, team Elo and the season leaderboard daily, the pro database monthly, and start.gg live scores and upcoming open events every 20 minutes. See `tools/README.md` for the exact schedules, commands and sources, including the 2027 Club Points snapshot. After a tournament update, `tools/indexnow.mjs` tells search engines that support IndexNow about the sitemap URLs (`--dry-run` shows the request without sending it).

## Features

- **26-rank ladder** from Bronze I all the way to World Champion, with MMR divisions and promotions.
- **Six attributes** — Speed, Aerial, Shooting, Defense, Boost Management and Teamwork — improved through training drills and skill points.
- **Four playlists** — 1v1 Duel, 2v2 Doubles, 3v3 Standard and high-stakes Tournaments — each with simulated matches, play-by-play commentary and MMR changes.
- **Clubs** — sign with teams as your MMR rises, earn signing bonuses and weekly salaries, and build chemistry.
- **Contracts** — rotating objectives with credit and XP rewards.
- **Achievements** — 15 milestones tracking your climb.
- **Leaderboard** — a simulated global ladder based around your MMR.
- **Real player database** — every RLCS 2027 pro has real season-by-season team history and a role and rating built from public career stats where they exist. Missing data stays marked, not guessed. See `tools/README.md` to rebuild it.
- **Saves** — automatic localStorage saves, plus export/import and reset in Settings.
- **3D match viewer** — a fully simulated 3D arena with detailed stadium, crowd, floodlights and five camera modes. Cars use forward-only steering with speed-sensitive turning, smoother steering and camera motion, real front flips with a directional boost, and reverse out when stuck. AI assigns attackers and a support player who reads the ball after big touches instead of goalkeeping; kickoffs use a dedicated taker with wide support runs. The expanded 120×80 arena holds 28 small pads and 6 big pads; boost starts at 33 per kickoff, small pads add 12, big pads refill to 100, and burning boost raises the speed cap. Ball impacts transfer momentum based on car speed and contact geometry, with no rank-scripted aim force or height cap: attackers line up behind the ball and let the hit angle send it wide or on target. Two cars meeting on opposite sides squeeze the ball upward at a height set by both contact speeds. Low rolling friction lets the ball carry for ages, while extra ball gravity and damped loft drop it heavily instead of letting it hang. Wheels are mounted to the chassis, so they pitch and roll with the body during jumps and front flips. Solid-body collisions use speed-weighted effective mass, so a fast car bulldozes a slow one but both cars are bumped; cars, wheels and the ball never overlap or phase through each other. At Bronze level the rookie is slow, misreads the play and whiffs constantly; at Pro League he is fast, accurate and clinical. Open it from **Matches → Watch in 3D**, or visit `match3d.html?tier=bronze`.

## Game loop

1. Train to improve your attributes (costs energy, advances the week).
2. Play matches to earn MMR, XP and credits (also advances the week).
3. Spend level-up skill points on your strongest attributes.
4. Sign with better clubs as you climb.
5. Complete contracts and unlock achievements.

A season lasts 40 weeks. When it ends, the season counter increments and your career continues.

## Tech

- `index.html` — hub landing page that links every section
- `career/index.html` — the manager career page
- `styles.css` — minimal dark UI, responsive layout
- `game.js` — all game state, simulation and rendering logic
- `match3d.html` / `match3d.js` / `match3d.css` — the 3D match viewer (Three.js)
- `assets/` — Road To Pro logo and favicon
- `vendor/three.module.js` — vendored Three.js so the 3D viewer works offline

## Hosting

This is a static site, so it works on GitHub Pages, Netlify, Vercel or any static host.

For GitHub Pages: **Settings → Pages → Source: Deploy from a branch → main → /root → Save**.
