# Team logos

The clubs page and every other screen look for a logo in this order:

1. A file in this folder named after the team: `<slug>.png`, `.svg` or `.webp` (your own choice of logo wins)
2. The club's website icon, loaded live from its domain
3. The generated crest

Files that exist are listed in `assets/team-logos.js`. `teams.js` reads that list, so a real team shows its badge in the club list,
fixtures, news cards, match screens and the player profile. Regenerate the list after you add or remove a file.

The slug is the team name in lower case with dashes, e.g. `team-falcons`, `karmine-corp`, `cloud9`, `g2-esports`.

To fetch the logos for all real teams in one go, run `node tools/fetch-pro-data.mjs logos` on your computer (see `tools/README.md`).
The source is rocketdraft.app, the same site the rosters come from; it writes the logo list too.

Current coverage: 49 of 72 real teams have a published badge. The rest are player-formed rosters with no organisation
(CKA, Ikkaku, Pirate Token, Gulp, arancini and similar new squads), so they keep the Rocket League fallback mark. Badges were
checked on rocketdraft.app, Liquipedia (team page and file search), BLAST.tv, start.gg, Polymarket, PandaScore, Sheep Esports,
escharts, egamersworld and the orgs' own social accounts; none of those had a logo for the remaining 23 teams. Drop your own image
in this folder as `<slug>.png` and re-run the list step if you find one.
